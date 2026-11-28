import asyncio
import logging
import uuid
from urllib.parse import urlparse
from typing import Dict, Any, Callable, Optional
from backend.app.orchestrator.state import InvestigationState
from backend.app.models.schemas import InvestigationRequest, InvestigationReport
from backend.app.agents.url_agent import UrlAnalysisAgent
from backend.app.agents.domain_agent import DomainIntelAgent
from backend.app.agents.reputation_agent import ReputationAgent
from backend.app.agents.dns_agent import DnsInfrastructureAgent
from backend.app.agents.threat_intel_agent import ThreatIntelAgent
from backend.app.agents.visual_agent import VisualAnalysisAgent
from backend.app.agents.episodic_memory import EpisodicMemoryAgent
from backend.app.agents.debate_agent import DebateVerificationAgent
from backend.app.agents.risk_agent import RiskAnalysisAgent
from backend.app.agents.llm_agent import llm_investigator
from backend.app.services.browser_service import browser_service
from backend.app.services.model_gateway import model_gateway

logger = logging.getLogger("amacti.orchestrator")

class InvestigationOrchestrator:
    def __init__(self):
        self.url_agent = UrlAnalysisAgent()
        self.domain_agent = DomainIntelAgent()
        self.reputation_agent = ReputationAgent()
        self.dns_agent = DnsInfrastructureAgent()
        self.threat_intel_agent = ThreatIntelAgent()
        self.visual_agent = VisualAnalysisAgent()
        self.memory_agent = EpisodicMemoryAgent()
        self.debate_agent = DebateVerificationAgent()
        self.risk_agent = RiskAnalysisAgent()

    def _extract_domain(self, url: str) -> str:
        clean = url.strip()
        if not clean.startswith(("http://", "https://")):
            clean = "http://" + clean
        parsed = urlparse(clean)
        return parsed.hostname or clean

    async def run(
        self,
        request: InvestigationRequest,
        status_callback: Optional[Callable[[Dict[str, Any]], Any]] = None
    ) -> InvestigationReport:
        investigation_id = str(uuid.uuid4())
        raw_url = request.url.strip()
        canonical_url = raw_url if raw_url.startswith(("http://", "https://")) else f"https://{raw_url}"
        request.url = canonical_url
        domain = self._extract_domain(canonical_url)

        state: InvestigationState = {
            "investigation_id": investigation_id,
            "target_url": canonical_url,
            "domain": domain,
            "tags": request.tags or [],
            "evidence_map": {},
            "context": {},
            "current_step": "INTAKE",
            "logs": [],
            "report": None
        }

        async def emit(step: str, agent_name: str, message: str, progress: int, payload: Any = None):
            log_msg = f"[{step}] {agent_name}: {message}"
            state["logs"].append(log_msg)
            state["current_step"] = step
            if status_callback:
                try:
                    await status_callback({
                        "investigation_id": investigation_id,
                        "step": step,
                        "agent": agent_name,
                        "message": message,
                        "progress": progress,
                        "payload": payload
                    })
                except Exception as e:
                    logger.warning(f"Error in status callback: {e}")

        # Step 1: Intake & Canonicalization
        await emit("INTAKE", "Orchestrator", f"Ingested target: {request.url} (Resolved Domain: {domain})", 10)

        # Real-time Visual Viewport & DOM Capture via Playwright
        await emit("BROWSER_CAPTURE", "Playwright Service", f"Launching headless browser to capture live screen & DOM for {request.url}...", 18)
        screen_data = await browser_service.capture_page_and_dom(request.url, investigation_id)
        screenshot_data_uri = screen_data.get("data_uri", "")
        state["context"]["screenshot_data_uri"] = screenshot_data_uri
        state["context"]["dom_data"] = screen_data.get("dom_data", {})
        await emit("BROWSER_READY", "Playwright Service", f"Live screen captured successfully. Viewport resolution 1280x800.", 25, {"has_image": bool(screenshot_data_uri)})

        # Step 2: Parallel First-Wave Evidence Gathering (6 Agents in parallel)
        await emit("FAN_OUT", "Orchestrator", "Dispatching parallel MCP reconnaissance & visual inspection agents...", 35)

        results = await asyncio.gather(
            self.url_agent.run(request.url, domain, state["context"]),
            self.domain_agent.run(request.url, domain, state["context"]),
            self.reputation_agent.run(request.url, domain, state["context"]),
            self.dns_agent.run(request.url, domain, state["context"]),
            self.threat_intel_agent.run(request.url, domain, state["context"]),
            self.visual_agent.run(request.url, domain, state["context"]),
            return_exceptions=True
        )

        agent_keys = ["url_analysis", "domain_intel", "reputation", "dns_infra", "threat_intel", "visual_analysis"]
        for key, res in zip(agent_keys, results):
            if isinstance(res, Exception):
                logger.error(f"Agent {key} failed: {res}")
            else:
                state["evidence_map"][key] = res
                await emit("EVIDENCE_COLLECTED", res.agent_name, f"Completed analysis with verdict: {res.verdict} (Risk: {res.risk_score:.2f})", 50, res.model_dump())

        # Update context for downstream agents
        dns_ev = state["evidence_map"].get("dns_infra")
        dom_ev = state["evidence_map"].get("domain_intel")
        vis_ev = state["evidence_map"].get("visual_analysis")

        state["context"]["primary_ip"] = dns_ev.raw_metrics.get("primary_ip") if dns_ev else "127.0.0.1"
        state["context"]["asn"] = dns_ev.raw_metrics.get("asn") if dns_ev else "AS0"
        state["context"]["registrar"] = dom_ev.raw_metrics.get("registrar") if dom_ev else "Unknown"
        state["context"]["impersonated_brand"] = vis_ev.raw_metrics.get("detected_brand") if vis_ev else None
        state["context"]["evidence_map"] = {k: v.model_dump() for k, v in state["evidence_map"].items()}

        # Step 3: Episodic Memory Query (★ Novel)
        await emit("MEMORY_QUERY", "Episodic Memory Agent", "Querying threat knowledge graph for historical campaigns & shared infrastructure...", 65)
        mem_evidence = await self.memory_agent.run(request.url, domain, state["context"])
        state["evidence_map"]["episodic_memory"] = mem_evidence
        state["context"]["evidence_map"]["episodic_memory"] = mem_evidence.model_dump()
        await emit("MEMORY_RESULT", mem_evidence.agent_name, f"Identified {len(mem_evidence.raw_metrics.get('matched_campaigns', []))} linked threat campaigns.", 72, mem_evidence.model_dump())

        # Step 4: Adversarial Debate Verification Tribunal (★ Novel)
        await emit("DEBATE", "Debate & Verification Agent", "Convening Adversarial Tribunal: Prosecutor vs Defender cross-examination...", 80)
        deb_evidence = await self.debate_agent.run(request.url, domain, state["context"])
        state["evidence_map"]["debate_verification"] = deb_evidence
        state["context"]["evidence_map"]["debate_verification"] = deb_evidence.model_dump()
        await emit("DEBATE_RESULT", deb_evidence.agent_name, f"Arbiter consensus reached: {deb_evidence.verdict}", 88, deb_evidence.model_dump())

        # Model Gateway Evaluation (Gemini Primary -> Local LLM Fallback)
        try:
            gateway_eval = await model_gateway.analyze_threat(request.url, domain, state["context"]["evidence_map"])
            state["context"]["model_gateway_eval"] = gateway_eval
        except Exception as e:
            logger.debug(f"Gateway evaluation notice: {e}")

        # Step 5: Risk Correlation & ML Classifier
        await emit("SYNTHESIS", "Risk Analysis Agent", "Running XGBoost feature evaluation and formulating final SOC report...", 94)
        risk_evidence = await self.risk_agent.run(request.url, domain, state["context"])
        state["evidence_map"]["risk_analysis"] = risk_evidence

        # Build final report
        final_report = self.risk_agent.build_final_report(
            investigation_id=investigation_id,
            target_url=request.url,
            domain=domain,
            evidence_map=state["evidence_map"],
            screenshot_data_uri=screenshot_data_uri
        )
        final_report.dom_data = state["context"].get("dom_data", {})
        state["report"] = final_report

        await emit("COMPLETE", "Orchestrator", f"Investigation complete. Overall Verdict: {final_report.overall_verdict} ({final_report.risk_score}/100)", 100, final_report.model_dump())

        return final_report

orchestrator = InvestigationOrchestrator()
