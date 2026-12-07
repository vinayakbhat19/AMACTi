import httpx
from typing import Dict, Any, List
from backend.app.agents.base import BaseAgent
from backend.app.models.schemas import AgentEvidence
from backend.app.config import settings

class ReputationAgent(BaseAgent):
    def __init__(self):
        super().__init__(
            agent_id="reputation",
            agent_name="Multi-Vendor Reputation & Threat Score Agent",
            default_source="provider:virustotal"
        )

    async def _query_virustotal(self, target_url: str) -> Dict[str, Any]:
        if not settings.VIRUSTOTAL_API_KEY:
            return None
        try:
            async with httpx.AsyncClient(timeout=5.0) as client:
                headers = {"x-apikey": settings.VIRUSTOTAL_API_KEY}
                import base64
                url_id = base64.urlsafe_b64encode(target_url.encode()).decode().strip("=")
                res = await client.get(f"https://www.virustotal.com/api/v3/urls/{url_id}", headers=headers)
                if res.status_code == 200:
                    data = res.json().get("data", {}).get("attributes", {})
                    stats = data.get("last_analysis_stats", {})
                    return {
                        "malicious": stats.get("malicious", 0),
                        "suspicious": stats.get("suspicious", 0),
                        "harmless": stats.get("harmless", 0),
                        "undetected": stats.get("undetected", 0)
                    }
        except Exception as e:
            self.logger.warning(f"VirusTotal query failed: {e}")
        return None

    async def analyze(self, target_url: str, domain: str, context: Dict[str, Any]) -> AgentEvidence:
        findings: List[str] = []
        raw_metrics: Dict[str, Any] = {}
        risk_points = 0.0

        clean_domain = domain.lower()
        is_known_benign = any(clean_domain.endswith(d) for d in [
            "google.com", "google.co.in", "onlinesbi.sbi", "sbi.co.in", "hdfcbank.com",
            "icicibank.com", "github.com", "microsoft.com", "gov.in", "nic.in"
        ])

        demo_mode = bool(context.get("demo_mode", False))
        replay_rep = context.get("_replay_reputation_snapshot")
        trace_collector = context.get("_trace_collector")
        inv_id = context.get("investigation_id")
        ev_id = f"ev:{inv_id}:{self.agent_id}" if inv_id else f"ev:{self.agent_id}"

        import time as _time
        vt_t0 = _time.perf_counter()
        if isinstance(replay_rep, dict):
            import asyncio as _asyncio
            await _asyncio.sleep(0.001)
            if replay_rep.get("status") == "vt_observed":
                vt_data = {
                    "malicious": int(replay_rep.get("malicious_votes", 0)),
                    "suspicious": int(replay_rep.get("suspicious_votes", 0)),
                    "harmless": int(replay_rep.get("harmless_votes", 0)),
                    "undetected": 0,
                }
            else:
                vt_data = None
        else:
            vt_data = await self._query_virustotal(target_url)
        vt_ms = round((_time.perf_counter() - vt_t0) * 1000, 2)
        if trace_collector is not None:
            trace_collector.record_tool_call(
                agent_id=self.agent_id,
                agent_name=self.agent_name,
                tool_name="virustotal_url_lookup",
                sanitized_input={"target_url": target_url, "domain": clean_domain, "mode": "replay_snapshot" if isinstance(replay_rep, dict) else "live_api"},
                policy_decision="allow" if (vt_data or isinstance(replay_rep, dict) or settings.VIRUSTOTAL_API_KEY) else "block",
                duration_ms=vt_ms,
                attempts=1,
                status="completed" if vt_data else "unavailable",
                error_category=None if vt_data else "unconfigured",
                error_summary=None if vt_data else "VirusTotal API key unset or snapshot unavailable",
                evidence_produced=ev_id,
            )

        if vt_data:
            mal = vt_data.get("malicious", 0)
            sus = vt_data.get("suspicious", 0)
            total = mal + sus + vt_data.get("harmless", 0) + vt_data.get("undetected", 0)
            raw_metrics["virustotal"] = {"malicious": mal, "suspicious": sus, "total_vendors": total}
            raw_metrics["abuseipdb"] = None
            raw_metrics["google_safebrowsing"] = None
            raw_metrics["provider_status"] = "OBSERVED"
            if mal > 0:
                findings.append(f"VirusTotal: {mal} / {total} threat intelligence vendors flagged this URL as malicious.")
                risk_points += min(1.0, (mal * 0.15) + 0.3)
            else:
                findings.append(f"VirusTotal: Clean across all {total} participating security vendors.")
            findings.append("AbuseIPDB and Google Safe Browsing unavailable (not queried).")
            provenance = "Observed"
            field_provenance = {
                "virustotal": "Observed",
                "abuseipdb": "Unavailable",
                "google_safebrowsing": "Unavailable"
            }
            normalized_risk = min(1.0, max(0.0, risk_points))
            verdict = "MALICIOUS" if normalized_risk >= 0.65 else ("SUSPICIOUS" if normalized_risk >= 0.35 else "BENIGN")
            confidence = None
        elif demo_mode:
            provenance = "Simulated"
            field_provenance = {
                "virustotal": "Simulated",
                "abuseipdb": "Simulated",
                "google_safebrowsing": "Simulated"
            }
            raw_metrics["provider_status"] = "SIMULATED_DEMO"
            if is_known_benign:
                raw_metrics["virustotal"] = {"malicious": 0, "suspicious": 0, "harmless": 88, "total_vendors": 88}
                raw_metrics["abuseipdb"] = {"abuse_score": 0, "reports": 0}
                raw_metrics["google_safebrowsing"] = "SAFE (DEMO)"
                findings.append("[SIMULATED DEMO] Synthetic reputation fixture: 0 / 88 vendor flags.")
                risk_points = 0.02
            else:
                is_high_risk = any(k in target_url.lower() for k in [
                    "kyc", "otp", "verify", "update", "sbi", "upi", "paytm", "refund", "claim", "reward"
                ]) and any(domain.endswith(tld) for tld in [".xyz", ".top", ".club", ".buzz", ".online", ".site", ".live"])
                if is_high_risk:
                    raw_metrics["virustotal"] = {"malicious": 16, "suspicious": 7, "harmless": 12, "total_vendors": 87}
                    raw_metrics["abuseipdb"] = {"abuse_score": 92, "reports": 34}
                    raw_metrics["google_safebrowsing"] = "SOCIAL_ENGINEERING_PHISHING (DEMO)"
                    findings.append("[SIMULATED DEMO] Synthetic phishing fixture: 16 / 87 vendor flags.")
                    risk_points = 0.88
                else:
                    raw_metrics["virustotal"] = {"malicious": 1, "suspicious": 2, "harmless": 65, "total_vendors": 85}
                    raw_metrics["abuseipdb"] = {"abuse_score": 15, "reports": 2}
                    raw_metrics["google_safebrowsing"] = "UNKNOWN (DEMO)"
                    findings.append("[SIMULATED DEMO] Synthetic reputation fixture.")
                    risk_points = 0.30
            normalized_risk = min(1.0, max(0.0, risk_points))
            verdict = "MALICIOUS" if normalized_risk >= 0.65 else ("SUSPICIOUS" if normalized_risk >= 0.35 else "BENIGN")
            confidence = None
        else:
            raw_metrics["virustotal"] = None
            raw_metrics["abuseipdb"] = None
            raw_metrics["google_safebrowsing"] = None
            raw_metrics["provider_status"] = "UNAVAILABLE"
            findings.append("Reputation telemetry unavailable (no VirusTotal API key configured or lookup returned no record); AbuseIPDB and Google Safe Browsing not integrated.")
            provenance = "Unavailable"
            field_provenance = {
                "virustotal": "Unavailable",
                "abuseipdb": "Unavailable",
                "google_safebrowsing": "Unavailable"
            }
            normalized_risk = 0.0
            verdict = "UNAVAILABLE"
            confidence = None

        return AgentEvidence(
            agent_id=self.agent_id,
            agent_name=self.agent_name,
            verdict=verdict,
            risk_score=round(normalized_risk, 3),
            confidence=confidence,
            provenance=provenance,
            field_provenance=field_provenance,
            findings=findings,
            raw_metrics=raw_metrics
        )
