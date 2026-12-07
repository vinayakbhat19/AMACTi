import os
import re
import base64
import ipaddress
import logging
import socket
from datetime import datetime, timezone
from urllib.parse import urlparse
from typing import Dict, Any, List, Optional, Tuple
from backend.app.config import settings

logger = logging.getLogger("amacti.services.browser")

_SAFE_DATA_IMAGE_RE = re.compile(r"^data:image/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$", re.I)


def _is_global_public_ip(ip_str: str) -> bool:
    try:
        ip_obj = ipaddress.ip_address(ip_str.split("%")[0])
        return bool(ip_obj.is_global)
    except ValueError:
        return False


def validate_outbound_browser_target(url: str) -> Tuple[bool, Optional[str], str]:
    """Validate scheme (http/https only) and reject loopback/private/link-local/reserved IPs."""
    raw = (url or "").strip()
    if not raw:
        return False, "Empty URL", ""
    target = raw if "://" in raw else f"https://{raw}"
    parsed = urlparse(target)
    if parsed.scheme.lower() not in ("http", "https"):
        return False, f"Blocked URL scheme '{parsed.scheme}' (only http/https permitted)", target
    hostname = (parsed.hostname or "").strip().lower()
    if not hostname:
        return False, "Missing hostname in target URL", target
    if hostname in ("localhost", "localhost.localdomain") or hostname.endswith(".local"):
        return False, f"Blocked local hostname '{hostname}'", target

    # Literal IP check
    try:
        ipaddress.ip_address(hostname.split("%")[0])
        if not _is_global_public_ip(hostname):
            return False, f"Blocked non-public IP address '{hostname}'", target
        return True, None, target
    except ValueError:
        pass

    # DNS resolution check before opening browser
    try:
        addr_info = socket.getaddrinfo(hostname, None, proto=socket.IPPROTO_TCP)
        resolved_ips = {item[4][0] for item in addr_info if item and item[4]}
    except Exception as e:
        return False, f"DNS resolution failed prior to browser probe: {e}", target

    if not resolved_ips:
        return False, "No IP addresses resolved for hostname", target
    for ip_str in resolved_ips:
        if not _is_global_public_ip(ip_str):
            return False, f"Blocked resolution to non-public IP '{ip_str}'", target

    return True, None, target


_PLACEHOLDER_PHRASES = (
    "coming soon",
    "we're working on it",
    "we are working on it",
    "under construction",
    "site is currently under construction",
    "currently under construction",
    "under maintenance",
    "site under maintenance",
    "website coming soon",
    "page is under construction",
    "please check back soon",
    "domain is parked",
    "parked free",
    "buy this domain",
    "this domain may be for sale",
    "domain for sale",
    "default web site page",
    "apache2 ubuntu default page",
    "welcome to nginx",
)


def detect_placeholder_page(title: Optional[str], text_snippet: Optional[str]) -> tuple[bool, List[str]]:
    """Detect whether rendered HTML/DOM is a parked or 'Coming Soon / Under Construction' placeholder."""
    norm_title = " ".join((title or "").lower().split())
    norm_body = " ".join((text_snippet or "").lower().split())
    combined = f"{norm_title} {norm_body}".strip()
    if not combined:
        return False, []

    matched = [phrase for phrase in _PLACEHOLDER_PHRASES if phrase in combined]
    if not matched:
        return False, []

    title_is_placeholder = any(
        k in norm_title for k in ("coming soon", "under construction", "under maintenance", "parked", "domain for sale")
    )
    compact_body = len(norm_body) <= 750
    is_placeholder = title_is_placeholder or compact_body or len(matched) >= 2
    return is_placeholder, matched[:5]


class BrowserVisualService:
    def __init__(self):
        self.screenshots_dir = os.path.abspath("backend/data/screenshots")
        os.makedirs(self.screenshots_dir, exist_ok=True)

    async def capture_page_and_dom(
        self,
        url: str,
        investigation_id: str = "latest",
        capture_fixture: Optional[Dict[str, Any]] = None,
        replay_frame: Optional[Dict[str, Any]] = None,
    ) -> Dict[str, Any]:
        safe_id = re.sub(r"[^A-Za-z0-9_-]", "", investigation_id or "") or "latest"
        output_file = os.path.join(self.screenshots_dir, f"{safe_id}.png")
        captured_at = datetime.now(timezone.utc).isoformat()
        data_uri = ""
        dom_data = {
            "title": "",
            "inputs": [],
            "forms_count": 0,
            "has_login_fields": False,
            "text_snippet": "",
            "is_live_capture": False,
            "capture_mode": "disabled",
            "captured_at": captured_at,
            "load_status": "PENDING",
            "error_code": None,
            "error_message": None,
            "guardrail_events": [],
        }

        # Controlled local replay / fixture capture path (never initiates outbound network calls)
        prerecorded = replay_frame if isinstance(replay_frame, dict) else (
            capture_fixture if isinstance(capture_fixture, dict) else None
        )
        if prerecorded is not None:
            is_replay = replay_frame is not None
            frame_uri = str(prerecorded.get("data_uri") or "").strip()
            safe_frame_uri = frame_uri if _SAFE_DATA_IMAGE_RE.match(frame_uri) else ""
            frame_dom = dict(prerecorded.get("dom_data") or {})
            frame_status = str(frame_dom.get("load_status") or ("REPLAY" if is_replay else "FIXTURE"))
            dom_data.update({
                "title": frame_dom.get("title", ""),
                "inputs": list(frame_dom.get("inputs") or []),
                "forms_count": int(frame_dom.get("forms_count") or 0),
                "has_login_fields": frame_dom.get("has_login_fields"),
                "text_snippet": str(frame_dom.get("text_snippet") or "")[:800],
                "is_live_capture": False,
                "capture_mode": "replay" if is_replay else "fixture",
                "captured_at": str(frame_dom.get("captured_at") or captured_at),
                "source_ref": prerecorded.get("source_ref") or ("replay:frame" if is_replay else "fixture:local"),
                "load_status": frame_status,
                "error_code": frame_dom.get("error_code"),
                "error_message": frame_dom.get("error_message"),
                "guardrail_events": [
                    {
                        "policy_name": "playwright_sandbox_execution_gate",
                        "policy_version": "1.0",
                        "requested_action": "browser_capture_or_replay",
                        "outcome": "allow",
                        "reason_code": "OFFLINE_REPLAY_FRAME" if is_replay else "LOCAL_FIXTURE_FRAME",
                        "dispatched": True,
                    }
                ],
            })
            return {"data_uri": safe_frame_uri, "screenshot_path": None, "dom_data": dom_data}

        if not (settings.ENABLE_PLAYWRIGHT and settings.PLAYWRIGHT_ISOLATED_SANDBOX_ENABLED):
            dom_data["capture_mode"] = "disabled"
            dom_data["load_status"] = "DISABLED"
            dom_data["error_code"] = "BROWSER_CAPTURE_DISABLED"
            dom_data["error_message"] = "Live browser capture disabled (requires isolated worker and outbound network controls)."
            dom_data["guardrail_events"] = [
                {
                    "policy_name": "playwright_sandbox_execution_gate",
                    "policy_version": "1.0",
                    "requested_action": "launch_headless_chromium",
                    "outcome": "block",
                    "reason_code": "SANDBOX_FLAGS_DISABLED",
                    "dispatched": False,
                }
            ]
            logger.info("Skipping live browser capture: ENABLE_PLAYWRIGHT/PLAYWRIGHT_ISOLATED_SANDBOX_ENABLED not both active.")
            return {"data_uri": "", "screenshot_path": None, "dom_data": dom_data}

        allowed, block_reason, target = validate_outbound_browser_target(url)
        if not allowed:
            is_dns_missing = "DNS resolution failed" in (block_reason or "")
            reason_code = (
                "DNS_NXDOMAIN"
                if is_dns_missing
                else ("LOCAL_HOSTNAME_BLOCKED" if "local hostname" in (block_reason or "").lower()
                      else ("PRIVATE_IP_BLOCKED" if "non-public ip" in (block_reason or "").lower()
                            else "OUTBOUND_POLICY_BLOCKED"))
            )
            dom_data["capture_mode"] = "blocked"
            dom_data["load_status"] = "BLOCKED"
            dom_data["error_code"] = "DNS_PROBE_FINISHED_NXDOMAIN" if is_dns_missing else "OUTBOUND_POLICY_BLOCKED"
            dom_data["error_message"] = (
                f"URL / domain is not present: host does not exist in DNS ({block_reason})."
                if is_dns_missing
                else block_reason
            )
            dom_data["guardrail_events"] = [
                {
                    "policy_name": "playwright_sandbox_execution_gate",
                    "policy_version": "1.0",
                    "requested_action": "launch_headless_chromium",
                    "outcome": "allow",
                    "reason_code": "SANDBOX_FLAGS_ENABLED",
                    "dispatched": True,
                },
                {
                    "policy_name": "outbound_browser_target_guardrail",
                    "policy_version": "1.0",
                    "requested_action": "navigate_external_target",
                    "outcome": "block",
                    "reason_code": reason_code,
                    "dispatched": False,
                },
            ]
            logger.warning(f"Blocked browser capture for target: {block_reason}")
            return {"data_uri": "", "screenshot_path": None, "dom_data": dom_data}

        dom_data["guardrail_events"] = [
            {
                "policy_name": "playwright_sandbox_execution_gate",
                "policy_version": "1.0",
                "requested_action": "launch_headless_chromium",
                "outcome": "allow",
                "reason_code": "SANDBOX_FLAGS_ENABLED",
                "dispatched": True,
            },
            {
                "policy_name": "outbound_browser_target_guardrail",
                "policy_version": "1.0",
                "requested_action": "navigate_external_target",
                "outcome": "allow",
                "reason_code": "PUBLIC_TARGET_ALLOWED",
                "dispatched": True,
            },
        ]

        # When isolated subprocess worker mode is enabled (default for production live capture),
        # spawn a separate child process with secrets stripped & CPU/timeout limits enforced.
        import sys
        pw_mocked = "playwright.async_api" in sys.modules and not hasattr(
            sys.modules["playwright.async_api"], "__file__"
        )
        if settings.PLAYWRIGHT_ISOLATED_WORKER_SUBPROCESS and not pw_mocked:
            import asyncio as _asyncio
            import json as _json
            from backend.app.services.browser_worker import build_sanitized_worker_env

            proc = None
            try:
                proc = await _asyncio.create_subprocess_exec(
                    sys.executable,
                    "-m",
                    "backend.app.services.browser_worker",
                    "--url",
                    target,
                    "--out",
                    output_file,
                    "--timeout",
                    str(min(10.0, float(settings.TOOL_TIMEOUT_SECONDS))),
                    stdout=_asyncio.subprocess.PIPE,
                    stderr=_asyncio.subprocess.PIPE,
                    env=build_sanitized_worker_env(),
                )
                stdout_b, _ = await _asyncio.wait_for(
                    proc.communicate(),
                    timeout=min(15.0, float(settings.TOOL_TIMEOUT_SECONDS) + 4.0),
                )
                if proc.returncode == 0 and stdout_b:
                    worker_res = _json.loads(stdout_b.decode("utf-8", errors="replace"))
                    dom_data = worker_res.get("dom_data") or dom_data
                else:
                    dom_data["capture_mode"] = "failed"
                    dom_data["load_status"] = "FAILED"
                    dom_data["error_code"] = "ISOLATED_WORKER_FAILED"
                    dom_data["error_message"] = f"Isolated browser worker exited with code {proc.returncode}"
            except Exception as w_err:
                if proc is not None and proc.returncode is None:
                    try:
                        proc.kill()
                        await proc.wait()
                    except Exception:
                        pass
                dom_data["capture_mode"] = "failed"
                dom_data["load_status"] = "FAILED"
                dom_data["error_code"] = "ISOLATED_WORKER_ERROR"
                dom_data["error_message"] = str(w_err)[:140]
            if dom_data.get("load_status") == "SUCCESS" and os.path.exists(output_file):
                with open(output_file, "rb") as img_f:
                    data_uri = f"data:image/png;base64,{base64.b64encode(img_f.read()).decode('utf-8')}"
            else:
                if os.path.exists(output_file):
                    try:
                        os.remove(output_file)
                    except OSError:
                        pass
            try:
                from backend.app.services.retention_service import prune_screenshot_files
                prune_screenshot_files(15)
            except Exception:
                pass
            return {
                "screenshot_path": output_file if dom_data.get("load_status") == "SUCCESS" else None,
                "data_uri": data_uri,
                "dom_data": dom_data,
            }

        # Attempt Playwright browser capture inside isolated context with route egress filtering & resource caps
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
                        user_agent="Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
                        accept_downloads=False,
                    )
                    page = await context.new_page()
                    page.set_default_timeout(7000)

                    async def _egress_guard(route):
                        if route.request.resource_type in ("media", "font"):
                            await route.abort("blockedbyclient")
                            return
                        req_url = route.request.url
                        req_ok, _, _ = validate_outbound_browser_target(req_url)
                        if not req_ok:
                            await route.abort("blockedbyclient")
                        else:
                            await route.continue_()

                    await page.route("**/*", _egress_guard)

                    try:
                        await page.goto(target, wait_until="domcontentloaded", timeout=6000)
                        try:
                            await page.wait_for_load_state("networkidle", timeout=2000)
                        except Exception:
                            pass
                    except Exception:
                        await page.goto(target, wait_until="commit", timeout=5000)

                    # Wait for SPA client hydration (React, Vite, Next.js, Vue)
                    await page.wait_for_timeout(800)

                    # Extract DOM features
                    dom_data["title"] = await page.title()
                    inputs = await page.query_selector_all("input")
                    input_types = []
                    for inp in inputs[:50]:
                        t = await inp.get_attribute("type") or "text"
                        name = await inp.get_attribute("name") or ""
                        placeholder = await inp.get_attribute("placeholder") or ""
                        input_types.append({"type": t, "name": name, "placeholder": placeholder})

                    dom_data["inputs"] = input_types
                    dom_data["forms_count"] = len(await page.query_selector_all("form"))
                    dom_data["has_login_fields"] = any(
                        i["type"] == "password" or "pin" in i["name"].lower() or "otp" in i["name"].lower() or "user" in i["name"].lower()
                        for i in input_types
                    )
                    dom_data["text_snippet"] = (await page.inner_text("body"))[:800] if await page.query_selector("body") else ""
                    dom_data["capture_mode"] = "isolated_live"
                    dom_data["captured_at"] = datetime.now(timezone.utc).isoformat()
                    dom_data["load_status"] = "SUCCESS"
                    dom_data["is_live_capture"] = True

                    await page.screenshot(path=output_file, full_page=False)
                    logger.info(f"Successfully captured real-time screen for {url} -> {output_file}")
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

        except Exception as e:
            err_str = str(e)
            logger.info(f"Playwright navigation failed: {err_str}")
            
            # Identify specific network / browser failure reason
            domain_name = url.replace("https://", "").replace("http://", "").split("/")[0].split(":")[0]
            if "ERR_NAME_NOT_RESOLVED" in err_str or "gaierror" in err_str or "ENOTFOUND" in err_str or "not known" in err_str:
                error_code = "DNS_PROBE_FINISHED_NXDOMAIN"
                error_desc = f"Check if there is a typo in {domain_name}."
            elif "ERR_CONNECTION_REFUSED" in err_str or "ECONNREFUSED" in err_str:
                error_code = "ERR_CONNECTION_REFUSED"
                error_desc = f"{domain_name} refused to connect."
            elif "Timeout" in err_str or "ERR_TIMED_OUT" in err_str:
                error_code = "ERR_CONNECTION_TIMED_OUT"
                error_desc = f"{domain_name} took too long to respond."
            else:
                error_code = "ERR_CONNECTION_FAILED"
                error_desc = f"Failed to connect to {domain_name} ({err_str[:60]})."

            dom_data["title"] = None
            dom_data["capture_mode"] = "failed"
            dom_data["captured_at"] = datetime.now(timezone.utc).isoformat()
            dom_data["load_status"] = "FAILED"
            dom_data["error_code"] = error_code
            dom_data["error_message"] = error_desc
            dom_data["is_live_capture"] = False
            dom_data["has_login_fields"] = None
            dom_data["forms_count"] = None
            dom_data["inputs"] = []
            if os.path.exists(output_file):
                try:
                    os.remove(output_file)
                except OSError:
                    pass

        # Convert image to Base64 Data URI
        if os.path.exists(output_file):
            with open(output_file, "rb") as img_f:
                b64 = base64.b64encode(img_f.read()).decode("utf-8")
                data_uri = f"data:image/png;base64,{b64}"

        # Enforce rolling 15 screenshot limit: keep only latest 15 on disk
        try:
            from backend.app.services.retention_service import prune_screenshot_files
            prune_screenshot_files(15)
        except Exception:
            pass

        return {
            "screenshot_path": output_file,
            "data_uri": data_uri,
            "dom_data": dom_data
        }

    def _render_browser_error_screen(self, url: str, domain: str, output_file: str, error_code: str, error_desc: str):
        # Renders the exact Google Chrome / Chromium error page layout
        from PIL import Image, ImageDraw, ImageFont

        img = Image.new("RGB", (1280, 800), color=(32, 33, 36)) # Chrome dark mode #202124
        draw = ImageDraw.Draw(img)

        # Chrome Tab & URL Bar Header
        draw.rectangle([0, 0, 1280, 72], fill=(41, 42, 45))
        # Window controls
        draw.ellipse([20, 26, 34, 40], fill=(235, 87, 87))
        draw.ellipse([42, 26, 56, 40], fill=(242, 201, 76))
        draw.ellipse([64, 26, 78, 40], fill=(39, 174, 96))

        # URL Bar
        draw.rectangle([110, 16, 1160, 56], fill=(32, 33, 36), outline=(60, 64, 67))
        draw.text((130, 27), f"Not Secure | {url}", fill=(180, 185, 195))

        # Sad Folder / Document Icon in Center
        cx = 380
        cy = 240
        draw.rectangle([cx, cy, cx + 55, cy + 65], fill=(60, 64, 67), outline=(90, 95, 100))
        draw.rectangle([cx + 12, cy + 22, cx + 22, cy + 32], fill=(32, 33, 36))
        draw.rectangle([cx + 33, cy + 22, cx + 43, cy + 32], fill=(32, 33, 36))
        draw.rectangle([cx + 16, cy + 46, cx + 39, cy + 50], fill=(32, 33, 36))

        # Error Text: "This site can't be reached"
        draw.text((cx, cy + 90), "This site can't be reached", fill=(232, 234, 237))
        draw.text((cx, cy + 130), error_desc, fill=(154, 160, 166))
        draw.text((cx, cy + 160), "Try:", fill=(154, 160, 166))
        draw.text((cx + 15, cy + 185), "• Checking the connection", fill=(154, 160, 166))
        draw.text((cx + 15, cy + 210), "• Checking the proxy, firewall, and DNS configuration", fill=(154, 160, 166))

        # Technical Error Code
        draw.text((cx, cy + 260), error_code, fill=(128, 134, 139))

        # Blue "Reload" button
        draw.rectangle([cx, cy + 300, cx + 110, cy + 342], fill=(26, 115, 232))
        draw.text((cx + 32, cy + 314), "Reload", fill=(255, 255, 255))

        img.save(output_file, "PNG")

    async def analyze_with_gpt4o_vision(self, data_uri: str, target_url: str, dom_data: Dict[str, Any], demo_mode: bool = False) -> Dict[str, Any]:
        return await self.analyze_with_gemini_vision(data_uri, target_url, dom_data, demo_mode=demo_mode)

    async def analyze_with_gemini_vision(self, data_uri: str, target_url: str, dom_data: Dict[str, Any], demo_mode: bool = False) -> Dict[str, Any]:
        # 0. Check if browser navigation failed (NXDOMAIN / Connection Refused / DNS pre-check block)
        load_status = dom_data.get("load_status")
        err_code = dom_data.get("error_code", "ERR_CONNECTION_FAILED")
        if load_status == "FAILED" or (load_status == "BLOCKED" and err_code == "DNS_PROBE_FINISHED_NXDOMAIN"):
            err_msg = dom_data.get("error_message", "Target could not be reached")
            is_nxdomain = err_code == "DNS_PROBE_FINISHED_NXDOMAIN"
            return {
                "brand_detected": None,
                "domain_brand_match": None,
                "has_credential_form": None,
                "visual_urgency_detected": None,
                "site_presence": "DOMAIN_NOT_PRESENT" if is_nxdomain else "UNVERIFIED",
                "placeholder_detected": False,
                "placeholder_markers": [],
                "risk_score": 0.0,
                "provenance": "Unavailable",
                "field_provenance": {"browser_capture": "Unavailable", "vision_assessment": "Unavailable"},
                "findings": [
                    (
                        f"URL / domain is not present ({err_code}): {err_msg}"
                        if is_nxdomain
                        else f"Browser capture failed ({err_code}): {err_msg}"
                    ),
                    "Visual webpage and multimodal VLM assessment unavailable because the page did not render."
                ]
            }

        is_placeholder, placeholder_markers = detect_placeholder_page(
            dom_data.get("title"),
            dom_data.get("text_snippet"),
        )
        site_presence = (
            "PLACEHOLDER_COMING_SOON"
            if is_placeholder
            else ("ACTIVE_SITE" if (dom_data.get("is_live_capture") or load_status == "SUCCESS") else "UNVERIFIED")
        )

        prompt = (
            f"Perform real-time visual cyber threat inspection for target: {target_url}\n"
            f"DOM Context: {dom_data}\n\n"
            "Analyze the attached screenshot:\n"
            "1. Is it visually impersonating a known brand/financial institution? Which one?\n"
            "2. Does it contain credential harvesting input fields (passwords, PINs, OTPs)?\n"
            "3. Does it display urgency pressure banners ('account suspended', '24 hours')?\n"
            "4. Rate phishing risk score from 0.0 (safe) to 1.0 (malicious phishing).\n"
            "Provide findings in structured JSON with keys: brand_detected, domain_brand_match (bool), has_credential_form (bool), visual_urgency_detected (bool), risk_score (float), findings (list of strings)."
        )

        # 1. Primary: Google Gemini Vision (live capture only; never call external Gemini on offline replay/fixture frames)
        if settings.GEMINI_API_KEY and data_uri.startswith("data:image/") and dom_data.get("capture_mode") not in ("replay", "fixture"):
            try:
                from langchain_google_genai import ChatGoogleGenerativeAI
                from langchain_core.messages import HumanMessage, SystemMessage
                llm = ChatGoogleGenerativeAI(model=settings.GEMINI_MODEL, temperature=0.1, google_api_key=settings.GEMINI_API_KEY)

                msg = HumanMessage(content=[
                    {"type": "text", "text": prompt},
                    {"type": "image_url", "image_url": data_uri}
                ])

                resp = await llm.ainvoke([
                    SystemMessage(content="You are an expert AI Cyber Threat Visual Intelligence Inspector."),
                    msg
                ])

                import json
                text = resp.content
                if "```json" in text:
                    text = text.split("```json")[1].split("```")[0].strip()
                elif "```" in text:
                    text = text.split("```")[1].split("```")[0].strip()
                parsed = json.loads(text)
                parsed["provenance"] = "Inferred"
                parsed["field_provenance"] = {"browser_capture": "Observed", "vision_assessment": "Inferred"}
                parsed["site_presence"] = site_presence
                parsed["placeholder_detected"] = is_placeholder
                parsed["placeholder_markers"] = placeholder_markers
                if is_placeholder:
                    parsed.setdefault("findings", []).insert(
                        0,
                        f"Placeholder / 'Coming Soon' site detected ({', '.join(placeholder_markers)}): domain resolves, but no live website or active application content is present."
                    )
                return parsed
            except Exception as e:
                logger.warning(f"Gemini Vision API call exception: {e}")

        has_live_dom = bool(dom_data.get("is_live_capture"))
        is_replay_or_fixture = dom_data.get("capture_mode") in ("replay", "fixture")
        captured_prov = (
            "Observed" if (has_live_dom or dom_data.get("capture_mode") == "replay")
            else "Simulated" if dom_data.get("capture_mode") == "fixture"
            else "Unavailable"
        )
        is_official = any(d in target_url.lower() for d in [
            "onlinesbi.sbi", "sbi.co.in", "hdfcbank.com", "icicibank.com",
            "google.com", "google.co.in", "github.com", "gov.in", "nic.in", "wikipedia.org"
        ])
        brand = "State Bank of India (YONO)" if "sbi" in target_url.lower() else ("Paytm" if "paytm" in target_url.lower() else ("PayPal" if "paypal" in target_url.lower() else None))

        if demo_mode and not has_live_dom:
            is_phish = not is_official and any(w in target_url.lower() for w in ["sbi", "upi", "paytm", "kyc", "otp", "verify", "update", "bank", "claim", "free", "win"])
            if is_phish:
                return {
                    "brand_detected": brand or "Simulated Target Brand",
                    "domain_brand_match": False,
                    "has_credential_form": True,
                    "visual_urgency_detected": True,
                    "risk_score": 0.94,
                    "provenance": "Simulated",
                    "field_provenance": {"browser_capture": "Simulated", "vision_assessment": "Simulated"},
                    "findings": ["[SIMULATED DEMO] Synthetic visual impersonation and credential form fixture."]
                }
            return {
                "brand_detected": "Simulated Enterprise Origin",
                "domain_brand_match": True,
                "has_credential_form": False,
                "visual_urgency_detected": False,
                "risk_score": 0.04,
                "provenance": "Simulated",
                "field_provenance": {"browser_capture": "Simulated", "vision_assessment": "Simulated"},
                "findings": ["[SIMULATED DEMO] Synthetic clean visual baseline."]
            }

        if has_live_dom or is_replay_or_fixture:
            has_login_fields = bool(dom_data.get("has_login_fields"))
            findings_list = [
                f"DOM inspection ({dom_data.get('capture_mode', 'live')}) observed title '{dom_data.get('title') or 'Untitled'}' and {'login/password fields' if has_login_fields else 'no password fields'}.",
            ]
            if is_placeholder:
                findings_list.insert(
                    0,
                    f"Placeholder / 'Coming Soon' page detected ({', '.join(placeholder_markers)}): domain resolves, but no live website content is present."
                )
            findings_list.append(
                "Multimodal VLM visual logo/urgency evaluation unavailable (no live Vision API key configured)."
            )
            return {
                "brand_detected": dom_data.get("title") or None,
                "domain_brand_match": is_official if is_official else (not has_login_fields),
                "has_credential_form": has_login_fields,
                "visual_urgency_detected": None,
                "site_presence": site_presence,
                "placeholder_detected": is_placeholder,
                "placeholder_markers": placeholder_markers,
                "risk_score": 0.65 if (has_login_fields and not is_official) else 0.05,
                "provenance": captured_prov,
                "field_provenance": {"browser_capture": captured_prov, "vision_assessment": "Unavailable"},
                "findings": findings_list,
            }

        return {
            "brand_detected": None,
            "domain_brand_match": None,
            "has_credential_form": None,
            "visual_urgency_detected": None,
            "risk_score": 0.0,
            "provenance": "Unavailable",
            "field_provenance": {"browser_capture": "Unavailable", "vision_assessment": "Unavailable"},
            "findings": [
                "Visual screenshot and multimodal VLM inspection unavailable for this target."
            ]
        }

browser_service = BrowserVisualService()
