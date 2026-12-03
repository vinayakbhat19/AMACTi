from typing import Dict, Any, List
from backend.app.agents.base import BaseAgent
from backend.app.models.schemas import AgentEvidence, DebateTurn
from backend.app.config import settings

class DebateVerificationAgent(BaseAgent):
    def __init__(self):
        super().__init__(
            agent_id="debate_verification",
            agent_name="Adversarial Debate & Verification Layer (★ Novel)",
            default_source="fixture:synthetic_debate_tribunal"
        )

    async def _run_llm_debate(self, target_url: str, domain: str, evidence_map: Dict[str, Any]) -> List[DebateTurn]:
        prompt = (
            f"Perform an adversarial cyber threat debate on target: {target_url} (Domain: {domain}).\n"
            f"Evidence Summary: {evidence_map}\n"
            "Output 3 turns: 1) Prosecutor (Malicious Advocate), 2) Defender (Benign Advocate), 3) Chief Arbiter (Consensus)."
        )

        # 1. Primary: Google Gemini Model
        if settings.GEMINI_API_KEY:
            try:
                from langchain_google_genai import ChatGoogleGenerativeAI
                from langchain_core.messages import HumanMessage, SystemMessage
                llm = ChatGoogleGenerativeAI(model=settings.GEMINI_MODEL, temperature=0.3, google_api_key=settings.GEMINI_API_KEY)
                response = await llm.ainvoke([
                    SystemMessage(content="You are an expert Cyber Threat Intelligence debate tribunal."),
                    HumanMessage(content=prompt)
                ])
                if getattr(response, "content", None):
                    return [
                        DebateTurn(
                            speaker="Chief Arbiter",
                            role=f"LLM Consensus ({settings.GEMINI_MODEL})",
                            argument=str(response.content)[:1200],
                            cited_evidence=[k for k in evidence_map.keys()],
                            confidence=None,
                            provenance="Inferred",
                        )
                    ]
            except Exception as e:
                self.logger.warning(f"Gemini debate execution fallback: {e}")

        # 2. Secondary fallback: Local LLM (Ollama)
        try:
            import httpx
            url = f"{settings.LOCAL_LLM_URL.rstrip('/')}/chat/completions"
            payload = {
                "model": settings.LOCAL_LLM_MODEL,
                "messages": [
                    {"role": "system", "content": "You are an expert Cyber Threat Intelligence debate tribunal."},
                    {"role": "user", "content": prompt}
                ],
                "temperature": 0.2
            }
            async with httpx.AsyncClient(timeout=8.0) as client:
                res = await client.post(url, json=payload)
                if res.status_code == 200:
                    data = res.json()
                    content = ((data.get("choices") or [{}])[0].get("message") or {}).get("content")
                    if content:
                        return [
                            DebateTurn(
                                speaker="Chief Arbiter",
                                role=f"Local LLM Consensus ({settings.LOCAL_LLM_MODEL})",
                                argument=str(content)[:1200],
                                cited_evidence=[k for k in evidence_map.keys()],
                                confidence=None,
                                provenance="Inferred",
                            )
                        ]
        except Exception as e:
            self.logger.debug(f"Local LLM debate execution notice: {e}")

        return []

    def _generate_structured_debate(self, target_url: str, domain: str, evidence_map: Dict[str, Any]) -> List[DebateTurn]:
        turns = []

        url_ev = evidence_map.get("url_analysis", {})
        dom_ev = evidence_map.get("domain_intel", {})
        dns_ev = evidence_map.get("dns_infra", {})
        vis_ev = evidence_map.get("visual_analysis", {})

        def get_m(ev):
            return ev.get("raw_metrics", {}) if isinstance(ev, dict) else (getattr(ev, "raw_metrics", {}) or {})

        url_metrics = get_m(url_ev)
        dom_metrics = get_m(dom_ev)
        dns_metrics = get_m(dns_ev)
        vis_metrics = get_m(vis_ev)

        dns_resolvable = dns_metrics.get("dns_resolvable", True)
        dns_status = dns_metrics.get("dns_status", "")
        is_nxdomain = not dns_resolvable or "NXDOMAIN" in str(dns_status) or "DNS_PROBE" in str(dns_status)

        is_high_risk = any((ev.get("risk_score", 0) if isinstance(ev, dict) else getattr(ev, "risk_score", 0)) > 0.6 for ev in evidence_map.values())

        if is_nxdomain:
            p_evidence = [
                "Failed socket DNS resolution (DNS_PROBE_FINISHED_NXDOMAIN)",
                "Host has no active A/AAAA records or authoritative delegation",
                "Ports 80 and 443 unreachable"
            ]
            prosecutor_arg = (
                f"The target host '{domain}' failed DNS resolution (NXDOMAIN). "
                f"Non-existent or inactive hostnames can indicate disposable phishing links or typo-squatting decoys."
            )
            d_evidence = [
                "No live page payload observed",
                "No active credential form observed in browser"
            ]
            defender_arg = (
                f"Because '{domain}' does not resolve in DNS, no live credential harvesting form or script executed during inspection."
            )
            arbiter_arg = (
                f"Consensus summary (template): Target host '{domain}' could not be resolved in DNS; treated as SUSPICIOUS GHOST DOMAIN."
            )

            turns.append(DebateTurn(speaker="Prosecutor", role="Malicious Threat Advocate", argument=prosecutor_arg, cited_evidence=p_evidence, confidence=None, provenance="Simulated"))
            turns.append(DebateTurn(speaker="Defender", role="Benign Defense Advocate", argument=defender_arg, cited_evidence=d_evidence, confidence=None, provenance="Simulated"))
            turns.append(DebateTurn(speaker="Chief Arbiter", role="Consensus Judge (AMACTI Manager)", argument=arbiter_arg, cited_evidence=p_evidence, confidence=None, provenance="Simulated"))
        elif is_high_risk:
            p_evidence = []
            if dom_metrics.get("domain_age_days") is not None:
                p_evidence.append(f"Domain age ({dom_metrics['domain_age_days']} days)")
            if url_metrics.get("tld"):
                p_evidence.append(f"TLD '.{url_metrics['tld']}'")
            if dns_metrics.get("has_mx_records") is False:
                p_evidence.append("No MX records reported")
            if vis_metrics.get("detected_brand"):
                p_evidence.append(f"Detected Brand Signal: {vis_metrics['detected_brand']}")
            if not p_evidence:
                p_evidence.append("High-risk lexical / brand-squatting heuristic signals")

            prosecutor_arg = (
                f"Observed lexical and brand-heuristic indicators flag {domain} as high risk: "
                f"{'; '.join(p_evidence)}."
            )
            d_evidence = [
                "No direct binary download payload observed",
                "Possible benign staging or affiliate host"
            ]
            defender_arg = (
                f"Without confirmed third-party vendor blocklist hits or full WHOIS attribution, keyword/lexical signals alone could represent a benign staging page."
            )
            arbiter_arg = (
                f"Consensus summary (template): Elevated phishing indicators on {domain} outweigh benign staging hypothesis. Verdict: CONFIRMED MALICIOUS PHISHING INFRASTRUCTURE."
            )

            turns.append(DebateTurn(speaker="Prosecutor", role="Malicious Advocate", argument=prosecutor_arg, cited_evidence=p_evidence, confidence=None, provenance="Simulated"))
            turns.append(DebateTurn(speaker="Defender", role="Benign Advocate", argument=defender_arg, cited_evidence=d_evidence, confidence=None, provenance="Simulated"))
            turns.append(DebateTurn(speaker="Chief Arbiter", role="SOC Tribunal Judge", argument=arbiter_arg, cited_evidence=p_evidence, confidence=None, provenance="Simulated"))
        else:
            prosecutor_arg = (
                f"Web traffic to {domain} exhibits low lexical risk, though continued monitoring against compromise remains warranted."
            )
            defender_arg = (
                f"No high-risk spoofing, credential-harvesting forms, or lexical anomalies were flagged for {domain}."
            )
            arbiter_arg = (
                f"Consensus summary (template): Observed indicators support benign classification for {domain}. Verdict: CONFIRMED BENIGN."
            )

            turns.append(DebateTurn(speaker="Prosecutor", role="Malicious Advocate", argument=prosecutor_arg, cited_evidence=["Proactive monitoring"], confidence=None, provenance="Simulated"))
            turns.append(DebateTurn(speaker="Defender", role="Benign Advocate", argument=defender_arg, cited_evidence=["Low lexical risk score"], confidence=None, provenance="Simulated"))
            turns.append(DebateTurn(speaker="Chief Arbiter", role="SOC Tribunal Judge", argument=arbiter_arg, cited_evidence=["Low heuristic threat signals"], confidence=None, provenance="Simulated"))

        return turns

    async def analyze(self, target_url: str, domain: str, context: Dict[str, Any]) -> AgentEvidence:
        findings: List[str] = []
        evidence_map = context.get("evidence_map", {})
        demo_mode = bool(context.get("demo_mode", False))

        # Reuse the orchestrator's single primary model synthesis call to prevent duplicate LLM calls
        reused_provider = None
        if "primary_llm_synthesis" in context:
            primary_syn = context.get("primary_llm_synthesis") or {}
            if primary_syn and not primary_syn.get("fallback_unavailable") and primary_syn.get("provenance") == "Inferred":
                reused_provider = primary_syn.get("actual_provider") or "gemini"
                debate_turns = [
                    DebateTurn(
                        speaker="Chief Arbiter",
                        role=f"Primary Gateway Synthesis ({primary_syn.get('model_used', 'gateway')})",
                        argument=str(primary_syn.get("summary") or "")[:1200],
                        cited_evidence=[k for k in evidence_map.keys()],
                        confidence=None,
                        provenance="Inferred",
                    )
                ]
            else:
                debate_turns = []
        else:
            debate_turns = await self._run_llm_debate(target_url, domain, evidence_map)
        if debate_turns:
            arbiter_turn = debate_turns[-1]
            provenance = "Inferred"
            if reused_provider == "heuristic":
                findings.append("Debate Tribunal: Heuristic gateway advisory synthesized from upstream agent evidence (no external LLM used).")
            else:
                findings.append("Debate Tribunal: Live LLM consensus generated from upstream agent evidence.")
        elif demo_mode:
            debate_turns = self._generate_structured_debate(target_url, domain, evidence_map)
            arbiter_turn = [t for t in debate_turns if t.speaker == "Chief Arbiter"][0]
            provenance = "Simulated"
            findings.append("[SIMULATED DEMO] Template adversarial debate generated for demonstration.")
        else:
            return AgentEvidence(
                agent_id=self.agent_id,
                agent_name=self.agent_name,
                source="unavailable:debate_llm",
                verdict="UNAVAILABLE",
                risk_score=0.0,
                confidence=None,
                provenance="Unavailable",
                field_provenance={"debate_turns": "Unavailable"},
                findings=[
                    "Adversarial LLM debate unavailable (no configured or reachable Gemini/Ollama model; synthetic debate template disabled outside demo_mode)."
                ],
                raw_metrics={
                    "debate_turns": [],
                    "arbiter_verdict": None,
                    "arbiter_verdict_label": "UNAVAILABLE (Live LLM debate did not run)"
                }
            )

        if "MALICIOUS" in arbiter_turn.argument.upper():
            verdict = "MALICIOUS"
            risk_score = 0.92
        elif "SUSPICIOUS" in arbiter_turn.argument.upper() or "GHOST" in arbiter_turn.argument.upper() or "NXDOMAIN" in arbiter_turn.argument.upper():
            verdict = "SUSPICIOUS"
            risk_score = 0.68
        else:
            verdict = "BENIGN"
            risk_score = 0.05

        arbiter_label = f"VERDICT: {verdict}" if verdict != "SUSPICIOUS" else "VERDICT: SUSPICIOUS / HIGH-RISK"

        return AgentEvidence(
            agent_id=self.agent_id,
            agent_name=self.agent_name,
            verdict=verdict,
            risk_score=risk_score,
            confidence=None,
            provenance=provenance,
            field_provenance={"debate_turns": provenance},
            findings=findings,
            raw_metrics={
                "debate_turns": [t.model_dump() for t in debate_turns],
                "arbiter_verdict": arbiter_turn.argument,
                "arbiter_verdict_label": arbiter_label
            }
        )
