"""
Isolated Playwright capture worker process (Phase 7.4).

Executed as a child subprocess with a sanitized environment (stripped of API keys,
auth tokens, and DB credentials), bounded CPU/timeout limits, route-level SSRF egress
filtering, and strict resource cleanup.

Usage:
    python -m backend.app.services.browser_worker --url https://example.test --out /path/to/out.png --timeout 7
"""

from __future__ import annotations

import argparse
import asyncio
import json
import os
import sys
from datetime import datetime, timezone
from typing import Any, Dict

from backend.app.services.browser_service import validate_outbound_browser_target


def _apply_process_limits(cpu_seconds: int = 12) -> None:
    """Apply defensive POSIX resource limits inside the isolated browser worker."""
    try:
        import resource

        soft_cpu, hard_cpu = resource.getrlimit(resource.RLIMIT_CPU)
        target_cpu = min(cpu_seconds, hard_cpu) if hard_cpu > 0 else cpu_seconds
        resource.setrlimit(resource.RLIMIT_CPU, (target_cpu, target_cpu))
    except Exception:
        pass


async def run_worker_capture(url: str, output_file: str, timeout_seconds: float = 7.0) -> Dict[str, Any]:
    allowed, block_reason, target = validate_outbound_browser_target(url)
    captured_at = datetime.now(timezone.utc).isoformat()
    if not allowed:
        return {
            "data_uri": "",
            "screenshot_path": None,
            "dom_data": {
                "title": "",
                "inputs": [],
                "forms_count": 0,
                "has_login_fields": False,
                "text_snippet": "",
                "is_live_capture": False,
                "capture_mode": "blocked",
                "captured_at": captured_at,
                "load_status": "BLOCKED",
                "error_code": "OUTBOUND_POLICY_BLOCKED",
                "error_message": block_reason,
            },
        }

    _apply_process_limits(max(5, int(timeout_seconds) + 5))
    dom_data: Dict[str, Any] = {
        "title": "",
        "inputs": [],
        "forms_count": 0,
        "has_login_fields": False,
        "text_snippet": "",
        "is_live_capture": False,
        "capture_mode": "isolated_live",
        "captured_at": captured_at,
        "load_status": "PENDING",
        "error_code": None,
        "error_message": None,
    }
    browser = None
    context = None
    try:
        from playwright.async_api import async_playwright

        async with async_playwright() as p:
            browser = await p.chromium.launch(
                headless=True,
                args=["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu"],
            )
            try:
                context = await browser.new_context(
                    viewport={"width": 1280, "height": 800},
                    user_agent="Mozilla/5.0 (compatible; AMACTI-IsolatedCapture/1.0)",
                    accept_downloads=False,
                )
                page = await context.new_page()
                page.set_default_timeout(int(timeout_seconds * 1000))

                from urllib.parse import urlparse
                target_host = (urlparse(target).hostname or "").lower()
                net_map: Dict[str, Dict[str, Any]] = {}
                net_order: list[str] = []

                def _strip_url_query(raw_u: str) -> str:
                    parsed_u = urlparse(raw_u)
                    return f"{parsed_u.scheme}://{parsed_u.netloc}{parsed_u.path}"[:200]

                def _on_request(req):
                    if len(net_order) >= 40:
                        return
                    clean_u = _strip_url_query(req.url)
                    req_host = (urlparse(req.url).hostname or "").lower()
                    key = f"{req.method}:{clean_u}"
                    if key not in net_map:
                        net_map[key] = {
                            "url": clean_u,
                            "method": req.method,
                            "resource_type": req.resource_type,
                            "host": req_host,
                            "is_third_party": bool(req_host and target_host and req_host != target_host and not req_host.endswith("." + target_host)),
                            "status": None,
                            "blocked": False,
                        }
                        net_order.append(key)

                def _on_response(resp):
                    clean_u = _strip_url_query(resp.url)
                    key = f"{resp.request.method}:{clean_u}"
                    if key in net_map:
                        net_map[key]["status"] = resp.status

                page.on("request", _on_request)
                page.on("response", _on_response)

                async def _egress_guard(route):
                    if route.request.resource_type in ("media", "font"):
                        clean_u = _strip_url_query(route.request.url)
                        key = f"{route.request.method}:{clean_u}"
                        if key in net_map:
                            net_map[key]["blocked"] = True
                        await route.abort("blockedbyclient")
                        return
                    req_ok, _, _ = validate_outbound_browser_target(route.request.url)
                    if not req_ok:
                        clean_u = _strip_url_query(route.request.url)
                        key = f"{route.request.method}:{clean_u}"
                        if key in net_map:
                            net_map[key]["blocked"] = True
                        await route.abort("blockedbyclient")
                    else:
                        await route.continue_()

                await page.route("**/*", _egress_guard)
                main_resp = await page.goto(target, wait_until="domcontentloaded", timeout=int(timeout_seconds * 1000))
                try:
                    await page.wait_for_load_state("networkidle", timeout=2000)
                except Exception:
                    pass
                await page.wait_for_timeout(400)

                redirect_chain = []
                if main_resp is not None:
                    req_ptr = main_resp.request
                    chain_rev = []
                    while req_ptr is not None:
                        chain_rev.append(_strip_url_query(req_ptr.url))
                        req_ptr = req_ptr.redirected_from
                    redirect_chain = list(reversed(chain_rev))

                dom_data["title"] = await page.title()
                inputs = await page.query_selector_all("input")
                input_types = []
                for inp in inputs[:50]:
                    t = await inp.get_attribute("type") or "text"
                    name = await inp.get_attribute("name") or ""
                    placeholder = await inp.get_attribute("placeholder") or ""
                    input_types.append({"type": t, "name": name, "placeholder": placeholder})
                scripts = await page.query_selector_all("script[src]")
                network_requests = [net_map[k] for k in net_order]
                third_party_domains = sorted({item["host"] for item in network_requests if item.get("is_third_party") and item.get("host")})

                dom_data["inputs"] = input_types
                dom_data["forms_count"] = len(await page.query_selector_all("form"))
                dom_data["has_login_fields"] = any(
                    i["type"] == "password" or "pin" in i["name"].lower() or "otp" in i["name"].lower()
                    for i in input_types
                )
                dom_data["text_snippet"] = (await page.inner_text("body"))[:800] if await page.query_selector("body") else ""
                dom_data["final_url"] = _strip_url_query(page.url)
                dom_data["http_status"] = main_resp.status if main_resp is not None else None
                dom_data["redirect_chain"] = redirect_chain
                dom_data["external_scripts"] = len(scripts)
                dom_data["network_requests"] = network_requests
                dom_data["api_calls_count"] = sum(1 for item in network_requests if item.get("resource_type") in ("xhr", "fetch"))
                dom_data["third_party_domains"] = third_party_domains
                dom_data["load_status"] = "SUCCESS"
                dom_data["is_live_capture"] = True
                dom_data["captured_at"] = datetime.now(timezone.utc).isoformat()
                await page.screenshot(path=output_file, full_page=False)
            finally:
                if context is not None:
                    try:
                        await context.close()
                    except Exception:
                        pass
                if browser is not None:
                    try:
                        await browser.close()
                    except Exception:
                        pass
    except Exception as exc:
        dom_data["title"] = None
        dom_data["capture_mode"] = "failed"
        dom_data["captured_at"] = datetime.now(timezone.utc).isoformat()
        dom_data["load_status"] = "FAILED"
        dom_data["error_code"] = "ERR_CONNECTION_FAILED"
        dom_data["error_message"] = str(exc)[:140]
        if os.path.exists(output_file):
            try:
                os.remove(output_file)
            except OSError:
                pass
    return {"data_uri": "", "screenshot_path": output_file if dom_data["load_status"] == "SUCCESS" else None, "dom_data": dom_data}


def build_sanitized_worker_env() -> Dict[str, str]:
    """Strip all secrets, tokens, API keys, and DB URLs from the subprocess worker environment."""
    safe_keys = ("PATH", "HOME", "TMPDIR", "TEMP", "TMP", "LANG", "LC_ALL", "PYTHONPATH")
    return {k: os.environ[k] for k in safe_keys if k in os.environ}


def main() -> None:
    parser = argparse.ArgumentParser(description="AMACTI Isolated Browser Capture Worker")
    parser.add_argument("--url", required=True)
    parser.add_argument("--out", required=True)
    parser.add_argument("--timeout", type=float, default=7.0)
    args = parser.parse_args()
    result = asyncio.run(run_worker_capture(args.url, args.out, timeout_seconds=args.timeout))
    sys.stdout.write(json.dumps(result))


if __name__ == "__main__":
    main()
