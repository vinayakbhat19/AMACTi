import re
import datetime
import httpx
from typing import Dict, Any, List, Tuple, Optional
from backend.app.agents.base import BaseAgent
from backend.app.config import settings
from backend.app.models.schemas import AgentEvidence

class DomainIntelAgent(BaseAgent):
    def __init__(self):
        super().__init__(
            agent_id="domain_intel",
            agent_name="Domain Intelligence & Typosquatting Agent",
            default_source="sensor:domain_typosquat_whois"
        )
        self.monitored_brands = {
            "sbi": {"official": ["onlinesbi.sbi", "sbi.co.in", "bank.sbi"], "brand": "State Bank of India"},
            "onlinesbi": {"official": ["onlinesbi.sbi", "sbi.co.in"], "brand": "State Bank of India"},
            "hdfc": {"official": ["hdfcbank.com", "hdfc.com"], "brand": "HDFC Bank"},
            "icici": {"official": ["icicibank.com"], "brand": "ICICI Bank"},
            "axisbank": {"official": ["axisbank.com"], "brand": "Axis Bank"},
            "paytm": {"official": ["paytm.com"], "brand": "Paytm (One97 Communications)"},
            "phonepe": {"official": ["phonepe.com"], "brand": "PhonePe"},
            "gpay": {"official": ["google.com", "pay.google.com"], "brand": "Google Pay"},
            "google": {"official": ["google.com", "google.co.in"], "brand": "Google LLC"},
            "paypal": {"official": ["paypal.com"], "brand": "PayPal Inc"},
            "amazon": {"official": ["amazon.com", "amazon.in"], "brand": "Amazon Inc"},
            "microsoft": {"official": ["microsoft.com", "live.com"], "brand": "Microsoft Corp"},
            "incometax": {"official": ["incometax.gov.in"], "brand": "Income Tax Department of India"},
            "uidai": {"official": ["uidai.gov.in"], "brand": "UIDAI / Aadhaar"}
        }

    def _levenshtein(self, s1: str, s2: str) -> int:
        if len(s1) < len(s2):
            return self._levenshtein(s2, s1)
        if len(s2) == 0:
            return len(s1)
        prev = range(len(s2) + 1)
        for i, c1 in enumerate(s1):
            curr = [i + 1]
            for j, c2 in enumerate(s2):
                insertions = prev[j + 1] + 1
                deletions = curr[j] + 1
                substitutions = prev[j] + (c1 != c2)
                curr.append(min(insertions, deletions, substitutions))
            prev = curr
        return prev[-1]

    def _detect_brand_squatting(self, domain: str) -> Tuple[bool, str, str, float]:
        clean_domain = domain.lower().split(":")[0]
        # Remove common TLDs for matching
        parts = clean_domain.split(".")
        main_label = parts[0] if len(parts) >= 2 else clean_domain

        # 1. Direct official check
        for keyword, info in self.monitored_brands.items():
            if any(clean_domain.endswith(off) for off in info["official"]):
                return False, info["brand"], "OFFICIAL_DOMAIN", 0.0

        # 2. Substring / compound mimicry (e.g., sbi-login, paytm-kyc)
        for keyword, info in self.monitored_brands.items():
            if keyword in clean_domain:
                return True, info["brand"], f"BRAND_SUBSTRING_COMPOUND ({keyword})", 0.85

        # 3. Levenshtein edit distance typosquatting
        for keyword, info in self.monitored_brands.items():
            dist = self._levenshtein(main_label, keyword)
            if dist == 1 and len(keyword) >= 4:
                return True, info["brand"], f"TYPOSQUATTING_EDIT_DISTANCE_1 ({keyword})", 0.80
            elif dist == 2 and len(keyword) >= 6:
                return True, info["brand"], f"TYPOSQUATTING_EDIT_DISTANCE_2 ({keyword})", 0.70

        return False, "", "NO_SQUATTING", 0.0

    async def _query_rdap_domain(self, clean_domain: str) -> Optional[Dict[str, Any]]:
        """Query IETF/ICANN public RDAP JSON API for observed registrar, country & registration age."""
        if not settings.ENABLE_LIVE_INTERNET_TOOLS:
            return None
        from backend.app.services.browser_service import validate_outbound_browser_target

        host = clean_domain.split(":")[0].strip().lower()
        labels = [lbl for lbl in host.split(".") if lbl]
        if len(labels) < 2:
            return None
        candidates = [host]
        if len(labels) > 2:
            candidates.append(".".join(labels[-2:]))

        async with httpx.AsyncClient(timeout=3.5, follow_redirects=True) as client:
            for candidate in candidates:
                ok, _, _ = validate_outbound_browser_target(f"https://{candidate}")
                if not ok:
                    continue
                try:
                    resp = await client.get(
                        f"https://rdap.org/domain/{candidate}",
                        headers={"Accept": "application/rdap+json, application/json"},
                    )
                    if resp.status_code != 200:
                        continue
                    data = resp.json()
                    reg_date_str = None
                    for ev in data.get("events") or []:
                        if isinstance(ev, dict) and ev.get("eventAction") == "registration":
                            reg_date_str = ev.get("eventDate")
                            break
                    age_days = None
                    if reg_date_str:
                        try:
                            dt = datetime.datetime.fromisoformat(str(reg_date_str).replace("Z", "+00:00"))
                            now_utc = datetime.datetime.now(datetime.timezone.utc)
                            if dt.tzinfo is None:
                                dt = dt.replace(tzinfo=datetime.timezone.utc)
                            age_days = max(0, (now_utc - dt).days)
                        except Exception:
                            pass
                    registrar_name = None
                    for ent in data.get("entities") or []:
                        if not isinstance(ent, dict):
                            continue
                        roles = [str(r).lower() for r in (ent.get("roles") or [])]
                        if "registrar" in roles:
                            vcard = ent.get("vcardArray") or []
                            if isinstance(vcard, list) and len(vcard) >= 2 and isinstance(vcard[1], list):
                                for item in vcard[1]:
                                    if isinstance(item, list) and len(item) >= 4 and item[0] == "fn":
                                        registrar_name = str(item[3])
                                        break
                            if not registrar_name and ent.get("handle"):
                                registrar_name = str(ent["handle"])
                            if registrar_name:
                                break
                    country = data.get("country") or (data.get("port43") and None)
                    return {
                        "domain": candidate,
                        "domain_age_days": age_days,
                        "registrar": registrar_name,
                        "country": country,
                        "status": list(data.get("status") or [])[:4],
                    }
                except Exception as exc:
                    self.logger.debug(f"RDAP query failed for {candidate}: {exc}")
        return None

    async def analyze(self, target_url: str, domain: str, context: Dict[str, Any]) -> AgentEvidence:
        import time as _time
        trace_collector = context.get("_trace_collector")
        inv_id = context.get("investigation_id")
        ev_id = f"ev:{inv_id}:{self.agent_id}" if inv_id else f"ev:{self.agent_id}"
        findings: List[str] = []
        risk_points = 0.0

        # Check brand typosquatting / impersonation
        sq_t0 = _time.perf_counter()
        is_squatting, brand_name, squat_type, squat_risk = self._detect_brand_squatting(domain)
        if is_squatting:
            findings.append(f"Target is impersonating {brand_name} via {squat_type}.")
            risk_points += squat_risk
        if trace_collector is not None:
            trace_collector.record_tool_call(
                agent_id=self.agent_id,
                agent_name=self.agent_name,
                tool_name="typosquat_levenshtein",
                sanitized_input={"domain": domain},
                policy_decision="allow",
                execution_kind="local",
                duration_ms=round((_time.perf_counter() - sq_t0) * 1000, 2),
                attempts=1,
                status="completed",
                evidence_produced=ev_id,
            )

        # Simulate or query WHOIS details
        # For known benign top domains
        clean_domain = domain.lower()
        is_known_benign = any(clean_domain.endswith(d) for d in [
            "google.com", "google.co.in", "onlinesbi.sbi", "sbi.co.in", "hdfcbank.com",
            "icicibank.com", "github.com", "microsoft.com", "gov.in", "nic.in"
        ])

        demo_mode = bool(context.get("demo_mode", False))
        replay_dns = context.get("_replay_dns_snapshot")

        # Check if domain resolves in DNS
        import socket
        dns_t0 = _time.perf_counter()
        dns_failed = False
        if isinstance(replay_dns, dict):
            import asyncio as _asyncio
            await _asyncio.sleep(0.001)
            dns_failed = not bool(replay_dns.get("resolvable"))
        else:
            try:
                socket.getaddrinfo(clean_domain.split(':')[0], None, proto=socket.IPPROTO_TCP)
            except Exception:
                dns_failed = True
        if trace_collector is not None:
            trace_collector.record_tool_call(
                agent_id=self.agent_id,
                agent_name=self.agent_name,
                tool_name="dns_delegation_check",
                sanitized_input={"domain": clean_domain.split(":")[0]},
                policy_decision="allow",
                execution_kind="replay" if isinstance(replay_dns, dict) else "external",
                duration_ms=round((_time.perf_counter() - dns_t0) * 1000, 2),
                attempts=1,
                status="failed" if dns_failed else "completed",
                error_category="dns_nxdomain" if dns_failed else None,
                evidence_produced=ev_id,
            )

        domain_age_days = None
        registrar = None
        country = None
        whois_provenance = "Unavailable"

        if dns_failed:
            findings.append(f"Domain '{clean_domain}' failed DNS lookup (NXDOMAIN). No active DNS delegation observed; WHOIS registration was not queried.")
            risk_points += 0.60
            whois_provenance = "Unavailable"
        elif demo_mode:
            whois_provenance = "Simulated"
            if is_known_benign:
                domain_age_days = 4250
                registrar = "MarkMonitor Inc. / National Informatics Centre (Demo)"
                country = "IN"
                findings.append("[SIMULATED DEMO] Enterprise WHOIS history placeholder (>10 years).")
                risk_points = max(0.0, risk_points - 0.7)
            else:
                has_phish_words = any(w in clean_domain for w in ["kyc", "verify", "update", "login", "reward", "refund", "claim"])
                if has_phish_words:
                    domain_age_days = 6
                    registrar = "Simulated Disposable Registrar (Demo)"
                    country = "UNKNOWN"
                    findings.append(f"[SIMULATED DEMO] Domain age simulated at {domain_age_days} days for demonstration.")
                    risk_points += 0.40
                else:
                    domain_age_days = 210
                    registrar = "Simulated Registrar (Demo)"
                    country = "UNKNOWN"
        else:
            rdap_t0 = _time.perf_counter()
            rdap_info = None if isinstance(replay_dns, dict) else await self._query_rdap_domain(clean_domain)
            rdap_ms = round((_time.perf_counter() - rdap_t0) * 1000, 2)
            if rdap_info and (rdap_info.get("domain_age_days") is not None or rdap_info.get("registrar")):
                domain_age_days = rdap_info.get("domain_age_days")
                registrar = rdap_info.get("registrar")
                country = rdap_info.get("country")
                whois_provenance = "Observed"
                age_note = f"{domain_age_days} days old" if domain_age_days is not None else "age unknown"
                findings.append(
                    f"RDAP live lookup for '{rdap_info['domain']}': registrar='{registrar or 'Unknown'}', {age_note}."
                )
                if domain_age_days is not None and domain_age_days < 30:
                    findings.append(f"Newly registered domain ({domain_age_days} days old) increases phishing likelihood.")
                    risk_points += 0.35
                elif is_known_benign or (domain_age_days is not None and domain_age_days >= 365 and not is_squatting):
                    risk_points = max(0.0, risk_points - 0.25)
            elif is_known_benign:
                findings.append("Domain matches local known-benign allowlist heuristic; RDAP registration lookup skipped/unavailable.")
                risk_points = max(0.0, risk_points - 0.7)
            else:
                findings.append(
                    "WHOIS/RDAP registration lookup unavailable (public RDAP returned no record or live internet tools disabled)."
                )
            if trace_collector is not None:
                trace_collector.record_tool_call(
                    agent_id=self.agent_id,
                    agent_name=self.agent_name,
                    tool_name="rdap_domain_lookup",
                    sanitized_input={"domain": clean_domain},
                    policy_decision="allow" if settings.ENABLE_LIVE_INTERNET_TOOLS and not isinstance(replay_dns, dict) else "block",
                    execution_kind="external" if (settings.ENABLE_LIVE_INTERNET_TOOLS and not isinstance(replay_dns, dict) and whois_provenance == "Observed") else None,
                    duration_ms=rdap_ms,
                    attempts=1,
                    status="completed" if whois_provenance == "Observed" else "unavailable",
                    error_category=None if whois_provenance == "Observed" else "unconfigured",
                    error_summary=None if whois_provenance == "Observed" else "RDAP live lookup disabled or returned no record",
                    evidence_produced=ev_id,
                )

        normalized_risk = min(1.0, max(0.0, risk_points))
        if normalized_risk >= 0.65:
            verdict = "MALICIOUS"
        elif normalized_risk >= 0.35:
            verdict = "SUSPICIOUS"
        else:
            verdict = "BENIGN"

        overall_provenance = "Simulated" if (demo_mode and whois_provenance == "Simulated") else "Inferred"

        return AgentEvidence(
            agent_id=self.agent_id,
            agent_name=self.agent_name,
            verdict=verdict,
            risk_score=round(normalized_risk, 3),
            confidence=None,
            provenance=overall_provenance,
            field_provenance={
                "dns_lookup": "Observed",
                "brand_squatting": "Inferred",
                "whois": whois_provenance
            },
            findings=findings,
            raw_metrics={
                "domain_age_days": domain_age_days,
                "registrar": registrar,
                "country": country,
                "whois_status": whois_provenance.upper(),
                "is_squatting": is_squatting,
                "impersonated_brand": brand_name,
                "squatting_technique": squat_type
            }
        )
