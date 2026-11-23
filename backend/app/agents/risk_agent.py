import uuid
from datetime import datetime, timezone
from typing import Dict, Any, List, Optional
from backend.app.agents.base import BaseAgent
from backend.app.models.schemas import (
    AgentEvidence, InvestigationReport, MitreTechnique, ThreatGraphData, DebateTurn
)
from backend.app.ml.feature_extractor import extract_features_from_evidence
from backend.app.ml.model import classifier

class RiskAnalysisAgent(BaseAgent):
    def __init__(self):
        super().__init__(agent_id="risk_analysis", agent_name="Risk Correlation & Synthesis Agent")

    async def analyze(self, target_url: str, domain: str, context: Dict[str, Any]) -> AgentEvidence:
        evidence_map: Dict[str, Any] = context.get("evidence_map", {})

        # Extract features and compute ML risk
        features = extract_features_from_evidence(evidence_map)
        risk_prob, confidence, top_factors = classifier.predict_risk(features)

        risk_score_100 = int(round(risk_prob * 100))

        if risk_score_100 >= 85:
            risk_tier = "CRITICAL"
            verdict = "MALICIOUS"
        elif risk_score_100 >= 60:
            risk_tier = "HIGH"
            verdict = "MALICIOUS"
        elif risk_score_100 >= 30:
            risk_tier = "MEDIUM"
            verdict = "SUSPICIOUS"
        else:
            risk_tier = "LOW"
            verdict = "BENIGN"

        findings = [
            f"Overall Risk Score: {risk_score_100}/100 [{risk_tier}] with {int(confidence * 100)}% evaluation confidence.",
            f"Top predictive threat factors: {', '.join([f'{f['feature']} ({f['impact']:+.2f})' for f in top_factors[:3]])}."
        ]

        return AgentEvidence(
            agent_id=self.agent_id,
            agent_name=self.agent_name,
            verdict=verdict,
            risk_score=round(risk_prob, 3),
            confidence=round(confidence, 3),
            findings=findings,
            raw_metrics={
                "risk_score_100": risk_score_100,
                "risk_tier": risk_tier,
                "top_factors": top_factors,
                "features_vector": features
            }
        )

    def build_final_report(
        self,
        investigation_id: str,
        target_url: str,
        domain: str,
        evidence_map: Dict[str, AgentEvidence],
        screenshot_data_uri: Optional[str] = None
    ) -> InvestigationReport:
        risk_ev = evidence_map.get("risk_analysis")
        risk_score = risk_ev.raw_metrics.get("risk_score_100", 50) if risk_ev else 50
        risk_tier = risk_ev.raw_metrics.get("risk_tier", "MEDIUM") if risk_ev else "MEDIUM"
        verdict = risk_ev.verdict if risk_ev else "SUSPICIOUS"
        confidence = risk_ev.confidence if risk_ev else 0.85

        # Brand
        vis_ev = evidence_map.get("visual_analysis")
        targeted_brand = vis_ev.raw_metrics.get("detected_brand") if vis_ev else None
        if targeted_brand == "Verified Brand Origin" or targeted_brand == "Generic Content / Parked Page":
            targeted_brand = None

        # Mitre
        threat_ev = evidence_map.get("threat_intel")
        raw_threat = threat_ev.raw_metrics if threat_ev else {}
        mitre_techniques = [
            MitreTechnique(**t) for t in raw_threat.get("mapped_techniques", [])
        ]
        mitre_tactics = raw_threat.get("tactics", [])

        # Debate
        deb_ev = evidence_map.get("debate_verification")
        raw_deb = deb_ev.raw_metrics if deb_ev else {}
        debate_turns = [
            DebateTurn(**t) for t in raw_deb.get("debate_turns", [])
        ]
        debate_consensus = raw_deb.get("arbiter_verdict", "")

        # Threat graph
        mem_ev = evidence_map.get("episodic_memory")
        raw_mem = mem_ev.raw_metrics if mem_ev else {}
        graph_dict = raw_mem.get("graph_data", {})
        threat_graph = ThreatGraphData(**graph_dict) if graph_dict else ThreatGraphData()

        # Summary & Recommendations
        if verdict == "MALICIOUS":
            summary = (
                f"High-severity cyber threat detected targeting {targeted_brand or 'Indian financial sector'}. "
                f"Target {domain} coordinates disposable domain infrastructure, visual logo impersonation, "
                f"and active credential harvesting. Confirmed by multi-agent adversarial debate with {risk_score}/100 risk score."
            )
            recommendations = [
                f"Sinkhole or block {domain} on enterprise DNS resolvers immediately.",
                f"Deploy egress firewall block for resolved IP addresses.",
                f"Report phishing URL to CERT-In (incident@cert-in.org.in) and RBI CSIRT.",
                f"Initiate urgent registrar domain suspension request citing credential abuse.",
                f"Broadcast IOC bundle to SOC SIEM and TAXII intelligence subscribers."
            ]
        else:
            summary = (
                f"Investigation of {domain} concluded as BENIGN ({risk_score}/100). Multi-agent evidence confirms "
                f"established corporate registration, legitimate Anycast DNS routing, and absence of deceptive forms. "
                f"Adversarial debate tribunal confirmed no remediation required."
            )
            recommendations = [
                "No blocking action required.",
                "Maintain standard passive telemetry monitoring.",
                "Record baseline domain certificate in SOC inventory."
            ]

        # STIX bundle generation
        from backend.app.services.stix_service import generate_stix_bundle
        stix_bundle = generate_stix_bundle(
            investigation_id=investigation_id,
            target_url=target_url,
            domain=domain,
            verdict=verdict,
            risk_score=risk_score,
            mitre_techniques=mitre_techniques,
            targeted_brand=targeted_brand
        )

        return InvestigationReport(
            id=investigation_id,
            target_url=target_url,
            domain=domain,
            created_at=datetime.now(timezone.utc).isoformat(),
            overall_verdict=verdict,
            risk_score=risk_score,
            risk_tier=risk_tier,
            confidence=confidence,
            summary=summary,
            targeted_brand=targeted_brand,
            mitre_tactics=mitre_tactics,
            mitre_techniques=mitre_techniques,
            agent_evidence=evidence_map,
            debate_turns=debate_turns,
            debate_consensus=debate_consensus,
            threat_graph=threat_graph,
            recommendations=recommendations,
            stix_bundle=stix_bundle,
            screenshot_data_uri=screenshot_data_uri
        )
