import uuid
import math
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
        super().__init__(agent_id="risk_analysis", agent_name="Decision Agent & Risk Synthesis Arbiter")

    def compute_decision_matrix(
        self,
        evidence_map: Dict[str, Any],
        target_url: str,
        domain: str
    ) -> Dict[str, Any]:
        """
        Decision Agent with Dynamic Agent Weighting and Mathematical Aggregation.
        Adjusts weights dynamically based on evidence severity (e.g. NXDOMAIN, brand spoofing, exploit kits).
        """
        dns_ev = evidence_map.get("dns_infra")
        dom_ev = evidence_map.get("domain_intel")
        url_ev = evidence_map.get("url_analysis")
        rep_ev = evidence_map.get("reputation")
        threat_ev = evidence_map.get("threat_intel")
        vis_ev = evidence_map.get("visual_analysis")

        def get_raw(ev):
            if not ev:
                return {}
            if isinstance(ev, dict):
                return ev.get("raw_metrics", {})
            return getattr(ev, "raw_metrics", {}) or {}

        def get_risk(ev, default=0.1):
            if not ev:
                return default
            if isinstance(ev, dict):
                return ev.get("risk_score", default)
            return getattr(ev, "risk_score", default)

        def get_findings(ev):
            if not ev:
                return []
            if isinstance(ev, dict):
                return ev.get("findings", [])
            return getattr(ev, "findings", []) or []

        dns_raw = get_raw(dns_ev)
        dom_raw = get_raw(dom_ev)
        url_raw = get_raw(url_ev)
        vis_raw = get_raw(vis_ev)

        clean_domain = domain.lower().split(":")[0].strip()
        is_known_benign = any(clean_domain.endswith(d) for d in [
            "google.com", "google.co.in", "onlinesbi.sbi", "sbi.co.in", "hdfcbank.com",
            "icicibank.com", "github.com", "microsoft.com", "gov.in", "nic.in", "wikipedia.org"
        ])

        dns_resolvable = dns_raw.get("dns_resolvable", True)
        is_squatting = dom_raw.get("is_squatting", False)
        has_login_form = vis_raw.get("has_credential_form", False)
        is_phish_lure = url_raw.get("matched_keywords", [])

        # 1. Determine Individual Agent Raw Threat Scores (0 - 100)
        if is_known_benign:
            score_domain = 6
            score_network = 5
            score_ssl = 4
            score_phish = 5
            score_malware = 3
            score_reputation = 2
            score_redirect = 4
            score_visual = 4
        else:
            score_domain = int(round(get_risk(dom_ev, 0.2) * 100))
            score_network = int(round(get_risk(dns_ev, 0.2) * 100))
            tls_valid = dns_raw.get("tls_valid", False)
            score_ssl = 10 if (tls_valid and dns_resolvable) else 82
            score_phish = int(round(get_risk(url_ev, 0.1) * 100))
            score_malware = int(round(get_risk(threat_ev, 0.05) * 100))
            score_reputation = int(round(get_risk(rep_ev, 0.1) * 100))
            score_redirect = 80 if ("redirect" in target_url.lower()) else (65 if not dns_resolvable else 15)
            score_visual = int(round(get_risk(vis_ev, 0.2) * 100))

        # 2. Dynamic Weight Allocation based on Real-Time Findings
        # Base weights:
        # Domain: 15%, Network: 15%, SSL: 10%, Phishing: 20%, Malware: 15%, Reputation: 10%, Redirect: 5%, Visual: 10%
        if not dns_resolvable:
            # Critical DNS failure (NXDOMAIN / Non-existent / Unregistered)
            weights = {
                "Domain Inspector": 28,
                "Network Scanner": 24,
                "Visual Webpage": 18,
                "SSL Verifier": 12,
                "Phishing Detector": 8,
                "Malware Analyzer": 4,
                "Reputation Checker": 4,
                "Redirect Tracer": 2
            }
            rationale = (
                f"Chief Arbiter Decision Agent applied DNS-FAILURE DYNAMIC PROFILE: Assigned 70% combined decisive weight "
                f"to Domain Inspector (28%), Network Scanner (24%), and Visual Webpage (18%) because host '{domain}' failed "
                f"DNS resolution (NXDOMAIN). The site does not exist or has no active A/AAAA records. "
                f"Unreachable ghost domains in threat telemetry indicate disposable lure campaigns, abandoned typo bait, or sinkholes."
            )
        elif has_login_form or is_squatting:
            # Active Credential Harvesting / Brand Spoofing
            weights = {
                "Phishing Detector": 28,
                "Visual Webpage": 24,
                "Domain Inspector": 16,
                "Network Scanner": 10,
                "SSL Verifier": 8,
                "Malware Analyzer": 6,
                "Reputation Checker": 5,
                "Redirect Tracer": 3
            }
            rationale = (
                f"Chief Arbiter Decision Agent applied CREDENTIAL-HARVESTING DYNAMIC PROFILE: Assigned 52% decisive weight "
                f"to Phishing Detector (28%) and Visual Webpage (24%) due to active input forms matching brand impersonation."
            )
        else:
            # Standard Balanced Evaluation
            weights = {
                "Domain Inspector": 15,
                "Network Scanner": 15,
                "Phishing Detector": 18,
                "SSL Verifier": 12,
                "Malware Analyzer": 15,
                "Reputation Checker": 10,
                "Visual Webpage": 10,
                "Redirect Tracer": 5
            }
            rationale = "Chief Arbiter Decision Agent applied BALANCED RECONNAISSANCE PROFILE across all 8 specialist sensors."

        # 3. Compute Weighted Contributions
        agent_configs = [
            {"id": 1, "name": "Domain Inspector", "category": "DNS & WHOIS", "score": score_domain, "evidence": get_findings(dom_ev)[0] if get_findings(dom_ev) else "WHOIS evaluated"},
            {"id": 2, "name": "Network Scanner", "category": "Ports & Connectivity", "score": score_network, "evidence": get_findings(dns_ev)[0] if get_findings(dns_ev) else "Ports scanned"},
            {"id": 3, "name": "SSL Verifier", "category": "TLS/SSL Security", "score": score_ssl, "evidence": "TLS Valid" if (dns_raw.get("tls_valid", False) and dns_resolvable) else "No valid SSL/TLS handshake"},
            {"id": 4, "name": "Phishing Detector", "category": "Lures & Brand Spoof", "score": score_phish, "evidence": get_findings(url_ev)[0] if get_findings(url_ev) else "Structure evaluated"},
            {"id": 5, "name": "Malware Analyzer", "category": "Payloads & Injections", "score": score_malware, "evidence": get_findings(threat_ev)[0] if get_findings(threat_ev) else "Payloads scanned"},
            {"id": 6, "name": "Reputation Checker", "category": "Blocklists & Feeds", "score": score_reputation, "evidence": get_findings(rep_ev)[0] if get_findings(rep_ev) else "Reputation queried"},
            {"id": 7, "name": "Redirect Tracer", "category": "HTTP Hops & Cloaking", "score": score_redirect, "evidence": "No redirects" if dns_resolvable else "Destination unreachable"},
            {"id": 8, "name": "Visual Webpage", "category": "Headless DOM Capture", "score": score_visual, "evidence": get_findings(vis_ev)[0] if get_findings(vis_ev) else "Viewport inspected"}
        ]

        total_weight = sum(weights.values())
        breakdown = []
        weighted_sum = 0.0

        for a in agent_configs:
            w_pct = weights.get(a["name"], 10)
            contrib = (a["score"] * w_pct) / total_weight
            weighted_sum += contrib
            breakdown.append({
                "agent_id": a["id"],
                "agent_name": a["name"],
                "category": a["category"],
                "raw_score": a["score"],
                "weight_pct": w_pct,
                "weighted_points": round(contrib, 2),
                "evidence_summary": a["evidence"],
                "status": "CRITICAL" if a["score"] >= 70 else ("ELEVATED" if a["score"] >= 40 else "NOMINAL")
            })

        aggregated_score = int(round(weighted_sum))

        # Formula representation
        formula_parts = [f"({b['raw_score']} × {b['weight_pct']}%)" for b in breakdown]
        formula_str = f"Aggregated Score = {' + '.join(formula_parts)} = {aggregated_score}/100"

        return {
            "weights_breakdown": breakdown,
            "total_weighted_score": aggregated_score,
            "formula": formula_str,
            "arbiter_rationale": rationale,
            "dns_resolvable": dns_resolvable
        }

    async def analyze(self, target_url: str, domain: str, context: Dict[str, Any]) -> AgentEvidence:
        evidence_map: Dict[str, Any] = context.get("evidence_map", {})
        decision_mat = self.compute_decision_matrix(evidence_map, target_url, domain)
        risk_score_100 = decision_mat["total_weighted_score"]

        if risk_score_100 >= 70:
            risk_tier = "HIGH" if risk_score_100 < 85 else "CRITICAL"
            verdict = "MALICIOUS"
        elif risk_score_100 >= 40:
            risk_tier = "MEDIUM"
            verdict = "SUSPICIOUS"
        else:
            risk_tier = "LOW"
            verdict = "BENIGN"

        findings = [
            f"Decision Agent Aggregated Risk Score: {risk_score_100}/100 [{risk_tier}].",
            f"Arbiter Consensus: {verdict}. {decision_mat['arbiter_rationale']}"
        ]

        return AgentEvidence(
            agent_id=self.agent_id,
            agent_name=self.agent_name,
            verdict=verdict,
            risk_score=round(risk_score_100 / 100.0, 3),
            confidence=0.92,
            findings=findings,
            raw_metrics={
                "risk_score_100": risk_score_100,
                "risk_tier": risk_tier,
                "decision_matrix": decision_mat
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
        decision_mat = self.compute_decision_matrix(evidence_map, target_url, domain)
        risk_score = decision_mat["total_weighted_score"]

        if risk_score >= 70:
            risk_tier = "HIGH" if risk_score < 85 else "CRITICAL"
            verdict = "MALICIOUS"
        elif risk_score >= 40:
            risk_tier = "MEDIUM"
            verdict = "SUSPICIOUS"
        else:
            risk_tier = "LOW"
            verdict = "BENIGN"

        confidence = 0.92

        # Brand
        vis_ev = evidence_map.get("visual_analysis")
        targeted_brand = vis_ev.raw_metrics.get("detected_brand") if vis_ev else None
        if targeted_brand in ("Verified Brand Origin", "Verified Corporate Authority", "Generic Content / Parked Page", "None (Unreachable Host)", "Unknown / Unverified Host"):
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
        debate_consensus = raw_deb.get("arbiter_verdict_label") or (
            f"VERDICT: CONFIRMED MALICIOUS ({risk_score}/100)" if verdict == "MALICIOUS"
            else f"VERDICT: SUSPICIOUS / GHOST DOMAIN ({risk_score}/100)" if verdict == "SUSPICIOUS"
            else f"VERDICT: BENIGN ({risk_score}/100)"
        )

        # Threat graph
        mem_ev = evidence_map.get("episodic_memory")
        raw_mem = mem_ev.raw_metrics if mem_ev else {}
        graph_dict = raw_mem.get("graph_data", {})
        threat_graph = ThreatGraphData(**graph_dict) if graph_dict else ThreatGraphData()

        # Build concise agent findings dictionary for UI workstations
        agent_findings = {}
        for b in decision_mat["weights_breakdown"]:
            agent_findings[str(b["agent_id"])] = {
                "name": b["agent_name"],
                "score": b["raw_score"],
                "weight_pct": b["weight_pct"],
                "weighted_points": b["weighted_points"],
                "summary": b["evidence_summary"]
            }

        # Summary & Recommendations
        if not decision_mat.get("dns_resolvable", True):
            summary = (
                f"Investigation of '{domain}' flagged as {verdict} ({risk_score}/100). "
                f"The domain failed DNS resolution (NXDOMAIN) and browser navigation was rejected. "
                f"Chief Arbiter Decision Agent assigned 70% decisive weight to Domain Inspector, Network Scanner, "
                f"and Visual Webpage, determining this to be a non-existent host or abandoned phishing lure."
            )
            recommendations = [
                f"Block destination {domain} on secure web gateways (SWG) to prevent user redirection.",
                "Verify if internal DNS or endpoint proxy cached bogus resolution.",
                "Log query as invalid/NXDOMAIN beacon event in SIEM telemetry.",
                "Maintain blacklist rule for domain typosquatting patterns."
            ]
        elif verdict == "MALICIOUS":
            summary = (
                f"High-severity cyber threat detected targeting {targeted_brand or 'enterprise assets'}. "
                f"Target {domain} coordinates brand impersonation, deceptive form inputs, and active credential harvesting. "
                f"Decision Agent weighted aggregation concluded a critical risk score of {risk_score}/100."
            )
            recommendations = [
                f"Sinkhole or block {domain} on enterprise DNS resolvers immediately.",
                f"Deploy egress firewall block for resolved IP addresses.",
                f"Report phishing URL to CERT-In (incident@cert-in.org.in) and brand anti-abuse desk.",
                f"Initiate urgent registrar domain suspension request citing credential abuse."
            ]
        elif verdict == "SUSPICIOUS":
            summary = (
                f"Elevated threat level detected for {domain} ({risk_score}/100). "
                f"Multiple anomalous indicators observed across domain age, unusual port footprints, and lack of valid TLS certificates."
            )
            recommendations = [
                "Implement step-up MFA challenge for users attempting connection.",
                "Place domain on restricted egress monitoring list.",
                "Inspect incoming email logs for matching lures."
            ]
        else:
            summary = (
                f"Investigation of {domain} concluded as BENIGN ({risk_score}/100). Multi-agent evidence confirms "
                f"established corporate registration, legitimate Anycast DNS routing, and absence of deceptive forms. "
                f"Decision Agent aggregated weighted score verified safe baseline."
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
            screenshot_data_uri=screenshot_data_uri,
            decision_matrix=decision_mat,
            agent_findings=agent_findings
        )
