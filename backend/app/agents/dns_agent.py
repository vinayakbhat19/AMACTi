import socket
import ssl
import logging
import re
import httpx
from urllib.parse import urljoin, urlparse
from typing import Dict, Any, List, Optional
from backend.app.agents.base import BaseAgent
from backend.app.config import settings
from backend.app.models.schemas import AgentEvidence

logger = logging.getLogger("amacti.agents.dns")


class DnsInfrastructureAgent(BaseAgent):
    def __init__(self):
        super().__init__(
            agent_id="dns_infra",
            agent_name="Network Scanner & DNS Inspector",
            default_source="sensor:socket_dns_tls_probe"
        )

    async def _query_live_infra_and_http(self, target_url: str, clean_domain: str, primary_ip: str) -> Dict[str, Any]:
        """Query Google DoH (MX/NS/TTL), RDAP IP (ASN/Country), and SSRF-safe HTTP redirects."""
        from backend.app.services.browser_service import (
            _is_global_public_ip,
            detect_placeholder_page,
            validate_outbound_browser_target,
        )

        result: Dict[str, Any] = {
            "asn": None,
            "hosting_country": None,
            "has_mx": None,
            "ttl": None,
            "nameservers": [],
            "mx_ttl_prov": "Unavailable",
            "asn_prov": "Unavailable",
            "http_probe": None,
            "http_prov": "Unavailable",
        }
        if not settings.ENABLE_LIVE_INTERNET_TOOLS:
            return result

        async with httpx.AsyncClient(timeout=3.5, follow_redirects=False) as client:
            # 1. Public DoH (A TTL, MX, NS)
            try:
                a_resp = await client.get(f"https://dns.google/resolve?name={clean_domain}&type=A")
                if a_resp.status_code == 200:
                    answers = a_resp.json().get("Answer") or []
                    ttls = [int(a["TTL"]) for a in answers if isinstance(a, dict) and a.get("TTL") is not None]
                    if ttls:
                        result["ttl"] = min(ttls)
                        result["mx_ttl_prov"] = "Observed"
                mx_resp = await client.get(f"https://dns.google/resolve?name={clean_domain}&type=MX")
                if mx_resp.status_code == 200:
                    mx_ans = mx_resp.json().get("Answer") or []
                    result["has_mx"] = len(mx_ans) > 0
                    result["mx_ttl_prov"] = "Observed"
                ns_resp = await client.get(f"https://dns.google/resolve?name={clean_domain}&type=NS")
                if ns_resp.status_code == 200:
                    ns_ans = ns_resp.json().get("Answer") or []
                    names = [str(a.get("data", "")).rstrip(".") for a in ns_ans if isinstance(a, dict) and a.get("data")]
                    if names:
                        result["nameservers"] = names[:6]
                        result["mx_ttl_prov"] = "Observed"
            except Exception as exc:
                self.logger.debug(f"DoH lookup error for {clean_domain}: {exc}")

            # 2. Public RDAP IP lookup (Network handle / ORG / Country)
            if primary_ip and _is_global_public_ip(primary_ip):
                try:
                    ip_resp = await client.get(
                        f"https://rdap.org/ip/{primary_ip}",
                        headers={"Accept": "application/rdap+json, application/json"},
                    )
                    if ip_resp.status_code == 200:
                        ip_data = ip_resp.json()
                        net_name = ip_data.get("name") or ip_data.get("handle")
                        country = ip_data.get("country")
                        if net_name:
                            result["asn"] = str(net_name)
                            result["asn_prov"] = "Observed"
                        if country:
                            result["hosting_country"] = str(country)
                            result["asn_prov"] = "Observed"
                except Exception as exc:
                    self.logger.debug(f"RDAP IP lookup error for {primary_ip}: {exc}")

            # 3. SSRF-guarded HTTP redirect & header probe (max 5 hops)
            curr_url = target_url if target_url.startswith(("http://", "https://")) else f"https://{target_url}"
            chain: List[str] = []
            last_status: Optional[int] = None
            server_hdr: Optional[str] = None
            content_type: Optional[str] = None
            ext_scripts = 0
            page_title: Optional[str] = None
            placeholder_detected = False
            placeholder_markers: List[str] = []
            try:
                for _ in range(5):
                    ok, _, safe_url = validate_outbound_browser_target(curr_url)
                    if not ok:
                        break
                    chain.append(safe_url)
                    r = await client.get(safe_url, headers={"User-Agent": "AMACTI-Inspector/1.0"})
                    last_status = r.status_code
                    server_hdr = r.headers.get("server")
                    content_type = r.headers.get("content-type")
                    if 300 <= r.status_code < 400 and r.headers.get("location"):
                        curr_url = urljoin(safe_url, r.headers["location"])
                        continue
                    if "html" in (content_type or "").lower():
                        html_slice = r.text[:25000]
                        ext_scripts = len(re.findall(r"<script[^>]+src=", html_slice, re.I))
                        title_m = re.search(r"<title[^>]*>(.*?)</title>", html_slice, re.I | re.S)
                        if title_m:
                            page_title = re.sub(r"\s+", " ", title_m.group(1)).strip()
                        cleaned_txt = re.sub(r"<(style|script)[^>]*>.*?</\1>", " ", html_slice, flags=re.I | re.S)
                        cleaned_txt = re.sub(r"<[^>]+>", " ", cleaned_txt)
                        cleaned_txt = re.sub(r"\s+", " ", cleaned_txt).strip()[:800]
                        placeholder_detected, placeholder_markers = detect_placeholder_page(page_title, cleaned_txt)
                    break
                if last_status is not None:
                    result["http_probe"] = {
                        "final_url": chain[-1] if chain else curr_url,
                        "http_status": last_status,
                        "redirect_hops": max(0, len(chain) - 1),
                        "redirect_chain": chain,
                        "server_header": server_hdr,
                        "content_type": content_type,
                        "external_scripts": ext_scripts,
                        "page_title": page_title,
                        "placeholder_detected": placeholder_detected,
                        "placeholder_markers": placeholder_markers,
                        "site_presence": "PLACEHOLDER_COMING_SOON" if placeholder_detected else "ACTIVE_SITE",
                    }
                    result["http_prov"] = "Observed"
            except Exception as exc:
                self.logger.debug(f"HTTP probe error for {target_url}: {exc}")

        return result

    async def analyze(self, target_url: str, domain: str, context: Dict[str, Any]) -> AgentEvidence:
        findings: List[str] = []
        raw_metrics: Dict[str, Any] = {}
        risk_points = 0.0

        clean_domain = domain.lower().split(":")[0].strip()
        is_known_benign = any(clean_domain.endswith(d) for d in [
            "google.com", "google.co.in", "onlinesbi.sbi", "sbi.co.in", "hdfcbank.com",
            "icicibank.com", "github.com", "microsoft.com", "gov.in", "nic.in", "wikipedia.org"
        ])

        # 1. Real DNS resolution probe (or vetted offline replay snapshot)
        import time as _time
        trace_collector = context.get("_trace_collector")
        inv_id = context.get("investigation_id")
        ev_id = f"ev:{inv_id}:{self.agent_id}" if inv_id else f"ev:{self.agent_id}"
        replay_dns = context.get("_replay_dns_snapshot")

        resolved_ips: List[str] = []
        dns_resolvable = False
        dns_error_msg = ""
        dns_t0 = _time.perf_counter()
        if isinstance(replay_dns, dict):
            import asyncio as _asyncio
            await _asyncio.sleep(0.001)
            dns_resolvable = bool(replay_dns.get("resolvable"))
            resolved_ips = list(replay_dns.get("ips") or [])
            if not dns_resolvable:
                dns_error_msg = "DNS_PROBE_FINISHED_NXDOMAIN (Offline replay NXDOMAIN)"
        else:
            try:
                addr_info = socket.getaddrinfo(clean_domain, None, proto=socket.IPPROTO_TCP)
                resolved_ips = list(set([item[4][0] for item in addr_info if item and item[4]]))
                dns_resolvable = len(resolved_ips) > 0
            except socket.gaierror as e:
                dns_error_msg = f"DNS_PROBE_FINISHED_NXDOMAIN ({e.strerror or 'Name or service not known'})"
                dns_resolvable = False
            except Exception as e:
                dns_error_msg = str(e)
                dns_resolvable = False
        dns_ms = round((_time.perf_counter() - dns_t0) * 1000, 2)
        if trace_collector is not None:
            trace_collector.record_tool_call(
                agent_id=self.agent_id,
                agent_name=self.agent_name,
                tool_name="socket_dns_lookup",
                sanitized_input={"domain": clean_domain, "mode": "replay_snapshot" if isinstance(replay_dns, dict) else "live_socket"},
                policy_decision="allow",
                duration_ms=dns_ms,
                attempts=1,
                status="completed" if dns_resolvable else "failed",
                error_category=None if dns_resolvable else "dns_nxdomain",
                error_summary=dns_error_msg or None,
                evidence_produced=ev_id,
            )

        # 2. Port & TLS Reachability Probing
        ports_tested = [80, 443]
        open_ports: List[int] = []
        tls_valid = False
        tls_subject = ""

        if dns_resolvable and resolved_ips:
            # Prefer IPv4 address for socket connections if available
            ipv4_ips = [ip for ip in resolved_ips if ":" not in ip]
            primary_ip = ipv4_ips[0] if ipv4_ips else resolved_ips[0]
            sock_family = socket.AF_INET if ":" not in primary_ip else socket.AF_INET6

            ports_t0 = _time.perf_counter()
            if isinstance(replay_dns, dict):
                open_ports = [int(p) for p in (replay_dns.get("open_ports") or []) if int(p) in ports_tested]
            else:
                for p in ports_tested:
                    s = socket.socket(sock_family, socket.SOCK_STREAM)
                    s.settimeout(1.5)
                    try:
                        res = s.connect_ex((primary_ip, p))
                        if res == 0:
                            open_ports.append(p)
                    except Exception:
                        pass
                    finally:
                        s.close()
            if trace_collector is not None:
                trace_collector.record_tool_call(
                    agent_id=self.agent_id,
                    agent_name=self.agent_name,
                    tool_name="socket_tcp_ports",
                    sanitized_input={"primary_ip": primary_ip, "ports": ports_tested},
                    policy_decision="allow",
                    execution_kind="replay" if isinstance(replay_dns, dict) else "external",
                    duration_ms=round((_time.perf_counter() - ports_t0) * 1000, 2),
                    attempts=len(ports_tested),
                    status="completed",
                    error_category=None,
                    evidence_produced=ev_id,
                )

            # Test TLS on 443
            tls_t0 = _time.perf_counter()
            if isinstance(replay_dns, dict):
                tls_valid = bool(replay_dns.get("tls_valid"))
                if tls_valid:
                    tls_subject = f"CN={clean_domain}"
            else:
                try:
                    ctx = ssl.create_default_context()
                    ctx.check_hostname = False
                    ctx.verify_mode = ssl.CERT_NONE
                    with socket.create_connection((clean_domain, 443), timeout=2.5) as sock:
                        with ctx.wrap_socket(sock, server_hostname=clean_domain) as ssock:
                            cert = ssock.getpeercert(binary_form=False)
                            tls_valid = True
                            if 443 not in open_ports:
                                open_ports.append(443)
                            if cert:
                                sub = cert.get("subject", ())
                                tls_subject = str(sub)
                except Exception:
                    tls_valid = False
            if trace_collector is not None:
                trace_collector.record_tool_call(
                    agent_id=self.agent_id,
                    agent_name=self.agent_name,
                    tool_name="socket_tls_handshake",
                    sanitized_input={"domain": clean_domain, "port": 443},
                    policy_decision="allow",
                    execution_kind="replay" if isinstance(replay_dns, dict) else "external",
                    duration_ms=round((_time.perf_counter() - tls_t0) * 1000, 2),
                    attempts=1,
                    status="completed" if tls_valid else "failed",
                    error_category=None if tls_valid else "tls_unavailable",
                    error_summary=None if tls_valid else "Port 443 TLS handshake unsuccessful",
                    evidence_produced=ev_id,
                )
        else:
            primary_ip = "0.0.0.0"

        demo_mode = bool(context.get("demo_mode", False))
        asn = None
        hosting_country = None
        has_mx = None
        ttl = None
        nameservers: List[str] = []
        asn_prov = "Unavailable"
        mx_ttl_prov = "Unavailable"
        http_prov = "Unavailable"
        http_probe: Optional[Dict[str, Any]] = None

        # 3. Threat Assessment Logic
        if not dns_resolvable:
            risk_points = 0.85
            findings.append(f"URL / DOMAIN NOT PRESENT: Host '{clean_domain}' does not exist in DNS (NXDOMAIN) — no website or server is reachable at this address.")
            findings.append("Network socket probe: Cannot reach port 80/443 (Host offline or unresolvable).")
            findings.append("ASN, GeoIP, MX, DNS TTL, and nameserver records unavailable (no BGP/DNS-record provider configured).")
        elif is_known_benign:
            risk_points = 0.02
            findings.append(f"DNS resolution observed ({len(resolved_ips)} IPs: {', '.join(resolved_ips[:3])}). Open ports: {open_ports or 'None'}. TLS handshake: {'Valid' if tls_valid else 'Not established'}.")
            if demo_mode:
                asn = "AS15169 / Cloudflare (Simulated Demo)"
                hosting_country = "US / IN"
                has_mx = True
                ttl = 3600
                nameservers = ["ns1.example-demo.net"]
                asn_prov = "Simulated"
                mx_ttl_prov = "Simulated"
            elif settings.ENABLE_LIVE_INTERNET_TOOLS:
                live_info = await self._query_live_infra_and_http(target_url, clean_domain, primary_ip)
                asn = live_info["asn"]
                hosting_country = live_info["hosting_country"]
                has_mx = live_info["has_mx"]
                ttl = live_info["ttl"]
                nameservers = live_info["nameservers"]
                asn_prov = live_info["asn_prov"]
                mx_ttl_prov = live_info["mx_ttl_prov"]
                http_probe = live_info["http_probe"]
                http_prov = live_info["http_prov"]
                if http_probe:
                    findings.append(
                        f"HTTP live probe: status {http_probe['http_status']}, {http_probe['redirect_hops']} redirect hop(s), server='{http_probe.get('server_header') or 'Unknown'}'."
                    )
            else:
                findings.append("ASN, GeoIP, MX, DNS TTL, and nameserver records unavailable (no BGP/DNS-record provider configured).")
        else:
            findings.append(f"Resolved to {primary_ip}. Active web ports: {open_ports or 'None responding'}.")
            if not tls_valid:
                findings.append("No TLS handshake succeeded on port 443.")
                risk_points += 0.35
            if not open_ports:
                findings.append("Warning: Neither port 80 nor port 443 accepted TCP connections.")
                risk_points += 0.30

            is_suspicious_domain = any(k in target_url.lower() for k in [
                "sbi", "upi", "paytm", "kyc", "otp", "verify", "update", "bank", "free", "prize", "claim"
            ]) and any(clean_domain.endswith(t) for t in [".xyz", ".top", ".club", ".buzz", ".online", ".site", ".live", ".tk"])

            if is_suspicious_domain:
                findings.append("Heuristic flag: URL matches financial/KYC keywords on high-abuse TLD (inferred risk).")
                risk_points += 0.45

            if demo_mode:
                asn = "Simulated Demo ASN"
                hosting_country = "UNKNOWN"
                has_mx = False
                ttl = 120
                nameservers = ["ns1.demo-placeholder.invalid"]
                asn_prov = "Simulated"
                mx_ttl_prov = "Simulated"
            elif settings.ENABLE_LIVE_INTERNET_TOOLS:
                live_info = await self._query_live_infra_and_http(target_url, clean_domain, primary_ip)
                asn = live_info["asn"]
                hosting_country = live_info["hosting_country"]
                has_mx = live_info["has_mx"]
                ttl = live_info["ttl"]
                nameservers = live_info["nameservers"]
                asn_prov = live_info["asn_prov"]
                mx_ttl_prov = live_info["mx_ttl_prov"]
                http_probe = live_info["http_probe"]
                http_prov = live_info["http_prov"]
                if asn or nameservers:
                    findings.append(
                        f"Live infra lookup: network='{asn or 'Unknown'}' ({hosting_country or '??'}), TTL={ttl}, MX={'Yes' if has_mx else 'No'}, NS={nameservers[:2]}."
                    )
                if http_probe:
                    findings.append(
                        f"HTTP live probe: status {http_probe['http_status']} -> {http_probe['final_url']} ({http_probe['redirect_hops']} redirect hop(s), {http_probe['external_scripts']} external scripts)."
                    )
                    if http_probe.get("placeholder_detected"):
                        findings.append(
                            f"Placeholder / 'Coming Soon' site detected ({', '.join(http_probe.get('placeholder_markers') or [])}): domain resolves, but no live website application content is present."
                        )
            else:
                findings.append("ASN, GeoIP, MX, DNS TTL, and nameserver records unavailable (no BGP/DNS-record provider configured).")

        site_presence = (
            "DOMAIN_NOT_PRESENT"
            if not dns_resolvable
            else (
                http_probe.get("site_presence")
                if http_probe and http_probe.get("site_presence")
                else ("ACTIVE_SITE" if (open_ports or tls_valid) else "UNVERIFIED")
            )
        )
        raw_metrics["dns_resolvable"] = dns_resolvable
        raw_metrics["site_presence"] = site_presence
        raw_metrics["dns_status"] = "RESOLVED" if dns_resolvable else "DNS_PROBE_FINISHED_NXDOMAIN"
        raw_metrics["resolved_ips"] = resolved_ips
        raw_metrics["primary_ip"] = primary_ip
        raw_metrics["open_ports"] = open_ports
        raw_metrics["tls_valid"] = tls_valid
        raw_metrics["tls_subject"] = tls_subject or None
        raw_metrics["asn"] = asn
        raw_metrics["hosting_country"] = hosting_country
        raw_metrics["has_mx_records"] = has_mx
        raw_metrics["dns_ttl"] = ttl
        raw_metrics["nameservers"] = nameservers
        raw_metrics["http_probe"] = http_probe

        normalized_risk = min(1.0, max(0.0, risk_points))
        if normalized_risk >= 0.65:
            verdict = "MALICIOUS"
        elif normalized_risk >= 0.35:
            verdict = "SUSPICIOUS"
        else:
            verdict = "BENIGN"

        return AgentEvidence(
            agent_id=self.agent_id,
            agent_name=self.agent_name,
            verdict=verdict,
            risk_score=round(normalized_risk, 3),
            confidence=None,
            provenance="Observed",
            field_provenance={
                "dns_resolution": "Observed",
                "port_probe": "Observed",
                "tls_handshake": "Observed",
                "asn_geoip": asn_prov,
                "mx_ttl_ns": mx_ttl_prov,
                "http_redirects": http_prov,
            },
            findings=findings,
            raw_metrics=raw_metrics
        )
