import asyncio
import logging
import time
import uuid
from datetime import datetime, timezone
from urllib.parse import urlparse
from typing import Dict, Any, Callable, Optional, List
from backend.app.config import settings
from backend.app.orchestrator.state import InvestigationState
from backend.app.models.schemas import InvestigationRequest, InvestigationReport, AgentEvidence, GatewaySynthesisSummary
from backend.app.agents.url_agent import UrlAnalysisAgent
from backend.app.agents.domain_agent import DomainIntelAgent
from backend.app.agents.reputation_agent import ReputationAgent
from backend.app.agents.dns_agent import DnsInfrastructureAgent
from backend.app.agents.threat_intel_agent import ThreatIntelAgent
from backend.app.agents.visual_agent import VisualAnalysisAgent
from backend.app.agents.episodic_memory import EpisodicMemoryAgent
from backend.app.agents.debate_agent import DebateVerificationAgent
from backend.app.agents.risk_agent import RiskAnalysisAgent
from backend.app.services.browser_service import browser_service
from backend.app.services.model_gateway import model_gateway
from backend.app.services.stream_events import build_stream_event, StreamEventType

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
        status_callback: Optional[Callable[[Dict[str, Any]], Any]] = None,
        *,
        max_concurrent_workers: Optional[int] = None,
        tool_timeout_seconds: Optional[float] = None,
        investigation_timeout_seconds: Optional[float] = None,
        capture_fixture: Optional[Dict[str, Any]] = None,
        replay_frame: Optional[Dict[str, Any]] = None,
    ) -> InvestigationReport:
        inv_started = time.perf_counter()
        investigation_id = str(uuid.uuid4())
        raw_url = request.url.strip()
        canonical_url = raw_url if raw_url.startswith(("http://", "https://")) else f"https://{raw_url}"
        request.url = canonical_url
        domain = self._extract_domain(canonical_url)

        worker_limit = max(1, int(max_concurrent_workers or settings.MAX_CONCURRENT_WORKERS))
        tool_timeout_s = max(0.05, float(tool_timeout_seconds if tool_timeout_seconds is not None else settings.TOOL_TIMEOUT_SECONDS))
        inv_timeout_s = max(0.1, float(investigation_timeout_seconds if investigation_timeout_seconds is not None else settings.INVESTIGATION_TIMEOUT_SECONDS))
        inv_deadline = inv_started + inv_timeout_s

        worker_semaphore = asyncio.Semaphore(worker_limit)
        concurrency_tracker: Dict[str, int] = {"active": 0, "max_active": 0}
        worker_timings: Dict[str, Dict[str, Any]] = {}

        state: InvestigationState = {
            "investigation_id": investigation_id,
            "target_url": canonical_url,
            "domain": domain,
            "tags": request.tags or [],
            "evidence_map": {},
            "context": {
                "investigation_id": investigation_id,
                "demo_mode": bool(request.demo_mode),
                "fixture_source": request.fixture_source,
                "replay_source": request.replay_source,
                "tool_timeout_seconds": tool_timeout_s,
                "_worker_semaphore": worker_semaphore,
                "_concurrency_tracker": concurrency_tracker,
                "_worker_timings": worker_timings,
                "_inv_started_perf": inv_started,
                "screenshot_data_uri": "",
                "dom_data": {},
            },
            "current_step": "INTAKE",
            "logs": [],
            "report": None
        }

        seq_state = {"seq": 0}

        async def emit_stream(
            event_type: StreamEventType,
            *,
            agent_id: Optional[str] = None,
            agent_name: Optional[str] = None,
            tool: Optional[str] = None,
            status: Optional[str] = None,
            duration_ms: Optional[float] = None,
            evidence_id: Optional[str] = None,
            evidence_ids: Optional[list] = None,
            provenance: Optional[str] = None,
            message: str = "",
            progress: Optional[int] = None,
            payload: Optional[Dict[str, Any]] = None,
        ):
            seq_state["seq"] += 1
            event = build_stream_event(
                event_type=event_type,
                investigation_id=investigation_id,
                seq=seq_state["seq"],
                agent_id=agent_id,
                agent_name=agent_name,
                tool=tool,
                status=status,
                duration_ms=duration_ms,
                evidence_id=evidence_id,
                evidence_ids=evidence_ids,
                provenance=provenance,
                message=message,
                progress=progress,
                payload=payload,
            )
            state["logs"].append(f"[{event_type}] {agent_name or 'Orchestrator'}: {message}")
            state["current_step"] = event_type
            if status_callback:
                try:
                    await status_callback(event)
                except asyncio.CancelledError:
                    raise
                except Exception as e:
                    logger.warning(f"Error in status callback: {e}")

        state["context"]["_stream_emit"] = emit_stream
        investigation_timed_out = False

        def _remaining_budget() -> float:
            return inv_deadline - time.perf_counter()

        def _make_deadline_evidence(agent_obj, reason: str) -> AgentEvidence:
            ev = AgentEvidence(
                evidence_id=f"ev:{investigation_id}:{agent_obj.agent_id}",
                agent_id=agent_obj.agent_id,
                agent_name=agent_obj.agent_name,
                source=f"timeout:{agent_obj.agent_id}",
                source_ref=request.replay_source or request.fixture_source,
                collected_at=datetime.now(timezone.utc).isoformat(),
                status="timed_out",
                verdict="UNAVAILABLE",
                risk_score=0.0,
                confidence=None,
                provenance="Unavailable",
                findings=[reason],
                raw_metrics={"error": reason},
                execution_time_ms=round((time.perf_counter() - inv_started) * 1000, 2),
            )
            ev.structured_summary = agent_obj._build_structured_summary(ev, state["context"])
            ev.summary = agent_obj._format_concise_summary(ev.structured_summary)
            return ev

        # Step 1: Investigation Started
        await emit_stream(
            "investigation_started",
            agent_id="orchestrator",
            agent_name="Orchestrator",
            status="started",
            progress=5,
            message=f"Investigation {investigation_id} started for {request.url} (domain: {domain})",
            payload={"target_url": request.url, "domain": domain, "demo_mode": bool(request.demo_mode)},
        )

        # Dependency Stage 1 (Independent Collectors running concurrently under shared semaphore & deadlines):
        # - url_analysis, domain_intel, reputation, dns_infra, threat_intel (no upstream agent deps)
        # - visual_pipeline: browser_capture -> visual_analysis (visual_analysis depends on browser_capture,
        #   while browser_capture runs concurrently with the other 5 collectors instead of blocking them)
        async def _run_visual_pipeline() -> AgentEvidence:
            browser_t0 = time.perf_counter()
            visual_ev_id = f"ev:{investigation_id}:visual_analysis"
            await emit_stream(
                "tool_started",
                agent_id="visual_analysis",
                agent_name="Visual Analysis Agent",
                tool="playwright_browser_capture",
                status="running",
                evidence_id=visual_ev_id,
                progress=15,
                message=f"Running server browser capture policy check for {request.url}...",
            )
            capture_budget = max(0.05, min(tool_timeout_s, _remaining_budget()))
            try:
                if capture_fixture is not None or replay_frame is not None:
                    capture_coro = browser_service.capture_page_and_dom(
                        request.url,
                        investigation_id,
                        capture_fixture=capture_fixture,
                        replay_frame=replay_frame,
                    )
                else:
                    capture_coro = browser_service.capture_page_and_dom(request.url, investigation_id)
                screen_data = await asyncio.wait_for(capture_coro, timeout=capture_budget)
            except asyncio.CancelledError:
                raise
            except asyncio.TimeoutError:
                screen_data = {
                    "data_uri": "",
                    "dom_data": {
                        "load_status": "TIMEOUT",
                        "capture_mode": "timeout",
                        "captured_at": datetime.now(timezone.utc).isoformat(),
                        "error_code": "BROWSER_CAPTURE_TIMEOUT",
                        "error_message": f"Browser capture exceeded {capture_budget:.2f}s deadline",
                    },
                }
            except Exception as cap_err:
                screen_data = {
                    "data_uri": "",
                    "dom_data": {
                        "load_status": "FAILED",
                        "capture_mode": "failed",
                        "captured_at": datetime.now(timezone.utc).isoformat(),
                        "error_code": "BROWSER_CAPTURE_ERROR",
                        "error_message": str(cap_err)[:160],
                    },
                }

            browser_ms = round((time.perf_counter() - browser_t0) * 1000, 2)
            screenshot_uri = screen_data.get("data_uri", "") or ""
            dom_info = screen_data.get("dom_data", {}) or {}
            state["context"]["screenshot_data_uri"] = screenshot_uri
            state["context"]["dom_data"] = dom_info
            load_status = dom_info.get("load_status")
            capture_mode = dom_info.get("capture_mode") or "disabled"
            captured_at = dom_info.get("captured_at") or datetime.now(timezone.utc).isoformat()
            source_ref = dom_info.get("source_ref")

            if screenshot_uri and load_status in ("SUCCESS", "FIXTURE", "REPLAY"):
                stream_prov = "Simulated" if load_status == "FIXTURE" else "Observed"
                await emit_stream(
                    "tool_completed",
                    agent_id="visual_analysis",
                    agent_name="Visual Analysis Agent",
                    tool="playwright_browser_capture",
                    status="completed",
                    duration_ms=browser_ms,
                    evidence_id=visual_ev_id,
                    provenance=stream_prov,
                    progress=25,
                    message=f"Server browser capture available ({capture_mode}).",
                    payload={
                        "has_image": True,
                        "load_status": load_status,
                        "capture_mode": capture_mode,
                        "captured_at": captured_at,
                        "source_ref": source_ref,
                        "title": dom_info.get("title"),
                        "has_login_fields": dom_info.get("has_login_fields"),
                        "final_url": dom_info.get("final_url"),
                        "http_status": dom_info.get("http_status"),
                        "redirect_chain": dom_info.get("redirect_chain", [])[:8],
                        "external_scripts": dom_info.get("external_scripts", 0),
                        "api_calls_count": dom_info.get("api_calls_count", 0),
                        "third_party_domains": (dom_info.get("third_party_domains") or [])[:15],
                        "network_requests": (dom_info.get("network_requests") or [])[:20],
                        "capture_preview_uri": screenshot_uri,
                    },
                )
            else:
                await emit_stream(
                    "tool_failed",
                    agent_id="visual_analysis",
                    agent_name="Visual Analysis Agent",
                    tool="playwright_browser_capture",
                    status=str(load_status or "unavailable").lower(),
                    duration_ms=browser_ms,
                    evidence_id=visual_ev_id,
                    provenance="Unavailable",
                    progress=25,
                    message=f"Browser capture unavailable ({load_status or 'UNAVAILABLE'}).",
                    payload={
                        "has_image": False,
                        "load_status": load_status,
                        "capture_mode": capture_mode,
                        "captured_at": captured_at,
                        "error_code": dom_info.get("error_code"),
                        "error_message": dom_info.get("error_message"),
                    },
                )

            return await self.visual_agent.run(request.url, domain, state["context"])

        async def _collect_and_store(key: str, agent_obj, factory_coro):
            try:
                ev = await factory_coro
                state["evidence_map"][key] = ev
            except asyncio.CancelledError:
                raise
            except Exception as exc:
                logger.error(f"Worker {key} raised unexpected exception: {exc}")
                state["evidence_map"][key] = AgentEvidence(
                    evidence_id=f"ev:{investigation_id}:{agent_obj.agent_id}",
                    agent_id=agent_obj.agent_id,
                    agent_name=agent_obj.agent_name,
                    source=f"error:{agent_obj.agent_id}",
                    collected_at=datetime.now(timezone.utc).isoformat(),
                    status="failed",
                    verdict="UNAVAILABLE",
                    risk_score=0.0,
                    confidence=None,
                    provenance="Unavailable",
                    findings=[f"Worker failed: {exc}"],
                    raw_metrics={"error": str(exc)},
                )

        stage1_specs = [
            ("url_analysis", self.url_agent, self.url_agent.run(request.url, domain, state["context"])),
            ("domain_intel", self.domain_agent, self.domain_agent.run(request.url, domain, state["context"])),
            ("reputation", self.reputation_agent, self.reputation_agent.run(request.url, domain, state["context"])),
            ("dns_infra", self.dns_agent, self.dns_agent.run(request.url, domain, state["context"])),
            ("threat_intel", self.threat_intel_agent, self.threat_intel_agent.run(request.url, domain, state["context"])),
            ("visual_analysis", self.visual_agent, _run_visual_pipeline()),
        ]
        stage1_tasks = {
            key: asyncio.create_task(_collect_and_store(key, agent_obj, coro))
            for key, agent_obj, coro in stage1_specs
        }
        stage1_agents = {key: agent_obj for key, agent_obj, _ in stage1_specs}

        try:
            stage1_budget = max(0.01, _remaining_budget())
            _, pending = await asyncio.wait(stage1_tasks.values(), timeout=stage1_budget)
            if pending:
                investigation_timed_out = True
                for t in pending:
                    t.cancel()
                await asyncio.gather(*pending, return_exceptions=True)
                for key, agent_obj in stage1_agents.items():
                    if key not in state["evidence_map"]:
                        state["evidence_map"][key] = _make_deadline_evidence(
                            agent_obj,
                            f"Worker cancelled after investigation deadline ({inv_timeout_s:.2f}s).",
                        )
                await emit_stream(
                    "investigation_timed_out",
                    agent_id="orchestrator",
                    agent_name="Orchestrator",
                    status="timed_out",
                    progress=60,
                    message=f"Investigation deadline ({inv_timeout_s:.2f}s) exceeded during wave-1; partial evidence preserved.",
                    payload={"partial_preserved": True, "completed_workers": [k for k in stage1_agents if state["evidence_map"][k].status != "timed_out"]},
                )
        except asyncio.CancelledError:
            for t in stage1_tasks.values():
                if not t.done():
                    t.cancel()
            await asyncio.gather(*stage1_tasks.values(), return_exceptions=True)
            raise

        screenshot_data_uri = state["context"].get("screenshot_data_uri", "")
        dom_data = state["context"].get("dom_data", {})

        # Emit real provisional score computed from preserved Wave-1 evidence
        provisional_matrix = self.risk_agent.compute_decision_matrix(state["evidence_map"], request.url, domain)
        await emit_stream(
            "score_updated",
            agent_id="risk_analysis",
            agent_name="Decision Agent & Risk Synthesis Arbiter",
            status="provisional",
            progress=62,
            message=f"Provisional score updated after wave-1 sensors: {provisional_matrix['total_weighted_score']}/100 (awaiting downstream checks)",
            payload={
                "provisional": True,
                "score": provisional_matrix["total_weighted_score"],
                "verdict": "PROVISIONAL",
                "score_explanation": provisional_matrix.get("score_explanation"),
                "evidence_quality": provisional_matrix.get("evidence_quality"),
                "weights_breakdown": provisional_matrix.get("weights_breakdown"),
            },
        )

        # Update context for Dependency Stage 2 (upstream-evidence consumers)
        dns_ev = state["evidence_map"].get("dns_infra")
        dom_ev = state["evidence_map"].get("domain_intel")
        vis_ev = state["evidence_map"].get("visual_analysis")

        state["context"]["primary_ip"] = dns_ev.raw_metrics.get("primary_ip") if dns_ev else None
        state["context"]["asn"] = dns_ev.raw_metrics.get("asn") if dns_ev else None
        state["context"]["registrar"] = dom_ev.raw_metrics.get("registrar") if dom_ev else None
        state["context"]["impersonated_brand"] = vis_ev.raw_metrics.get("detected_brand") if vis_ev else None
        state["context"]["evidence_map"] = {k: v.model_dump() for k, v in state["evidence_map"].items()}

        gateway_eval = None
        gateway_attempted = False
        if investigation_timed_out or _remaining_budget() <= 0.02:
            if not investigation_timed_out:
                investigation_timed_out = True
                await emit_stream(
                    "investigation_timed_out",
                    agent_id="orchestrator",
                    agent_name="Orchestrator",
                    status="timed_out",
                    progress=85,
                    message=f"Investigation deadline ({inv_timeout_s:.2f}s) reached before downstream enrichment; partial wave-1 results preserved.",
                    payload={"partial_preserved": True},
                )
            for key, agent_obj in [("episodic_memory", self.memory_agent), ("debate_verification", self.debate_agent)]:
                ev = _make_deadline_evidence(agent_obj, "Skipped due to investigation deadline overrun; wave-1 evidence preserved.")
                state["evidence_map"][key] = ev
                state["context"]["evidence_map"][key] = ev.model_dump()
        else:
            # Stage 2 Step A: Episodic Memory Query (depends on Stage 1 IP/ASN/registrar/brand)
            try:
                mem_evidence = await asyncio.wait_for(
                    self.memory_agent.run(request.url, domain, state["context"]),
                    timeout=max(0.05, _remaining_budget()),
                )
            except asyncio.TimeoutError:
                investigation_timed_out = True
                mem_evidence = _make_deadline_evidence(self.memory_agent, f"Timed out under investigation deadline ({inv_timeout_s:.2f}s).")
            state["evidence_map"]["episodic_memory"] = mem_evidence
            state["context"]["evidence_map"]["episodic_memory"] = mem_evidence.model_dump()

            # Stage 2 Step B: Single Primary Model Gateway Evaluation (advisory synthesis)
            if not investigation_timed_out and _remaining_budget() > 0.02:
                gateway_attempted = True
                gw_t0 = time.perf_counter()
                await emit_stream(
                    "tool_started",
                    agent_id="risk_analysis",
                    agent_name="Model Gateway",
                    tool="model_gateway_analyze",
                    status="running",
                    progress=76,
                    message="Querying Model Gateway primary synthesis policy...",
                )
                try:
                    gw_budget = max(0.05, min(tool_timeout_s, _remaining_budget()))
                    gateway_eval = await asyncio.wait_for(
                        model_gateway.analyze_threat(
                            request.url,
                            domain,
                            state["context"]["evidence_map"],
                            investigation_id=investigation_id,
                            demo_mode=bool(request.demo_mode),
                            run_tool_suite=False,
                        ),
                        timeout=gw_budget,
                    )
                    state["context"]["model_gateway_eval"] = gateway_eval
                    state["context"]["primary_llm_synthesis"] = gateway_eval
                    gw_ms = round((time.perf_counter() - gw_t0) * 1000, 2)
                    gw_status = (gateway_eval or {}).get("status", "unavailable")
                    gw_failure = (gateway_eval or {}).get("failure_reason")
                    if gw_status == "unavailable" or (gateway_eval and gateway_eval.get("fallback_unavailable")):
                        await emit_stream(
                            "tool_failed",
                            agent_id="risk_analysis",
                            agent_name="Model Gateway",
                            tool="model_gateway_analyze",
                            status="unavailable",
                            duration_ms=gw_ms,
                            provenance="Unavailable",
                            progress=80,
                            message=f"Model Gateway providers unavailable ({gw_failure or 'no provider configured'}); rule-based scorer remains authoritative.",
                            payload={"error": gw_failure or "No live LLM provider configured or reachable"},
                        )
                    elif gw_status == "degraded":
                        await emit_stream(
                            "tool_completed",
                            agent_id="risk_analysis",
                            agent_name="Model Gateway",
                            tool="model_gateway_analyze",
                            status="degraded",
                            duration_ms=gw_ms,
                            provenance=(gateway_eval or {}).get("provenance", "Inferred"),
                            progress=80,
                            message=f"Model Gateway degraded via {(gateway_eval or {}).get('model_used', 'fallback')} ({gw_failure or 'primary fallback'})",
                            payload={"fallback_outcome": (gateway_eval or {}).get("fallback_outcome"), "failure_reason": gw_failure},
                        )
                    else:
                        await emit_stream(
                            "tool_completed",
                            agent_id="risk_analysis",
                            agent_name="Model Gateway",
                            tool="model_gateway_analyze",
                            status="completed",
                            duration_ms=gw_ms,
                            provenance=(gateway_eval or {}).get("provenance", "Inferred"),
                            progress=80,
                            message=f"Model Gateway finished via {(gateway_eval or {}).get('model_used', 'gateway')}",
                        )
                except asyncio.CancelledError:
                    raise
                except asyncio.TimeoutError:
                    gw_ms = round((time.perf_counter() - gw_t0) * 1000, 2)
                    gateway_eval = {
                        "selected_mode": model_gateway.mode,
                        "selected_provider": "local_llm" if model_gateway.mode == "local_llm" else "heuristic" if model_gateway.mode == "heuristic" else "gemini",
                        "actual_provider": "none",
                        "model_used": "Unavailable",
                        "status": "unavailable",
                        "provenance": "Unavailable",
                        "gateway_latency_ms": gw_ms,
                        "failure_reason": f"Gateway call timed out after {gw_ms:.0f}ms",
                        "fallback_outcome": "timed_out",
                        "outputs_provided": [],
                        "affects_verdict": False,
                        "summary": "Model Gateway timed out; deterministic rule-based scorer remains authoritative.",
                        "fallback_unavailable": True,
                    }
                    state["context"]["model_gateway_eval"] = gateway_eval
                    state["context"]["primary_llm_synthesis"] = gateway_eval
                    await emit_stream(
                        "tool_failed",
                        agent_id="risk_analysis",
                        agent_name="Model Gateway",
                        tool="model_gateway_analyze",
                        status="timed_out",
                        duration_ms=gw_ms,
                        provenance="Unavailable",
                        progress=80,
                        message="Model Gateway timed out; continuing with rule-based scorer.",
                        payload={"error": "timed_out"},
                    )
                except Exception as e:
                    gw_ms = round((time.perf_counter() - gw_t0) * 1000, 2)
                    err_str = str(e)[:120]
                    logger.debug(f"[{investigation_id}] Gateway evaluation notice: {e}")
                    gateway_eval = {
                        "selected_mode": model_gateway.mode,
                        "selected_provider": "local_llm" if model_gateway.mode == "local_llm" else "heuristic" if model_gateway.mode == "heuristic" else "gemini",
                        "actual_provider": "none",
                        "model_used": "Unavailable",
                        "status": "unavailable",
                        "provenance": "Unavailable",
                        "gateway_latency_ms": gw_ms,
                        "failure_reason": err_str,
                        "fallback_outcome": "gateway_error",
                        "outputs_provided": [],
                        "affects_verdict": False,
                        "summary": f"Model Gateway failed ({err_str}); deterministic rule-based scorer remains authoritative.",
                        "fallback_unavailable": True,
                    }
                    state["context"]["model_gateway_eval"] = gateway_eval
                    state["context"]["primary_llm_synthesis"] = gateway_eval
                    await emit_stream(
                        "tool_failed",
                        agent_id="risk_analysis",
                        agent_name="Model Gateway",
                        tool="model_gateway_analyze",
                        status="failed",
                        duration_ms=gw_ms,
                        provenance="Unavailable",
                        progress=80,
                        message=f"Model Gateway error: {err_str}",
                        payload={"error": err_str},
                    )
            else:
                state["context"]["primary_llm_synthesis"] = None

            # Stage 2 Step C: Adversarial Debate Verification (reuses primary synthesis without a second LLM call)
            if investigation_timed_out or _remaining_budget() <= 0.02:
                deb_evidence = _make_deadline_evidence(self.debate_agent, "Skipped due to investigation deadline overrun.")
            else:
                try:
                    deb_evidence = await asyncio.wait_for(
                        self.debate_agent.run(request.url, domain, state["context"]),
                        timeout=max(0.05, _remaining_budget()),
                    )
                except asyncio.TimeoutError:
                    investigation_timed_out = True
                    deb_evidence = _make_deadline_evidence(self.debate_agent, f"Timed out under investigation deadline ({inv_timeout_s:.2f}s).")
            state["evidence_map"]["debate_verification"] = deb_evidence
            state["context"]["evidence_map"]["debate_verification"] = deb_evidence.model_dump()

        # Stage 3: Final Risk Correlation (preserves all completed & partial results)
        risk_evidence = await self.risk_agent.run(request.url, domain, state["context"])
        state["evidence_map"]["risk_analysis"] = risk_evidence

        # Build final report
        final_report = self.risk_agent.build_final_report(
            investigation_id=investigation_id,
            target_url=request.url,
            domain=domain,
            evidence_map=state["evidence_map"],
            screenshot_data_uri=screenshot_data_uri,
            demo_mode=bool(request.demo_mode)
        )
        final_report.dom_data = state["context"].get("dom_data", {})
        gw = gateway_eval if isinstance(gateway_eval, dict) else {}
        if not gw:
            final_report.gateway_summary = GatewaySynthesisSummary(
                selected_mode=model_gateway.mode,
                selected_provider=(
                    "local_llm" if model_gateway.mode == "local_llm"
                    else "heuristic" if model_gateway.mode == "heuristic"
                    else "gemini"
                ),
                actual_provider="none",
                model_used="Unavailable",
                status="unavailable",
                provenance="Unavailable",
                latency_ms=None,
                failure_reason=(
                    f"Skipped due to investigation deadline ({inv_timeout_s:.2f}s)"
                    if investigation_timed_out
                    else "Gateway not executed"
                ),
                fallback_outcome="skipped_deadline" if investigation_timed_out else "not_executed",
                outputs_provided=[],
                affects_verdict=False,
                advisory_verdict=None,
                advisory_risk_score=None,
                summary="Model Gateway synthesis did not run; deterministic rule-based scorer remains authoritative.",
            )
        else:
            final_report.gateway_summary = GatewaySynthesisSummary(
                selected_mode=gw.get("selected_mode", model_gateway.mode),
                selected_provider=gw.get("selected_provider", "gemini"),
                actual_provider=gw.get("actual_provider", "none"),
                model_used=gw.get("model_used", "Unavailable"),
                status=gw.get("status", "unavailable"),
                provenance=gw.get("provenance", "Unavailable"),
                latency_ms=gw.get("gateway_latency_ms"),
                failure_reason=gw.get("failure_reason"),
                fallback_outcome=gw.get("fallback_outcome", "no_provider_succeeded"),
                outputs_provided=list(gw.get("outputs_provided") or []),
                affects_verdict=bool(gw.get("affects_verdict", False)),
                advisory_verdict=gw.get("overall_verdict"),
                advisory_risk_score=gw.get("risk_score"),
                summary=str(gw.get("summary") or ""),
            )

        total_duration_ms = round((time.perf_counter() - inv_started) * 1000, 2)
        agent_timings_ms = {
            k: round(float(v.execution_time_ms), 2)
            for k, v in state["evidence_map"].items()
        }
        gateway_model = final_report.gateway_summary.model_used
        gateway_latency_ms = final_report.gateway_summary.latency_ms
        gateway_status = final_report.gateway_summary.status
        gateway_failure_reason = final_report.gateway_summary.failure_reason
        model_call_count = (
            1
            if gateway_attempted and final_report.gateway_summary.actual_provider in ("gemini", "local_llm")
            else 0
        )
        tool_error_count = sum(1 for ev in state["evidence_map"].values() if ev.status == "failed")
        tool_timeout_count = sum(1 for ev in state["evidence_map"].values() if ev.status == "timed_out")
        queue_waits = [float(w["queue_wait_ms"]) for w in worker_timings.values() if w.get("queue_wait_ms") is not None]
        avg_queue_wait_ms = round(sum(queue_waits) / len(queue_waits), 2) if queue_waits else 0.0
        model_gateway.record_investigation_telemetry(
            investigation_id=investigation_id,
            total_duration_ms=total_duration_ms,
            agent_timings_ms=agent_timings_ms,
            gateway_model=gateway_model,
            gateway_latency_ms=gateway_latency_ms,
            gateway_status=gateway_status,
            gateway_failure_reason=gateway_failure_reason,
            overall_verdict=final_report.overall_verdict,
            tool_error_count=tool_error_count,
            tool_timeout_count=tool_timeout_count,
            avg_queue_wait_ms=avg_queue_wait_ms,
        )
        final_report.telemetry = {
            "investigation_id": investigation_id,
            "total_duration_ms": total_duration_ms,
            "agent_timings_ms": agent_timings_ms,
            "gateway_model_used": gateway_model,
            "gateway_status": gateway_status,
            "gateway_failure_reason": gateway_failure_reason,
            "gateway_latency_ms": gateway_latency_ms,
            "execution_plan": {
                "independent_workers": ["url_analysis", "domain_intel", "reputation", "dns_infra", "threat_intel", "visual_analysis"],
                "dependent_workers": ["episodic_memory", "model_gateway", "debate_verification", "risk_analysis"],
                "worker_limit": worker_limit,
                "max_concurrent_observed": concurrency_tracker["max_active"],
                "tool_timeout_seconds": tool_timeout_s,
                "investigation_timeout_seconds": inv_timeout_s,
                "investigation_timed_out": investigation_timed_out,
                "model_call_count": model_call_count,
                "worker_windows": worker_timings,
            },
        }
        state["report"] = final_report

        await emit_stream(
            "score_updated",
            agent_id="risk_analysis",
            agent_name="Decision Agent & Risk Synthesis Arbiter",
            status="final",
            evidence_id=risk_evidence.evidence_id,
            provenance=risk_evidence.provenance,
            progress=96,
            message=f"Final verdict score: {final_report.risk_score}/100 ({final_report.overall_verdict})",
            payload={
                "provisional": False,
                "score": final_report.risk_score,
                "verdict": final_report.overall_verdict,
                "risk_tier": final_report.risk_tier,
                "score_explanation": final_report.score_explanation.model_dump() if final_report.score_explanation else None,
                "evidence_quality": final_report.evidence_quality,
                "contradictions": final_report.contradictions,
                "agent_attribution": final_report.agent_attribution,
                "weights_breakdown": (final_report.decision_matrix or {}).get("weights_breakdown"),
            },
        )
        await emit_stream(
            "report_completed",
            agent_id="orchestrator",
            agent_name="Orchestrator",
            status="completed",
            duration_ms=total_duration_ms,
            evidence_ids=[ev.evidence_id for ev in final_report.agent_evidence.values() if ev.evidence_id],
            progress=100,
            message=f"Investigation complete: {final_report.overall_verdict} ({final_report.risk_score}/100)",
            payload={
                "report_id": final_report.id,
                "overall_verdict": final_report.overall_verdict,
                "risk_score": final_report.risk_score,
                "risk_tier": final_report.risk_tier,
            },
        )

        return final_report

orchestrator = InvestigationOrchestrator()
