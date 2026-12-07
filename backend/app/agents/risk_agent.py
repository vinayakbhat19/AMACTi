import uuid
import math
from datetime import datetime, timezone
from typing import Dict, Any, List, Optional
from backend.app.agents.base import BaseAgent
from backend.app.models.schemas import (
    AgentEvidence, InvestigationReport, MitreTechnique, ThreatGraphData, DebateTurn,
    ScoreContribution, ScoreExplanation
)
from backend.app.ml.feature_extractor import extract_features_from_evidence
from backend.app.ml.model import classifier

class RiskAnalysisAgent(BaseAgent):
    def __init__(self):
        super().__init__(
            agent_id="risk_analysis",
            agent_name="Decision Agent & Risk Synthesis Arbiter",
            default_source="engine:risk_matrix_correlation"
        )

    @staticmethod
    def _ev_field(ev: Any, key: str, default: Any = None) -> Any:
        if not ev:
            return default
        if isinstance(ev, dict):
            return ev.get(key, default)
        return getattr(ev, key, default)

    def _detect_contradictions(
        self,
        evidence_map: Dict[str, Any],
        is_known_benign: bool,
        dns_resolvable: bool,
        tls_valid: bool,
        is_squatting: bool,
        score_phish: int,
        score_domain: int,
        score_malware: int,
        score_reputation: int,
        score_visual: int,
        rep_prov: str,
        vis_prov: str,
    ) -> List[Dict[str, Any]]:
        contradictions: List[Dict[str, Any]] = []
        url_ev = evidence_map.get("url_analysis")
        dom_ev = evidence_map.get("domain_intel")
        dns_ev = evidence_map.get("dns_infra")
        rep_ev = evidence_map.get("reputation")
        vis_ev = evidence_map.get("visual_analysis")
        threat_ev = evidence_map.get("threat_intel")
        vis_raw = self._ev_field(vis_ev, "raw_metrics", {}) or {}

        url_id = self._ev_field(url_ev, "evidence_id", "ev:url_analysis")
        dom_id = self._ev_field(dom_ev, "evidence_id", "ev:domain_intel")
        dns_id = self._ev_field(dns_ev, "evidence_id", "ev:dns_infra")
        rep_id = self._ev_field(rep_ev, "evidence_id", "ev:reputation")
        vis_id = self._ev_field(vis_ev, "evidence_id", "ev:visual_analysis")

        lexical_flagged = max(score_phish, score_domain, score_malware) >= 45
        lead_flag_agent = "url_analysis" if score_phish >= max(score_domain, score_malware) else ("domain_intel" if score_domain >= score_malware else "threat_intel")
        lead_flag_id = url_id if lead_flag_agent == "url_analysis" else (dom_id if lead_flag_agent == "domain_intel" else self._ev_field(threat_ev, "evidence_id", "ev:threat_intel"))

        # 1. Heuristic/lexical phishing risk vs observed clean external reputation
        if lexical_flagged and rep_ev and rep_prov == "Observed" and score_reputation <= 15:
            contradictions.append({
                "contradiction_id": "CONTRA_LEXICAL_VS_CLEAN_REP",
                "summary": "Lexical/domain heuristics flagged elevated phishing risk, while observed external reputation feeds reported clean/low detections.",
                "signal_a": {"agent_id": lead_flag_agent, "evidence_id": lead_flag_id, "stance": "ELEVATED_RISK", "detail": f"Heuristic/brand risk={max(score_phish, score_domain, score_malware)}/100"},
                "signal_b": {"agent_id": "reputation", "evidence_id": rep_id, "stance": "CLEAN_OBSERVED", "detail": f"Observed reputation score={score_reputation}/100"},
                "clean_vs_flagged": True,
            })

        # 2. Lexical/domain phishing risk vs observed clean live DOM / visual check
        if lexical_flagged and vis_ev and vis_prov == "Observed" and vis_raw.get("has_credential_form") is False and vis_raw.get("domain_brand_match") is True and score_visual <= 15:
            contradictions.append({
                "contradiction_id": "CONTRA_LEXICAL_VS_CLEAN_VISUAL",
                "summary": "Lexical/domain heuristics flagged risk, while observed DOM/visual inspection found no credential form or brand mismatch.",
                "signal_a": {"agent_id": lead_flag_agent, "evidence_id": lead_flag_id, "stance": "ELEVATED_RISK", "detail": f"Heuristic/brand risk={max(score_phish, score_domain, score_malware)}/100"},
                "signal_b": {"agent_id": "visual_analysis", "evidence_id": vis_id, "stance": "CLEAN_OBSERVED", "detail": f"Observed visual/DOM risk={score_visual}/100 (no credential form)"},
                "clean_vs_flagged": True,
            })

        # 3. Valid HTTPS TLS handshake alongside brand squatting / credential harvesting
        if dns_resolvable and tls_valid and (is_squatting or bool(vis_raw.get("has_credential_form"))):
            contradictions.append({
                "contradiction_id": "CONTRA_VALID_TLS_VS_PHISH_SIGNALS",
                "summary": "Host completed a valid TLS handshake on port 443, conflicting with brand squatting or credential-harvesting indicators.",
                "signal_a": {"agent_id": "dns_infra", "evidence_id": dns_id, "stance": "TLS_VALID", "detail": "Port 443 TLS handshake succeeded"},
                "signal_b": {"agent_id": "visual_analysis" if vis_raw.get("has_credential_form") else "domain_intel", "evidence_id": vis_id if vis_raw.get("has_credential_form") else dom_id, "stance": "PHISHING_INDICATOR", "detail": "Credential form or domain squatting detected"},
                "clean_vs_flagged": False,
            })

        # 4. Unreachable / NXDOMAIN host vs static phishing keywords or squatting
        if not dns_resolvable and (score_phish >= 50 or is_squatting):
            contradictions.append({
                "contradiction_id": "CONTRA_NXDOMAIN_VS_STATIC_PHISH",
                "summary": "DNS lookup returned NXDOMAIN (no live page payload observed), contrasting with static phishing/typosquatting markers.",
                "signal_a": {"agent_id": "dns_infra", "evidence_id": dns_id, "stance": "UNREACHABLE_NXDOMAIN", "detail": "No active DNS A/AAAA resolution"},
                "signal_b": {"agent_id": lead_flag_agent, "evidence_id": lead_flag_id, "stance": "STATIC_PHISH_LURE", "detail": f"Static lexical/brand risk={max(score_phish, score_domain)}/100"},
                "clean_vs_flagged": False,
            })

        # 5. Known benign domain allowlist vs elevated raw sensor heuristic
        raw_url_risk = int(round(float(self._ev_field(url_ev, "risk_score", 0.0) or 0.0) * 100))
        raw_dom_risk = int(round(float(self._ev_field(dom_ev, "risk_score", 0.0) or 0.0) * 100))
        if is_known_benign and max(raw_url_risk, raw_dom_risk) >= 40:
            contradictions.append({
                "contradiction_id": "CONTRA_ALLOWLIST_VS_HEURISTIC",
                "summary": "Domain matched known-benign baseline allowlist despite elevated raw lexical/domain heuristic signals.",
                "signal_a": {"agent_id": "risk_analysis", "evidence_id": "ev:risk_analysis", "stance": "ALLOWLIST_BASELINE", "detail": "Known legitimate corporate/government domain"},
                "signal_b": {"agent_id": "url_analysis" if raw_url_risk >= raw_dom_risk else "domain_intel", "evidence_id": url_id if raw_url_risk >= raw_dom_risk else dom_id, "stance": "RAW_HEURISTIC_ELEVATED", "detail": f"Raw heuristic score={max(raw_url_risk, raw_dom_risk)}/100"},
                "clean_vs_flagged": False,
            })

        return contradictions

    def _build_agent_attribution(
        self,
        evidence_map: Dict[str, Any],
        breakdown: List[Dict[str, Any]],
    ) -> Dict[str, Any]:
        affected_score: List[Dict[str, Any]] = []
        context_only: List[Dict[str, Any]] = []
        no_effect: List[Dict[str, Any]] = []

        for b in breakdown:
            if b["weight_pct"] > 0 and b["collection_status"] not in ("timed_out", "failed") and b["provenance"] != "Unavailable":
                affected_score.append({
                    "agent_id": b["evidence_agent_id"],
                    "display_name": b["agent_name"],
                    "evidence_id": b["evidence_id"],
                    "rule_id": b["rule_id"],
                    "weight_pct": b["weight_pct"],
                    "signed_delta": b["signed_delta"],
                    "provenance": b["provenance"],
                    "reason": f"Applied {b['weight_pct']}% active weight ({b['signed_delta']} points via {b['rule_id']}).",
                })
            else:
                if b["collection_status"] == "timed_out":
                    reason = "Agent timed out — assigned 0% weight and 0.0 score delta."
                elif b["collection_status"] == "failed":
                    reason = "Agent execution failed — assigned 0% weight and 0.0 score delta."
                elif b["provenance"] == "Unavailable":
                    reason = "Telemetry unavailable — assigned 0% weight and excluded from score."
                else:
                    reason = "Zero active weight under selected scoring profile."
                no_effect.append({
                    "agent_id": b["evidence_agent_id"],
                    "display_name": b["agent_name"],
                    "evidence_id": b["evidence_id"],
                    "rule_id": b["rule_id"],
                    "status": b["collection_status"],
                    "provenance": b["provenance"],
                    "reason": reason,
                })

        for ctx_key, default_name, ctx_desc in [
            ("episodic_memory", "Episodic Memory & Threat Graph Agent", "Supplied historical campaign graph context (weight 0% in numeric score)."),
            ("debate_verification", "Adversarial Debate & Verification Layer", "Supplied Prosecutor/Defender/Arbiter narrative context (weight 0% in numeric score)."),
        ]:
            ev = evidence_map.get(ctx_key)
            prov = self._ev_field(ev, "provenance", "Unavailable") if ev else "Unavailable"
            status = self._ev_field(ev, "status", "partial") if ev else "partial"
            ev_id = self._ev_field(ev, "evidence_id", f"ev:{ctx_key}")
            if ev and prov != "Unavailable" and status not in ("timed_out", "failed"):
                context_only.append({
                    "agent_id": ctx_key,
                    "display_name": self._ev_field(ev, "agent_name", default_name),
                    "evidence_id": ev_id,
                    "provenance": prov,
                    "reason": ctx_desc,
                })
            else:
                no_effect.append({
                    "agent_id": ctx_key,
                    "display_name": self._ev_field(ev, "agent_name", default_name) if ev else default_name,
                    "evidence_id": ev_id,
                    "rule_id": "CONTEXT_ONLY",
                    "status": status,
                    "provenance": prov,
                    "reason": "Did not execute or telemetry unavailable — supplied neither score weight nor active findings.",
                })

        risk_ev = evidence_map.get("risk_analysis")
        context_only.append({
            "agent_id": "risk_analysis",
            "display_name": "Decision Agent & Risk Synthesis Arbiter",
            "evidence_id": self._ev_field(risk_ev, "evidence_id", "ev:risk_analysis"),
            "provenance": "Inferred",
            "reason": "Synthesizes score weights, contradictions, and Insufficient Evidence gating (arbiter; not an input weight).",
        })

        return {
            "affected_score": affected_score,
            "context_only": context_only,
            "no_effect": no_effect,
        }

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

        def get_provenance(ev, default="Unavailable"):
            if not ev:
                return default
            if isinstance(ev, dict):
                return ev.get("provenance", default)
            return getattr(ev, "provenance", default) or default

        def get_field_prov(ev, field, default="Unavailable"):
            if not ev:
                return default
            fp = ev.get("field_provenance", {}) if isinstance(ev, dict) else (getattr(ev, "field_provenance", {}) or {})
            return fp.get(field, default)

        def get_ev_meta(ev, fallback_agent_id):
            if not ev:
                return {
                    "evidence_id": f"ev:{fallback_agent_id}",
                    "evidence_agent_id": fallback_agent_id,
                    "source": f"unavailable:{fallback_agent_id}",
                    "source_ref": None,
                    "collected_at": "",
                    "collection_status": "partial",
                    "concise_summary": "",
                    "structured_summary": {
                        "checked": f"{fallback_agent_id} inspection",
                        "tool_or_source": f"unavailable:{fallback_agent_id}",
                        "found": "No telemetry returned.",
                        "linked_evidence_ids": [f"ev:{fallback_agent_id}"],
                        "risk_implication": "Excluded from active weighted scoring (telemetry unavailable).",
                        "could_not_verify": [f"{fallback_agent_id} telemetry unavailable"],
                    },
                }
            if isinstance(ev, dict):
                raw_struct = ev.get("structured_summary")
                struct = raw_struct if isinstance(raw_struct, dict) else None
                return {
                    "evidence_id": ev.get("evidence_id") or f"ev:{ev.get('agent_id', fallback_agent_id)}",
                    "evidence_agent_id": ev.get("agent_id") or fallback_agent_id,
                    "source": ev.get("source") or f"agent:{fallback_agent_id}",
                    "source_ref": ev.get("source_ref"),
                    "collected_at": ev.get("collected_at") or "",
                    "collection_status": ev.get("status") or "completed",
                    "concise_summary": ev.get("summary") or "",
                    "structured_summary": struct,
                }
            raw_struct = getattr(ev, "structured_summary", None)
            struct = raw_struct.model_dump() if hasattr(raw_struct, "model_dump") else (raw_struct if isinstance(raw_struct, dict) else None)
            return {
                "evidence_id": getattr(ev, "evidence_id", None) or f"ev:{getattr(ev, 'agent_id', fallback_agent_id)}",
                "evidence_agent_id": getattr(ev, "agent_id", None) or fallback_agent_id,
                "source": getattr(ev, "source", None) or f"agent:{fallback_agent_id}",
                "source_ref": getattr(ev, "source_ref", None),
                "collected_at": getattr(ev, "collected_at", None) or "",
                "collection_status": getattr(ev, "status", None) or "completed",
                "concise_summary": getattr(ev, "summary", None) or "",
                "structured_summary": struct,
            }

        dns_raw = get_raw(dns_ev)
        dom_raw = get_raw(dom_ev)
        url_raw = get_raw(url_ev)
        vis_raw = get_raw(vis_ev)

        clean_domain = domain.lower().split(":")[0].strip()
        is_known_benign = any(clean_domain.endswith(d) for d in [
            "google.com", "google.co.in", "onlinesbi.sbi", "sbi.co.in", "hdfcbank.com",
            "icicibank.com", "github.com", "microsoft.com", "gov.in", "nic.in", "wikipedia.org"
        ])

        dns_resolvable = bool(dns_ev) and bool(dns_raw.get("dns_resolvable", False))
        tls_valid = bool(dns_raw.get("tls_valid", False))
        is_squatting = bool(dom_raw.get("is_squatting", False))
        has_login_form = bool(vis_raw.get("has_credential_form", False))

        http_probe = dns_raw.get("http_probe") or {}
        browser_redirects = (vis_raw.get("redirect_chain") or [])
        redirect_hops = int(http_probe.get("redirect_hops") or max(0, len(browser_redirects) - 1))
        has_observed_redirects = bool(http_probe) or bool(browser_redirects)

        # 1. Determine Individual Agent Raw Threat Scores (0 - 100)
        if is_known_benign:
            score_domain = 6
            score_network = 5
            score_ssl = 4 if dns_resolvable else 0
            score_phish = 5
            score_malware = 3
            score_reputation = 2
            score_redirect = 4 if dns_resolvable else 0
            score_visual = 4
        else:
            score_domain = int(round(get_risk(dom_ev, 0.0) * 100))
            score_network = int(round(get_risk(dns_ev, 0.0) * 100))
            score_ssl = (10 if tls_valid else 82) if dns_resolvable else 0
            score_phish = int(round(get_risk(url_ev, 0.0) * 100))
            score_malware = int(round(get_risk(threat_ev, 0.0) * 100))
            score_reputation = int(round(get_risk(rep_ev, 0.0) * 100))
            if dns_resolvable:
                if has_observed_redirects:
                    score_redirect = min(85, 10 + (redirect_hops * 18) + (25 if "redirect" in target_url.lower() else 0))
                else:
                    score_redirect = 80 if ("redirect" in target_url.lower()) else 15
            else:
                score_redirect = 0
            score_visual = int(round(get_risk(vis_ev, 0.0) * 100))

        # 2. Dynamic Weight Allocation based on Real-Time Findings
        if not dns_resolvable:
            profile_name = "UNREACHABLE_HOST_PROFILE"
            weights = {
                "Domain Inspector": 28,
                "Network Scanner": 24,
                "Visual Webpage": 18,
                "SSL Verifier": 0,
                "Phishing Detector": 18,
                "Malware Analyzer": 6,
                "Reputation Checker": 6,
                "Redirect Tracer": 0
            }
            rationale = (
                f"Decision Agent applied UNREACHABLE-HOST PROFILE: Host '{domain}' failed DNS resolution or network probe; "
                f"TLS and redirect sensors marked unavailable."
            )
        elif has_login_form or is_squatting:
            profile_name = "CREDENTIAL_HARVESTING_PROFILE"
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
                f"Decision Agent applied CREDENTIAL-HARVESTING PROFILE across available brand, DOM, and lexical sensors."
            )
        else:
            profile_name = "BALANCED_PROFILE"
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
            rationale = "Decision Agent applied BALANCED PROFILE across available specialist sensors."

        # 3. Compute Weighted Contributions ONLY across active, non-Unavailable sensors
        rep_prov = get_provenance(rep_ev)
        vis_prov = get_provenance(vis_ev)
        ssl_prov = "Observed" if (dns_ev and dns_resolvable and get_provenance(dns_ev) != "Unavailable") else "Unavailable"
        redirect_prov = (
            "Observed" if (has_observed_redirects and dns_resolvable)
            else "Inferred" if (dns_ev and dns_resolvable and get_provenance(dns_ev) != "Unavailable")
            else "Unavailable"
        )

        agent_configs = [
            {
                "id": 1, "rule_id": "SCORE_DOMAIN_INTEL_V1", "name": "Domain Inspector", "category": "DNS & WHOIS",
                "score": score_domain, "provenance": get_provenance(dom_ev),
                "observed_value": f"allowlist_baseline=True (raw={score_domain}/100)" if is_known_benign else f"squatting={is_squatting}, whois_prov={get_field_prov(dom_ev, 'whois')}, raw={score_domain}/100",
                "evidence": get_findings(dom_ev)[0] if get_findings(dom_ev) else "WHOIS/Brand check unavailable",
                **get_ev_meta(dom_ev, "domain_intel"),
            },
            {
                "id": 2, "rule_id": "SCORE_NETWORK_DNS_V1", "name": "Network Scanner", "category": "Ports & Connectivity",
                "score": score_network, "provenance": get_provenance(dns_ev),
                "observed_value": f"dns_resolvable={dns_resolvable}, open_ports={dns_raw.get('open_ports', [])}, raw={score_network}/100",
                "evidence": get_findings(dns_ev)[0] if get_findings(dns_ev) else "DNS/Port probe unavailable",
                **get_ev_meta(dns_ev, "dns_infra"),
            },
            {
                "id": 3, "rule_id": "SCORE_TLS_HANDSHAKE_V1", "name": "SSL Verifier", "category": "TLS/SSL Security",
                "score": score_ssl, "provenance": ssl_prov,
                "observed_value": f"tls_valid={bool(dns_raw.get('tls_valid', False))}, dns_resolvable={dns_resolvable}, raw={score_ssl}/100",
                "evidence": ("TLS handshake valid" if dns_raw.get("tls_valid", False) else "No valid TLS handshake") if ssl_prov != "Unavailable" else "TLS probe unavailable (host unresolved)",
                **get_ev_meta(dns_ev, "dns_infra"),
            },
            {
                "id": 4, "rule_id": "SCORE_URL_LEXICAL_V1", "name": "Phishing Detector", "category": "Lures & Brand Spoof",
                "score": score_phish, "provenance": get_provenance(url_ev),
                "observed_value": f"tld=.{url_raw.get('tld', '?')}, keywords={url_raw.get('matched_keywords', [])}, raw={score_phish}/100",
                "evidence": get_findings(url_ev)[0] if get_findings(url_ev) else "Lexical analysis unavailable",
                **get_ev_meta(url_ev, "url_analysis"),
            },
            {
                "id": 5, "rule_id": "SCORE_THREAT_INTEL_V1", "name": "Malware Analyzer", "category": "Payloads & Injections",
                "score": score_malware, "provenance": get_provenance(threat_ev),
                "observed_value": f"allowlist_baseline={is_known_benign}, raw={score_malware}/100",
                "evidence": get_findings(threat_ev)[0] if get_findings(threat_ev) else "Threat pattern analysis unavailable",
                **get_ev_meta(threat_ev, "threat_intel"),
            },
            {
                "id": 6, "rule_id": "SCORE_REPUTATION_V1", "name": "Reputation Checker", "category": "Blocklists & Feeds",
                "score": score_reputation, "provenance": rep_prov,
                "observed_value": f"provider_prov={rep_prov}, raw={score_reputation}/100",
                "evidence": get_findings(rep_ev)[0] if get_findings(rep_ev) else "Reputation feeds unavailable",
                **get_ev_meta(rep_ev, "reputation"),
            },
            {
                "id": 7, "rule_id": "SCORE_REDIRECT_HEURISTIC_V1", "name": "Redirect Tracer", "category": "HTTP Hops & Cloaking",
                "score": score_redirect, "provenance": redirect_prov,
                "observed_value": (
                    f"hops={redirect_hops}, http_status={http_probe.get('http_status')}, raw={score_redirect}/100"
                    if has_observed_redirects
                    else f"redirect_token={'redirect' in target_url.lower()}, dns_resolvable={dns_resolvable}, raw={score_redirect}/100"
                ),
                "evidence": (
                    f"HTTP redirect trace: {redirect_hops} hop(s), final status {http_probe.get('http_status', 'observed')}"
                    if has_observed_redirects
                    else ("Redirect heuristic evaluated" if redirect_prov != "Unavailable" else "Redirect check unavailable (host unresolved)")
                ),
                **get_ev_meta(dns_ev, "dns_infra"),
            },
            {
                "id": 8, "rule_id": "SCORE_VISUAL_DOM_V1", "name": "Visual Webpage", "category": "Headless DOM Capture",
                "score": score_visual, "provenance": vis_prov,
                "observed_value": f"has_screenshot={bool(vis_raw.get('has_screenshot'))}, cred_form={vis_raw.get('has_credential_form')}, raw={score_visual}/100",
                "evidence": get_findings(vis_ev)[0] if get_findings(vis_ev) else "Visual inspection unavailable",
                **get_ev_meta(vis_ev, "visual_analysis"),
            },
        ]

        active_weights = {
            a["name"]: (
                0
                if (a["provenance"] == "Unavailable" or a["collection_status"] in ("timed_out", "failed"))
                else weights.get(a["name"], 10)
            )
            for a in agent_configs
        }
        total_weight = sum(active_weights.values())
        breakdown = []
        contributions: List[Dict[str, Any]] = []
        base_score = 0.0

        for a in agent_configs:
            raw_w = active_weights[a["name"]]
            is_active = raw_w > 0
            eff_pct = round((raw_w * 100.0) / total_weight, 1) if total_weight > 0 and is_active else 0.0
            delta_points = round((a["score"] * eff_pct) / 100.0, 4) if (total_weight > 0 and is_active) else 0.0
            signed_delta = f"+{delta_points:.4f}".rstrip("0").rstrip(".") if delta_points >= 0 else f"{delta_points:.4f}"
            if signed_delta == "+":
                signed_delta = "+0"
            elif "." not in signed_delta:
                signed_delta = f"{signed_delta}.0"

            status_label = (
                "TIMED_OUT"
                if a["collection_status"] == "timed_out"
                else "FAILED"
                if a["collection_status"] == "failed"
                else "UNAVAILABLE"
                if a["provenance"] == "Unavailable"
                else ("CRITICAL" if a["score"] >= 70 else ("ELEVATED" if a["score"] >= 40 else "NOMINAL"))
            )
            supporting_ids = [a["evidence_id"]] if a.get("evidence_id") else []

            contributions.append({
                "rule_id": a["rule_id"],
                "agent_id": a["id"],
                "agent_name": a["name"],
                "supporting_evidence_ids": supporting_ids,
                "observed_or_derived_value": f"{a['observed_value']} (weight={eff_pct}%)",
                "provenance": a["provenance"],
                "raw_score": a["score"],
                "weight_pct": eff_pct,
                "delta_points": delta_points,
                "signed_delta": f"+{delta_points}" if delta_points >= 0 else f"{delta_points}",
                "active": is_active,
            })
            breakdown.append({
                "agent_id": a["id"],
                "rule_id": a["rule_id"],
                "agent_name": a["name"],
                "category": a["category"],
                "raw_score": a["score"],
                "weight_pct": eff_pct,
                "weighted_points": round(delta_points, 2),
                "delta_points": delta_points,
                "signed_delta": f"+{delta_points}" if delta_points >= 0 else f"{delta_points}",
                "observed_or_derived_value": f"{a['observed_value']} (weight={eff_pct}%)",
                "supporting_evidence_ids": supporting_ids,
                "provenance": a["provenance"],
                "evidence_summary": a["evidence"],
                "status": status_label,
                "evidence_id": a["evidence_id"],
                "evidence_agent_id": a["evidence_agent_id"],
                "source": a["source"],
                "source_ref": a["source_ref"],
                "collected_at": a["collected_at"],
                "collection_status": a["collection_status"],
                "concise_summary": a.get("concise_summary") or a["evidence"],
                "structured_summary": a.get("structured_summary"),
            })

        # Compute final score directly from base_score + recorded contributions
        raw_sum_before_cap = round(base_score + sum(c["delta_points"] for c in contributions), 4)
        capped_score = round(min(100.0, max(0.0, raw_sum_before_cap)), 4)
        cap_applied = capped_score != raw_sum_before_cap
        aggregated_score = int(round(capped_score))
        rounding_delta = round(aggregated_score - capped_score, 4)

        # 4. Assess Evidence Quality & Coverage (replace unsupported static confidence)
        signal_checks = {
            "url_lexical": bool(url_ev) and get_provenance(url_ev) == "Observed",
            "dns_resolution": dns_resolvable and get_provenance(dns_ev) == "Observed",
            "whois_registration": get_field_prov(dom_ev, "whois") == "Observed",
            "visual_capture": bool(vis_ev) and vis_prov in ("Observed", "Inferred") and bool(
                vis_raw.get("has_screenshot") or vis_raw.get("has_credential_form") is not None
            ),
            "external_reputation": bool(rep_ev) and rep_prov == "Observed"
        }
        available_signals = [k for k, ok in signal_checks.items() if ok]
        missing_signals = [k for k, ok in signal_checks.items() if not ok]
        coverage_ratio = round(len(available_signals) / len(signal_checks), 2)

        rep_usable = bool(rep_ev) and rep_prov in ("Observed", "Simulated")
        vis_usable = bool(vis_ev) and vis_prov in ("Observed", "Inferred", "Simulated") and bool(
            vis_raw.get("has_screenshot") or vis_raw.get("has_credential_form") is not None
        )
        dns_usable = bool(dns_ev) and dns_resolvable and get_provenance(dns_ev) in ("Observed", "Simulated")

        contradictions = self._detect_contradictions(
            evidence_map=evidence_map,
            is_known_benign=is_known_benign,
            dns_resolvable=dns_resolvable,
            tls_valid=tls_valid,
            is_squatting=is_squatting,
            score_phish=score_phish,
            score_domain=score_domain,
            score_malware=score_malware,
            score_reputation=score_reputation,
            score_visual=score_visual,
            rep_prov=rep_prov,
            vis_prov=vis_prov,
        )
        has_clean_vs_flagged = any(c.get("clean_vs_flagged") for c in contradictions)
        rep_malicious_hit = bool(rep_ev) and rep_prov == "Observed" and int(((self._ev_field(rep_ev, "raw_metrics", {}) or {}).get("virustotal") or {}).get("malicious", 0) or 0) > 0
        vis_cred_hit = bool(vis_ev) and vis_prov == "Observed" and bool(vis_raw.get("has_credential_form"))

        insufficient_reason = None
        if total_weight == 0 or len(available_signals) == 0:
            insufficient_reason = "No active observed evidence sensors returned usable telemetry."
        elif is_known_benign:
            if not (dns_usable or rep_usable or vis_usable):
                insufficient_reason = "No live network, reputation, or visual verification succeeded."
        else:
            if has_clean_vs_flagged and not rep_malicious_hit and (not vis_cred_hit or aggregated_score < 40) and aggregated_score < 70:
                insufficient_reason = "Contradictory signals across observed clean channels and active credential/threat indicators prevent a definitive verdict."
            elif not dns_usable and score_phish < 65 and not is_squatting and not rep_usable:
                insufficient_reason = (
                    f"URL / domain '{domain}' is not present (NXDOMAIN — this host does not exist in DNS and no website is reachable there)."
                    if (dns_ev and not dns_resolvable)
                    else "Target failed DNS resolution and lacks strong lexical phishing, squatting, or reputation evidence."
                )
            elif not rep_usable and not vis_usable and aggregated_score < 70:
                insufficient_reason = "Required corroborating signals (external reputation and page/visual inspection) are unavailable."
            elif len(available_signals) < 2 and aggregated_score < 70:
                insufficient_reason = "Fewer than 2 independent observed evidence sensors returned data."

        insufficient_evidence = insufficient_reason is not None
        sufficiency_label = "INSUFFICIENT" if insufficient_evidence else ("SUFFICIENT" if len(available_signals) >= 4 else "PARTIAL")

        http_probe = dns_raw.get("http_probe") or {}
        placeholder_detected = bool(
            vis_raw.get("placeholder_detected") or http_probe.get("placeholder_detected")
        )
        placeholder_markers = list(
            dict.fromkeys(
                list(vis_raw.get("placeholder_markers") or [])
                + list(http_probe.get("placeholder_markers") or [])
            )
        )
        if dns_ev and not dns_resolvable:
            site_presence = "DOMAIN_NOT_PRESENT"
        elif dns_resolvable and (
            placeholder_detected
            or vis_raw.get("site_presence") == "PLACEHOLDER_COMING_SOON"
            or http_probe.get("site_presence") == "PLACEHOLDER_COMING_SOON"
        ):
            site_presence = "PLACEHOLDER_COMING_SOON"
            placeholder_detected = True
        elif dns_resolvable and (
            vis_usable or http_probe.get("http_status") is not None or bool(dns_raw.get("open_ports"))
        ):
            site_presence = "ACTIVE_SITE"
        else:
            site_presence = "UNVERIFIED"

        evidence_quality = {
            "available_signals": available_signals,
            "missing_signals": missing_signals,
            "available_count": len(available_signals),
            "total_signals": len(signal_checks),
            "coverage_ratio": coverage_ratio,
            "sufficiency": sufficiency_label,
            "insufficient_evidence": insufficient_evidence,
            "reason": insufficient_reason,
            "site_presence": site_presence,
            "placeholder_detected": placeholder_detected,
            "placeholder_markers": placeholder_markers,
            "contradictions": contradictions,
            "confidence_basis": f"Observed sensor coverage ({len(available_signals)}/{len(signal_checks)} channels); not statistical calibration"
        }

        agent_attribution = self._build_agent_attribution(evidence_map, breakdown)

        if insufficient_evidence:
            rationale = f"Insufficient Evidence: {insufficient_reason}"

        verdict_thresholds = {
            "MALICIOUS": {"min_score": 70, "max_score": 100, "requires_sufficient_evidence": True},
            "SUSPICIOUS": {"min_score": 40, "max_score": 69, "requires_sufficient_evidence": True},
            "BENIGN": {"min_score": 0, "max_score": 39, "requires_sufficient_evidence": True},
            "INSUFFICIENT_EVIDENCE": {"rule": "Triggered when evidence_quality.insufficient_evidence is True"},
        }
        if insufficient_evidence:
            computed_verdict = "INSUFFICIENT_EVIDENCE"
            computed_tier = "INSUFFICIENT"
            threshold_applied = f"INSUFFICIENT_EVIDENCE ({insufficient_reason})"
        elif aggregated_score >= 70:
            computed_verdict = "MALICIOUS"
            computed_tier = "HIGH" if aggregated_score < 85 else "CRITICAL"
            threshold_applied = f"MALICIOUS (final_score {aggregated_score} >= 70; CRITICAL >= 85)"
        elif aggregated_score >= 40:
            computed_verdict = "SUSPICIOUS"
            computed_tier = "MEDIUM"
            threshold_applied = f"SUSPICIOUS (40 <= final_score {aggregated_score} < 70)"
        else:
            computed_verdict = "BENIGN"
            computed_tier = "LOW"
            threshold_applied = f"BENIGN (final_score {aggregated_score} < 40 and sufficient evidence)"

        score_explanation = {
            "profile": profile_name,
            "base_score": base_score,
            "contributions": contributions,
            "raw_sum_before_cap": raw_sum_before_cap,
            "cap_range": "0..100",
            "cap_applied": cap_applied,
            "capped_score": capped_score,
            "rounding_method": "round_half_even_int",
            "rounding_delta": rounding_delta,
            "final_score": aggregated_score,
            "verdict": computed_verdict,
            "risk_tier": computed_tier,
            "verdict_thresholds": verdict_thresholds,
            "threshold_applied": threshold_applied,
        }

        formula_parts = [f"({b['raw_score']} × {b['weight_pct']}%)" for b in breakdown if b["weight_pct"] > 0]
        formula_str = (
            f"Base {base_score} + {' + '.join(formula_parts)} = {raw_sum_before_cap} -> {aggregated_score}/100 ({threshold_applied})"
            if formula_parts
            else f"Base {base_score} -> {aggregated_score}/100 ({threshold_applied})"
        )

        return {
            "scorer_version": "SCORE_MATRIX_V1",
            "weights_breakdown": breakdown,
            "total_weighted_score": aggregated_score,
            "formula": formula_str,
            "arbiter_rationale": rationale,
            "dns_resolvable": dns_resolvable,
            "site_presence": site_presence,
            "placeholder_detected": placeholder_detected,
            "placeholder_markers": placeholder_markers,
            "insufficient_evidence": insufficient_evidence,
            "evidence_quality": evidence_quality,
            "contradictions": contradictions,
            "agent_attribution": agent_attribution,
            "score_explanation": score_explanation,
            "computed_verdict": computed_verdict,
            "computed_risk_tier": computed_tier,
        }

    def _derive_verdict(self, decision_mat: Dict[str, Any]) -> tuple[str, str, float]:
        risk_score = decision_mat["total_weighted_score"]
        eq = decision_mat.get("evidence_quality", {})
        coverage_ratio = float(eq.get("coverage_ratio", 0.0))

        if "computed_verdict" in decision_mat and "computed_risk_tier" in decision_mat:
            return decision_mat["computed_verdict"], decision_mat["computed_risk_tier"], coverage_ratio

        if decision_mat.get("insufficient_evidence"):
            return "INSUFFICIENT_EVIDENCE", "INSUFFICIENT", coverage_ratio
        if risk_score >= 70:
            tier = "HIGH" if risk_score < 85 else "CRITICAL"
            return "MALICIOUS", tier, coverage_ratio
        if risk_score >= 40:
            return "SUSPICIOUS", "MEDIUM", coverage_ratio
        return "BENIGN", "LOW", coverage_ratio

    async def analyze(self, target_url: str, domain: str, context: Dict[str, Any]) -> AgentEvidence:
        evidence_map: Dict[str, Any] = context.get("evidence_map", {})
        decision_mat = self.compute_decision_matrix(evidence_map, target_url, domain)
        risk_score_100 = decision_mat["total_weighted_score"]
        verdict, risk_tier, coverage_ratio = self._derive_verdict(decision_mat)

        findings = [
            f"Decision Agent Aggregated Risk Score: {risk_score_100}/100 [{risk_tier}].",
            f"Arbiter Consensus: {verdict} (Sensor Coverage: {int(coverage_ratio * 100)}%). {decision_mat['arbiter_rationale']}"
        ]

        return AgentEvidence(
            agent_id=self.agent_id,
            agent_name=self.agent_name,
            verdict=verdict,
            risk_score=round(risk_score_100 / 100.0, 3),
            confidence=None,
            provenance="Inferred",
            field_provenance={"decision_matrix": "Inferred", "evidence_quality": "Observed"},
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
        screenshot_data_uri: Optional[str] = None,
        demo_mode: bool = False
    ) -> InvestigationReport:
        decision_mat = self.compute_decision_matrix(evidence_map, target_url, domain)
        risk_score = decision_mat["total_weighted_score"]
        verdict, risk_tier, confidence = self._derive_verdict(decision_mat)
        evidence_quality = decision_mat.get("evidence_quality", {})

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
        deb_prov = deb_ev.get("provenance", "Unavailable") if isinstance(deb_ev, dict) else getattr(deb_ev, "provenance", "Unavailable")
        debate_turns = [
            DebateTurn(**t) for t in raw_deb.get("debate_turns", [])
        ]
        if raw_deb.get("arbiter_verdict_label"):
            debate_consensus = raw_deb["arbiter_verdict_label"]
        elif deb_prov == "Unavailable" and not debate_turns:
            debate_consensus = "UNAVAILABLE (Live LLM debate did not run)"
        else:
            debate_consensus = (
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
                "provenance": b.get("provenance", "Unavailable"),
                "summary": b["evidence_summary"],
                "evidence_id": b.get("evidence_id"),
                "evidence_agent_id": b.get("evidence_agent_id"),
                "source": b.get("source"),
                "source_ref": b.get("source_ref"),
                "collected_at": b.get("collected_at"),
                "collection_status": b.get("collection_status"),
                "concise_summary": b.get("concise_summary"),
                "structured_summary": b.get("structured_summary"),
            }

        provenance_summary = {
            k: (v.get("provenance", "Unavailable") if isinstance(v, dict) else getattr(v, "provenance", "Unavailable"))
            for k, v in evidence_map.items()
        }

        # Summary & Recommendations
        site_presence = evidence_quality.get("site_presence", "UNVERIFIED")
        placeholder_markers = evidence_quality.get("placeholder_markers") or []
        marker_note = f" (matched: {', '.join(placeholder_markers)})" if placeholder_markers else ""

        if verdict == "INSUFFICIENT_EVIDENCE":
            missing_list = ", ".join(evidence_quality.get("missing_signals", [])) or "core dynamic sensors"
            if site_presence == "DOMAIN_NOT_PRESENT":
                summary = (
                    f"URL not present (NXDOMAIN): '{domain}' does not exist in DNS and no live website is reachable at this address. "
                    f"Provisional score: {risk_score}/100 (sensor coverage: {evidence_quality.get('available_count', 0)}/{evidence_quality.get('total_signals', 5)}). "
                    f"Missing signals: {missing_list}."
                ).strip()
                recommendations = [
                    f"Verify the submitted URL spelling — host '{domain}' does not exist in public DNS (NXDOMAIN) and has no active site.",
                    "Do not trust or treat unreachable domains as verified safe without confirmed DNS/origin ownership.",
                    "Enable external threat reputation feeds if auditing historical abuse of deleted domains."
                ]
            else:
                summary = (
                    f"Investigation of '{domain}' returned INSUFFICIENT EVIDENCE (provisional score: {risk_score}/100; "
                    f"sensor coverage: {evidence_quality.get('available_count', 0)}/{evidence_quality.get('total_signals', 5)}). "
                    f"Missing signals: {missing_list}. {evidence_quality.get('reason', '')}"
                ).strip()
                recommendations = [
                    f"Do not treat {domain} as verified benign or apply permanent blocks solely from incomplete telemetry.",
                    "Verify target DNS/network reachability and enable live VirusTotal, WHOIS, and sandboxed browser capture.",
                    "Review submitted URL context manually before trusting."
                ]
        elif not decision_mat.get("dns_resolvable", True):
            summary = (
                f"URL not present (NXDOMAIN) and flagged as {verdict} ({risk_score}/100): '{domain}' does not exist in DNS, "
                f"yet lexical/brand phishing indicators were detected."
            )
            recommendations = [
                f"Block destination {domain} on secure web gateways (SWG) to prevent user redirection.",
                "Verify if internal DNS or endpoint proxy cached bogus resolution.",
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
        elif site_presence == "PLACEHOLDER_COMING_SOON":
            summary = (
                f"Placeholder / 'Coming Soon' site detected for {domain} ({risk_score}/100, BENIGN). "
                f"The domain resolves in DNS, but serves an inactive under-construction notice{marker_note} — no live website content or active application endpoints are present."
            )
            recommendations = [
                f"No active web application is live at {domain}; monitor domain before relying on it for production workflows.",
                "Maintain standard passive telemetry monitoring in case parked content changes later.",
                "No blocking action required while page remains an inactive placeholder."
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
            demo_mode=demo_mode,
            overall_verdict=verdict,
            risk_score=risk_score,
            risk_tier=risk_tier,
            confidence=confidence,
            summary=summary,
            targeted_brand=targeted_brand,
            mitre_tactics=mitre_tactics,
            mitre_techniques=mitre_techniques,
            provenance_summary=provenance_summary,
            evidence_quality=evidence_quality,
            agent_evidence=evidence_map,
            debate_turns=debate_turns,
            debate_consensus=debate_consensus,
            threat_graph=threat_graph,
            recommendations=recommendations,
            stix_bundle=stix_bundle,
            screenshot_data_uri=screenshot_data_uri,
            decision_matrix=decision_mat,
            score_explanation=ScoreExplanation(**decision_mat["score_explanation"]) if decision_mat.get("score_explanation") else None,
            agent_attribution=decision_mat.get("agent_attribution"),
            contradictions=decision_mat.get("contradictions", []),
            agent_findings=agent_findings
        )
