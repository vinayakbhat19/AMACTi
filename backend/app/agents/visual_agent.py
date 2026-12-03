import base64
from typing import Dict, Any, List
from backend.app.agents.base import BaseAgent
from backend.app.models.schemas import AgentEvidence
from backend.app.config import settings
from backend.app.services.browser_service import browser_service

class VisualAnalysisAgent(BaseAgent):
    def __init__(self):
        super().__init__(
            agent_id="visual_analysis",
            agent_name="Visual Analysis & Brand Impersonation Agent (★ Novel)",
            default_source="sensor:playwright_chromium_dom"
        )

    async def analyze(self, target_url: str, domain: str, context: Dict[str, Any]) -> AgentEvidence:
        findings: List[str] = []
        raw_metrics: Dict[str, Any] = {}
        risk_points = 0.0

        clean_domain = domain.lower()
        data_uri = context.get("screenshot_data_uri", "")
        dom_data = context.get("dom_data", {})
        demo_mode = bool(context.get("demo_mode", False))

        # Invoke vision or visual DOM analyzer with the real-time screen capture
        vision_res = await browser_service.analyze_with_gpt4o_vision(data_uri, target_url, dom_data, demo_mode=demo_mode)

        brand_detected = vision_res.get("brand_detected")
        domain_brand_match = vision_res.get("domain_brand_match")
        has_login_form = vision_res.get("has_credential_form")
        visual_urgency_detected = vision_res.get("visual_urgency_detected")
        findings = vision_res.get("findings", [])
        risk_points = vision_res.get("risk_score", 0.0)
        provenance = vision_res.get("provenance", "Unavailable")
        field_provenance = vision_res.get("field_provenance", {})

        harvesting_fields = []
        if has_login_form:
            observed_inputs = [i.get("name") or i.get("type") for i in (dom_data.get("inputs") or []) if isinstance(i, dict) and (i.get("name") or i.get("type"))]
            harvesting_fields = observed_inputs or (["login_form_input"] if not demo_mode else ["Net Banking User ID", "Password / UPI PIN", "OTP Verification Code"])

        raw_metrics["detected_brand"] = brand_detected
        raw_metrics["domain_brand_match"] = domain_brand_match
        raw_metrics["has_credential_form"] = has_login_form
        raw_metrics["harvesting_fields"] = harvesting_fields
        raw_metrics["visual_urgency_detected"] = visual_urgency_detected
        raw_metrics["has_screenshot"] = bool(data_uri)
        raw_metrics["captured_at"] = dom_data.get("captured_at")
        raw_metrics["capture_mode"] = dom_data.get("capture_mode", "disabled")
        raw_metrics["load_status"] = dom_data.get("load_status", "UNAVAILABLE")
        raw_metrics["final_url"] = dom_data.get("final_url")
        raw_metrics["http_status"] = dom_data.get("http_status")
        raw_metrics["redirect_chain"] = dom_data.get("redirect_chain", [])
        raw_metrics["external_scripts"] = dom_data.get("external_scripts", 0)
        raw_metrics["api_calls_count"] = dom_data.get("api_calls_count", 0)
        raw_metrics["third_party_domains"] = dom_data.get("third_party_domains", [])
        raw_metrics["network_requests"] = (dom_data.get("network_requests") or [])[:25]
        raw_metrics["site_presence"] = vision_res.get("site_presence") or (
            "DOMAIN_NOT_PRESENT" if dom_data.get("error_code") == "DNS_PROBE_FINISHED_NXDOMAIN" else "UNVERIFIED"
        )
        raw_metrics["placeholder_detected"] = bool(vision_res.get("placeholder_detected", False))
        raw_metrics["placeholder_markers"] = list(vision_res.get("placeholder_markers") or [])
        raw_metrics["screenshot_data_uri"] = data_uri[:50] + "..." if data_uri else ""

        normalized_risk = min(1.0, max(0.0, risk_points))
        if provenance == "Unavailable":
            verdict = "UNAVAILABLE"
        elif normalized_risk >= 0.65:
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
            provenance=provenance,
            field_provenance=field_provenance,
            findings=findings,
            raw_metrics=raw_metrics
        )
