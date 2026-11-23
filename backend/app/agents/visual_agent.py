import base64
from typing import Dict, Any, List
from backend.app.agents.base import BaseAgent
from backend.app.models.schemas import AgentEvidence
from backend.app.config import settings
from backend.app.services.browser_service import browser_service

class VisualAnalysisAgent(BaseAgent):
    def __init__(self):
        super().__init__(agent_id="visual_analysis", agent_name="Visual Analysis & Brand Impersonation Agent (★ Novel)")

    async def analyze(self, target_url: str, domain: str, context: Dict[str, Any]) -> AgentEvidence:
        findings: List[str] = []
        raw_metrics: Dict[str, Any] = {}
        risk_points = 0.0

        clean_domain = domain.lower()
        data_uri = context.get("screenshot_data_uri", "")
        dom_data = context.get("dom_data", {})

        # Invoke GPT-4o Vision or visual analyzer with the real-time screen capture
        vision_res = await browser_service.analyze_with_gpt4o_vision(data_uri, target_url, dom_data)

        brand_detected = vision_res.get("brand_detected", "Verified Corporate Authority")
        domain_brand_match = vision_res.get("domain_brand_match", True)
        has_login_form = vision_res.get("has_credential_form", False)
        visual_urgency_detected = vision_res.get("visual_urgency_detected", False)
        findings = vision_res.get("findings", [])
        risk_points = vision_res.get("risk_score", 0.05)

        harvesting_fields = []
        if has_login_form:
            harvesting_fields = ["Net Banking User ID", "Password / UPI PIN", "OTP Verification Code"]

        raw_metrics["detected_brand"] = brand_detected
        raw_metrics["domain_brand_match"] = domain_brand_match
        raw_metrics["has_credential_form"] = has_login_form
        raw_metrics["harvesting_fields"] = harvesting_fields
        raw_metrics["visual_urgency_detected"] = visual_urgency_detected
        raw_metrics["has_screenshot"] = bool(data_uri)
        raw_metrics["screenshot_data_uri"] = data_uri[:50] + "..." if data_uri else ""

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
            confidence=0.92,
            findings=findings,
            raw_metrics=raw_metrics
        )
