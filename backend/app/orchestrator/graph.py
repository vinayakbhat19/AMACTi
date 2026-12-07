import asyncio
import logging
import time
import uuid
from datetime import datetime, timezone
from urllib.parse import urlparse
from typing import Dict, Any, Callable, Optional, List
from backend.app.config import settings
from backend.app.orchestrator.state import InvestigationState
from backend.app.models.schemas import (
    InvestigationRequest, InvestigationReport, AgentEvidence, GatewaySynthesisSummary,
    ModelAdvisoryTrace, ScoringTrace, ScoreContribution
)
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
from backend.app.services.trace_service import TraceCollector, load_vetted_replay_case, derive_replay_case_id
from backend.app.services.telemetry_export import export_trace_to_langfuse, record_trace_prometheus_metrics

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

        replay_case = None
        if getattr(request, "replay_case_id", None):
            replay_case = load_vetted_replay_case(str(request.replay_case_id))
            if replay_case is None:
                raise ValueError(f"Unknown replay_case_id '{request.replay_case_id}'")
        replay_runtime_input = (replay_case or {}).get("runtime_input") if replay_case else None
        if replay_runtime_input:
            raw_url = str(replay_runtime_input.get("url") or request.url).strip()
            request.replay_source = replay_runtime_input.get("replay_source") or f"amacti-replay-eval-v1#{replay_case['case_id']}"
            request.demo_mode = False
            if replay_frame is None and isinstance(replay_runtime_input.get("replay_frame"), dict):
                replay_frame = replay_runtime_input.get("replay_frame")
            if tool_timeout_seconds is None and replay_runtime_input.get("tool_timeout_seconds") is not None:
                tool_timeout_seconds = float(replay_runtime_input["tool_timeout_seconds"])
        else:
            raw_url = request.url.strip()

        canonical_url = raw_url if raw_url.startswith(("http://", "https://")) else f"https://{raw_url}"
        request.url = canonical_url
        domain = self._extract_domain(canonical_url)

        activity_mode = (
            "replay"
            if (request.replay_source or getattr(request, "replay_case_id", None) or replay_frame is not None)
            else ("simulated" if (request.demo_mode or request.fixture_source or capture_fixture is not None) else "live")
        )
        replay_case_id = getattr(request, "replay_case_id", None) or derive_replay_case_id(request.replay_source)
        trace_collector = TraceCollector(
            investigation_id=investigation_id,
            target_url=canonical_url,
            domain=domain,
            started_perf=inv_started,
            activity_mode=activity_mode,
            replay_source=request.replay_source,
            replay_case_id=replay_case_id,
            fixture_source=request.fixture_source,
        )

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
                "replay_case_id": replay_case_id,
                "_replay_dns_snapshot": replay_runtime_input.get("dns_snapshot") if replay_runtime_input else None,
                "_replay_reputation_snapshot": replay_runtime_input.get("reputation_snapshot") if replay_runtime_input else None,
                "_simulate_timeout_agents": list(replay_runtime_input.get("simulate_timeout_agents") or []) if replay_runtime_input else [],
                "_trace_collector": trace_collector,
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
            span_id: Optional[str] = None,
            parent_span_id: Optional[str] = None,
            stage: Optional[str] = None,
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
                span_id=span_id,
                parent_span_id=parent_span_id,
                stage=stage,
                correlation_id=trace_collector.correlation_id,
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
            span_id=trace_collector.root_span_id,
            stage="intake",
            message=f"Investigation {investigation_id} started for {trace_collector.sanitized_target_url} (domain: {domain})",
            payload={
                "target_url": trace_collector.sanitized_target_url,
                "domain": domain,
                "demo_mode": bool(request.demo_mode),
                "activity_mode": activity_mode,
                "replay_case_id": replay_case_id,
                "correlation_id": trace_collector.correlation_id,
            },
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
            vis_span_id = trace_collector.get_agent_span_id("visual_analysis")

            # Record browser capture guardrail evaluations
            for g_ev in (dom_info.get("guardrail_events") or []):
                g_rec = trace_collector.record_guardrail(
                    agent_id="visual_analysis",
                    policy_name=g_ev.get("policy_name", "playwright_sandbox_execution_gate"),
                    policy_version=g_ev.get("policy_version", "1.0"),
                    requested_action=g_ev.get("requested_action", "browser_capture"),
                    outcome=g_ev.get("outcome", "allow"),
                    reason_code=g_ev.get("reason_code", "POLICY_EVALUATED"),
                    dispatched=bool(g_ev.get("dispatched", False)),
                    sanitized_target=canonical_url,
                    parent_id=vis_span_id,
                )
                await emit_stream(
                    "guardrail_evaluated",
                    agent_id="visual_analysis",
                    agent_name="Visual Analysis Agent",
                    status=g_rec.outcome,
                    span_id=g_rec.guardrail_id,
                    parent_span_id=vis_span_id,
                    stage="stage_1_collectors",
                    message=f"Guardrail {g_rec.policy_name} -> {g_rec.outcome.upper()} ({g_rec.reason_code})",
                    payload=g_rec.model_dump(),
                )

            cap_policy = "block" if load_status in ("DISABLED", "BLOCKED") else "allow"
            cap_err_cat = (
                "timeout" if load_status == "TIMEOUT"
                else ("dns_nxdomain" if dom_info.get("error_code") == "DNS_PROBE_FINISHED_NXDOMAIN"
                      else ("policy_blocked" if load_status == "BLOCKED"
                            else ("unconfigured" if load_status == "DISABLED"
                                  else ("subprocess_error" if load_status == "FAILED" else None))))
            )
            trace_collector.record_tool_call(
                agent_id="visual_analysis",
                agent_name="Visual Analysis Agent",
                tool_name="playwright_browser_capture",
                sanitized_input={"target_url": canonical_url, "capture_mode": capture_mode},
                policy_decision=cap_policy,
                duration_ms=browser_ms,
                attempts=1,
                status="completed" if (screenshot_uri and load_status in ("SUCCESS", "FIXTURE", "REPLAY")) else str(load_status or "unavailable").lower(),
                error_category=cap_err_cat,
                error_summary=dom_info.get("error_message"),
                evidence_produced=visual_ev_id,
                parent_id=vis_span_id,
                activity_mode="replay" if capture_mode == "replay" else ("simulated" if capture_mode == "fixture" else activity_mode),
            )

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
                    span_id=vis_span_id,
                    parent_span_id=trace_collector.root_span_id,
                    stage="stage_1_collectors",
                    message=f"Server browser capture available ({capture_mode}).",
                    payload={
                        "has_image": True,
                        "load_status": load_status,
                        "capture_mode": capture_mode,
                        "captured_at": captured_at,
                        "source_ref": source_ref,
                        "title": dom_info.get("title"),
                        "has_login_fields": dom_info.get("has_login_fields"),
                        "final_url": trace_collector.sanitized_target_url,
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
                    span_id=vis_span_id,
                    parent_span_id=trace_collector.root_span_id,
                    stage="stage_1_collectors",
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

        stage1_ids = [
            ev.evidence_id
            for k, ev in state["evidence_map"].items()
            if k in ("url_analysis", "domain_intel", "reputation", "dns_infra", "threat_intel", "visual_analysis")
            and getattr(ev, "evidence_id", None)
        ]

        async def _emit_handoff(producer: str, consumer: str, stage: str, ev_ids: List[str], shared_keys: List[str], used: bool, note: str):
            h_rec = trace_collector.record_handoff(
                producer_agent_id=producer,
                consumer_agent_id=consumer,
                stage=stage,
                evidence_ids=ev_ids,
                shared_state_keys=shared_keys,
                used_by_downstream=used,
                usage_note=note,
            )
            await emit_stream(
                "agent_handoff",
                agent_id=consumer,
                agent_name=consumer,
                status="used" if used else "ignored",
                span_id=h_rec.handoff_id,
                parent_span_id=trace_collector.root_span_id,
                stage=stage,
                evidence_ids=ev_ids,
                message=f"Handoff {producer} -> {consumer}: {len(ev_ids)} evidence item(s) ({'consumed' if used else 'not consumed'})",
                payload=h_rec.model_dump(),
            )

        gateway_eval = None
        gateway_attempted = False
        gw_start_off = trace_collector.offset_ms()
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
            mem_used = bool(request.demo_mode or self.memory_agent._neo4j_driver or state["context"].get("primary_ip"))
            for p_id, p_keys in [
                ("dns_infra", ["primary_ip", "asn", "evidence_map"]),
                ("domain_intel", ["registrar", "evidence_map"]),
                ("visual_analysis", ["impersonated_brand", "evidence_map"]),
            ]:
                p_ev = state["evidence_map"].get(p_id)
                if p_ev and getattr(p_ev, "evidence_id", None):
                    await _emit_handoff(
                        p_id,
                        "episodic_memory",
                        "stage_2_enrichment",
                        [p_ev.evidence_id],
                        p_keys,
                        used=bool(state["context"].get("primary_ip")) if p_id == "dns_infra" else bool(request.demo_mode or self.memory_agent._neo4j_driver),
                        note="Shared DNS IP/registrar/brand read via investigation context" if mem_used else "Neo4j inactive; partial context node only",
                    )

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
                gw_start_off = trace_collector.offset_ms(gw_t0)
                await emit_stream(
                    "tool_started",
                    agent_id="risk_analysis",
                    agent_name="Model Gateway",
                    tool="model_gateway_analyze",
                    status="running",
                    progress=76,
                    stage="stage_2_enrichment",
                    message="Querying Model Gateway primary synthesis policy...",
                )
                try:
                    # Keep offline vetted replay isolated from live external LLM calls unless force_live_llm or patched for tests
                    gw_patched = "analyze_threat" in getattr(model_gateway, "__dict__", {})
                    if replay_runtime_input is not None and not request.force_live_llm and not gw_patched:
                        gw_ms = round((time.perf_counter() - gw_t0) * 1000, 2)
                        gateway_eval = {
                            "selected_mode": model_gateway.mode,
                            "selected_provider": "local_llm" if model_gateway.mode == "local_llm" else "heuristic" if model_gateway.mode == "heuristic" else "gemini",
                            "actual_provider": "none",
                            "model_used": "Unavailable",
                            "status": "unavailable",
                            "provenance": "Unavailable",
                            "gateway_latency_ms": gw_ms,
                            "ttft_ms": None,
                            "ttft_measured": False,
                            "usage": None,
                            "cost_usd": None,
                            "cost_known": False,
                            "failure_reason": "Offline replay mode (external LLM advisory disabled)",
                            "fallback_outcome": "offline_replay_disabled",
                            "outputs_provided": [],
                            "affects_verdict": False,
                            "summary": "Offline replay executed with advisory LLM disabled; deterministic Decision Agent scorer governs verdict.",
                            "fallback_unavailable": True,
                        }
                    else:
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
                            stage="stage_2_enrichment",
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
                            stage="stage_2_enrichment",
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
                            stage="stage_2_enrichment",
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
                        "ttft_ms": None,
                        "ttft_measured": False,
                        "usage": None,
                        "cost_usd": None,
                        "cost_known": False,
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
                        stage="stage_2_enrichment",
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
                        "ttft_ms": None,
                        "ttft_measured": False,
                        "usage": None,
                        "cost_usd": None,
                        "cost_known": False,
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
                        stage="stage_2_enrichment",
                        message=f"Model Gateway error: {err_str}",
                        payload={"error": err_str},
                    )
            else:
                state["context"]["primary_llm_synthesis"] = None

            await _emit_handoff(
                "stage_1_collectors",
                "debate_verification",
                "stage_2_enrichment",
                stage1_ids,
                ["evidence_map", "primary_llm_synthesis"],
                used=True,
                note="Debate tribunal reads Stage-1 evidence_map and optional primary_llm_synthesis",
            )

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
        score_start_off = trace_collector.offset_ms()
        risk_evidence = await self.risk_agent.run(request.url, domain, state["context"])
        state["evidence_map"]["risk_analysis"] = risk_evidence
        score_end_off = trace_collector.offset_ms()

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
        final_report.correlation_id = trace_collector.correlation_id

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
                ttft_ms=None,
                ttft_measured=False,
                usage=None,
                cost_usd=None,
                cost_known=False,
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
                dispatched=bool(gw.get("dispatched", False)),
                response_status=gw.get("response_status"),
                provenance=gw.get("provenance", "Unavailable"),
                latency_ms=gw.get("gateway_latency_ms"),
                ttft_ms=gw.get("ttft_ms"),
                ttft_measured=bool(gw.get("ttft_measured", False)),
                usage=gw.get("usage"),
                cost_usd=gw.get("cost_usd"),
                cost_known=bool(gw.get("cost_known", False)),
                failure_reason=gw.get("failure_reason"),
                fallback_outcome=gw.get("fallback_outcome", "no_provider_succeeded"),
                outputs_provided=list(gw.get("outputs_provided") or []),
                affects_verdict=bool(gw.get("affects_verdict", False)),
                advisory_verdict=gw.get("overall_verdict"),
                advisory_risk_score=gw.get("risk_score"),
                summary=str(gw.get("summary") or ""),
            )

        gw_sum = final_report.gateway_summary
        usage_dict = gw_sum.usage if isinstance(gw_sum.usage, dict) else {}
        adv_trace = ModelAdvisoryTrace(
            span_id=f"span:{investigation_id}:model_advisory",
            parent_id=trace_collector.root_span_id,
            selected_provider=gw_sum.selected_provider,
            actual_provider=gw_sum.actual_provider,
            model_id=gw_sum.model_used,
            status=gw_sum.status,
            dispatched=gw_sum.dispatched,
            response_status=gw_sum.response_status,
            fallback_outcome=gw_sum.fallback_outcome,
            failure_reason=gw_sum.failure_reason,
            latency_ms=gw_sum.latency_ms,
            ttft_ms=gw_sum.ttft_ms,
            ttft_measured=gw_sum.ttft_measured,
            prompt_tokens=usage_dict.get("prompt_tokens"),
            completion_tokens=usage_dict.get("completion_tokens"),
            total_tokens=usage_dict.get("total_tokens"),
            cost_usd=gw_sum.cost_usd,
            cost_known=gw_sum.cost_known,
            affects_verdict=gw_sum.affects_verdict,
            advisory_verdict=gw_sum.advisory_verdict,
            advisory_risk_score=gw_sum.advisory_risk_score,
            started_offset_ms=gw_start_off,
            ended_offset_ms=round(gw_start_off + float(gw_sum.latency_ms or 0.0), 2),
        )
        trace_collector.set_model_advisory(adv_trace)
        await emit_stream(
            "model_advisory_completed",
            agent_id="risk_analysis",
            agent_name="Model Gateway",
            tool="model_gateway_analyze",
            status=adv_trace.status,
            duration_ms=adv_trace.latency_ms,
            span_id=adv_trace.span_id,
            parent_span_id=trace_collector.root_span_id,
            stage="stage_2_enrichment",
            progress=86,
            message=f"Advisory {adv_trace.actual_provider} ({adv_trace.model_id}): {adv_trace.status}",
            payload=adv_trace.model_dump(),
        )

        # Record guardrails for advisory isolation and verdict sufficiency gate
        iso_guard = trace_collector.record_guardrail(
            agent_id="risk_analysis",
            policy_name="advisory_verdict_isolation_guardrail",
            policy_version="1.0",
            requested_action="isolate_advisory_from_verdict",
            outcome="allow",
            reason_code="ADVISORY_ISOLATED_FROM_VERDICT",
            dispatched=True,
            sanitized_target=canonical_url,
        )
        await emit_stream(
            "guardrail_evaluated",
            agent_id="risk_analysis",
            agent_name="Decision Agent & Risk Synthesis Arbiter",
            status=iso_guard.outcome,
            span_id=iso_guard.guardrail_id,
            parent_span_id=trace_collector.get_agent_span_id("risk_analysis"),
            stage="stage_3_scoring",
            message=f"Guardrail {iso_guard.policy_name} -> {iso_guard.outcome.upper()} ({iso_guard.reason_code})",
            payload=iso_guard.model_dump(),
        )

        eq_data = final_report.evidence_quality or {}
        is_insuff = final_report.overall_verdict == "INSUFFICIENT_EVIDENCE"
        has_contra = bool(eq_data.get("contradictions"))
        gate_reason = (
            "CONTRADICTORY_SIGNALS_REVIEW"
            if (is_insuff and has_contra)
            else ("DOMAIN_NOT_PRESENT_NXDOMAIN" if eq_data.get("site_presence") == "DOMAIN_NOT_PRESENT" and is_insuff
                  else ("INSUFFICIENT_SIGNAL_COVERAGE" if is_insuff else "SUFFICIENT_EVIDENCE_ALLOWED"))
        )
        suff_guard = trace_collector.record_guardrail(
            agent_id="risk_analysis",
            policy_name="verdict_evidence_sufficiency_gate",
            policy_version="1.0",
            requested_action="issue_final_verdict",
            outcome="review" if is_insuff else "allow",
            reason_code=gate_reason,
            dispatched=True,
            sanitized_target=canonical_url,
        )
        await emit_stream(
            "guardrail_evaluated",
            agent_id="risk_analysis",
            agent_name="Decision Agent & Risk Synthesis Arbiter",
            status=suff_guard.outcome,
            span_id=suff_guard.guardrail_id,
            parent_span_id=trace_collector.get_agent_span_id("risk_analysis"),
            stage="stage_3_scoring",
            message=f"Guardrail {suff_guard.policy_name} -> {suff_guard.outcome.upper()} ({suff_guard.reason_code})",
            payload=suff_guard.model_dump(),
        )

        # Record actual Stage 1+2 -> Stage 3 handoffs showing which evidence items affected the final score
        breakdown = (final_report.decision_matrix or {}).get("weights_breakdown") or []
        used_agent_ids = {
            item.get("evidence_agent_id")
            for item in breakdown
            if (item.get("weight_pct") or 0) > 0 and item.get("evidence_agent_id")
        }
        for up_key in ("url_analysis", "domain_intel", "reputation", "dns_infra", "threat_intel", "visual_analysis", "episodic_memory", "debate_verification"):
            up_ev = state["evidence_map"].get(up_key)
            if not up_ev or not getattr(up_ev, "evidence_id", None):
                continue
            was_used = up_key in used_agent_ids
            note = (
                f"Weighted in SCORE_MATRIX_V1 ({up_ev.provenance}, status={up_ev.status})"
                if was_used
                else f"Read by scorer but excluded from score weight (provenance={up_ev.provenance}, status={up_ev.status})"
            )
            await _emit_handoff(
                up_key,
                "risk_analysis",
                "stage_3_scoring",
                [up_ev.evidence_id],
                ["evidence_map"],
                used=was_used,
                note=note,
            )

        score_exp = final_report.score_explanation
        scoring_trace = ScoringTrace(
            span_id=f"span:{investigation_id}:scoring",
            parent_id=trace_collector.get_agent_span_id("risk_analysis"),
            scorer_version=(final_report.decision_matrix or {}).get("scorer_version", "SCORE_MATRIX_V1"),
            scorer_type="deterministic_weighted_rules",
            evidence_used=[ev.evidence_id for k, ev in state["evidence_map"].items() if k != "risk_analysis" and getattr(ev, "evidence_id", None)],
            contributions=list(score_exp.contributions) if score_exp else [],
            evidence_sufficiency=dict(eq_data),
            final_verdict=final_report.overall_verdict,
            final_score=final_report.risk_score,
            risk_tier=final_report.risk_tier,
            duration_ms=round(float(risk_evidence.execution_time_ms), 2),
            started_offset_ms=score_start_off,
            ended_offset_ms=score_end_off,
        )
        trace_collector.set_scoring(scoring_trace)
        await emit_stream(
            "scorer_completed",
            agent_id="risk_analysis",
            agent_name="Decision Agent & Risk Synthesis Arbiter",
            tool="risk_matrix_correlation",
            status="completed",
            duration_ms=scoring_trace.duration_ms,
            span_id=scoring_trace.span_id,
            parent_span_id=scoring_trace.parent_id,
            stage="stage_3_scoring",
            progress=94,
            message=f"Scorer {scoring_trace.scorer_version} finished: {final_report.overall_verdict} ({final_report.risk_score}/100)",
            payload=scoring_trace.model_dump(),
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
        final_report.trace = trace_collector.build_trace(
            overall_verdict=final_report.overall_verdict,
            risk_score=final_report.risk_score,
            risk_tier=final_report.risk_tier,
            evidence_sufficiency=final_report.evidence_quality,
            elapsed_ms=total_duration_ms,
        )
        state["report"] = final_report

        try:
            record_trace_prometheus_metrics(final_report.trace)
            await export_trace_to_langfuse(final_report.trace)
        except Exception as obs_err:
            logger.debug(f"Telemetry export skipped: {obs_err}")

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
