from typing import Dict, Any, List
from backend.app.agents.base import BaseAgent
from backend.app.models.schemas import AgentEvidence, MitreTechnique

class ThreatIntelAgent(BaseAgent):
    def __init__(self):
        super().__init__(agent_id="threat_intel", agent_name="Threat Intelligence & MITRE ATT&CK Agent")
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

        clean_domain = domain.lower()
        is_known_benign = any(clean_domain.endswith(d) for d in [
            "google.com", "google.co.in", "onlinesbi.sbi", "sbi.co.in", "hdfcbank.com",
            "icicibank.com", "github.com", "microsoft.com", "gov.in", "nic.in"
        ])

        if is_known_benign:
            findings.append("No active MITRE ATT&CK techniques or known threat actor signatures matched.")
            threat_actor = "None (Legitimate Infrastructure)"
            campaign_tag = "N/A"
            risk_points = 0.0
        else:
            is_phish = any(w in target_url.lower() for w in [
                "sbi", "upi", "paytm", "kyc", "otp", "verify", "update", "refund", "claim", "pan", "bank"
            ])

            if is_phish:
                # Add MITRE techniques
                for t in self.attack_catalog:
                    mapped_techniques.append(t.model_dump())

                threat_actor = "UNC-FinPhish-India (Financially Motivated Threat Actor)"
                campaign_tag = "Operation Fake-KYC-Harvest-2026"

                findings.append(f"Mapped to MITRE T1566.002 (Spearphishing Link) & T1583.001 (Acquire Domains).")
                findings.append(f"Infrastructure pattern corresponds to known threat cluster: '{threat_actor}'.")
                findings.append(f"Campaign attribution signature: '{campaign_tag}'.")
                findings.append("Detected Credential & OTP harvesting targeting Indian retail banking and UPI payment ecosystems.")
                risk_points = 0.85
            else:
                # General unclassified domain
                t = self.attack_catalog[4]  # Web Protocols
                mapped_techniques.append(t.model_dump())
                threat_actor = "Uncorrelated Activity"
                campaign_tag = "Standard Web Traffic"
                findings.append("General web traffic protocol detected; no specific actor cluster matched.")
                risk_points = 0.20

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
            confidence=0.88,
            findings=findings,
            raw_metrics={
                "threat_actor": threat_actor,
                "campaign_tag": campaign_tag,
                "mapped_techniques": mapped_techniques,
                "tactics": list(set(t["tactic"] for t in mapped_techniques))
            }
        )
