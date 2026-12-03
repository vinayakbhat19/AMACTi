from typing import Dict, Any, List
from backend.app.agents.base import BaseAgent
from backend.app.models.schemas import AgentEvidence, MitreTechnique

class ThreatIntelAgent(BaseAgent):
    def __init__(self):
        super().__init__(
            agent_id="threat_intel",
            agent_name="Threat Intelligence & MITRE ATT&CK Agent",
            default_source="engine:mitre_heuristic_mapper"
        )
        self.attack_catalog = [
            MitreTechnique(
                id="T1566.002",
                name="Phishing: Spearphishing Link",
                tactic="Initial Access",
                description="Adversaries send targeted messages with a malicious link to induce victim interaction."
            ),
            MitreTechnique(
                id="T1583.001",
                name="Acquire Infrastructure: Domains",
                tactic="Resource Development",
                description="Adversaries acquire domains that look similar to trusted brands or spoof target entities."
            ),
            MitreTechnique(
                id="T1608.005",
                name="Stage Capabilities: Link Target",
                tactic="Resource Development",
                description="Adversaries stage websites or links before delivering them to targets."
            ),
            MitreTechnique(
                id="T1598.003",
                name="Phishing for Information: Spearphishing Link",
                tactic="Reconnaissance",
                description="Adversaries solicit sensitive information like credentials or OTPs via targeted links."
            ),
            MitreTechnique(
                id="T1071.001",
                name="Application Layer Protocol: Web Protocols",
                tactic="Command and Control",
                description="Adversaries communicate using application layer protocols (HTTP/HTTPS) to blend with normal traffic."
            )
        ]

    async def analyze(self, target_url: str, domain: str, context: Dict[str, Any]) -> AgentEvidence:
        findings: List[str] = []
        mapped_techniques: List[Dict[str, str]] = []
        risk_points = 0.0

        demo_mode = bool(context.get("demo_mode", False))
        clean_domain = domain.lower()
        is_known_benign = any(clean_domain.endswith(d) for d in [
            "google.com", "google.co.in", "onlinesbi.sbi", "sbi.co.in", "hdfcbank.com",
            "icicibank.com", "github.com", "microsoft.com", "gov.in", "nic.in"
        ])

        if is_known_benign:
            findings.append("No active MITRE ATT&CK techniques matched by heuristic rules.")
            threat_actor = "None (Simulated Benign Baseline)" if demo_mode else None
            campaign_tag = "N/A (Demo)" if demo_mode else None
            risk_points = 0.0
            provenance = "Inferred"
            feed_provenance = "Simulated" if demo_mode else "Unavailable"
        else:
            is_phish = any(w in target_url.lower() for w in [
                "sbi", "upi", "paytm", "kyc", "otp", "verify", "update", "refund", "claim", "pan", "bank"
            ])

            if is_phish:
                for t in self.attack_catalog:
                    mapped_techniques.append(t.model_dump())

                if demo_mode:
                    threat_actor = "UNC-FinPhish-India (Simulated Demo Actor)"
                    campaign_tag = "Operation Fake-KYC-Harvest-2026 (Demo)"
                    provenance = "Simulated"
                    feed_provenance = "Simulated"
                    findings.append("[SIMULATED DEMO] Synthetic actor attribution & MITRE ATT&CK pattern mapping.")
                else:
                    threat_actor = None
                    campaign_tag = None
                    provenance = "Inferred"
                    feed_provenance = "Unavailable"
                    findings.append("Mapped heuristically to MITRE T1566.002 (Spearphishing Link) & T1583.001 (Acquire Domains) based on URL keywords.")
                    findings.append("Live threat-actor attribution feed unavailable; no verified CTI cluster lookup performed.")
                risk_points = 0.85
            else:
                t = self.attack_catalog[4]  # Web Protocols
                mapped_techniques.append(t.model_dump())
                threat_actor = "Uncorrelated Activity (Demo)" if demo_mode else None
                campaign_tag = "Standard Web Traffic (Demo)" if demo_mode else None
                findings.append("General web protocol baseline; no MITRE phishing keywords matched.")
                risk_points = 0.20
                provenance = "Inferred"
                feed_provenance = "Simulated" if demo_mode else "Unavailable"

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
            provenance=provenance,
            field_provenance={
                "mitre_mapping": provenance,
                "threat_actor_feed": feed_provenance
            },
            findings=findings,
            raw_metrics={
                "threat_actor": threat_actor,
                "campaign_tag": campaign_tag,
                "mapped_techniques": mapped_techniques,
                "tactics": list(set(t["tactic"] for t in mapped_techniques))
            }
        )
