import asyncio
import time
import logging
from datetime import datetime, timezone
from abc import ABC, abstractmethod
from typing import Dict, Any, Optional, List
from backend.app.models.schemas import AgentEvidence, AgentSummary
from backend.app.services.stream_events import AGENT_DEFAULT_TOOL_MAP

logger = logging.getLogger("amacti.agents")

AGENT_SUMMARY_PROFILES: Dict[str, Dict[str, Any]] = {
    "url_analysis": {
        "checked": "URL syntax, scheme, domain/path Shannon entropy, subdomain depth, and phishing keyword patterns",
        "always_unverified": ["Live HTTP content and response headers", "TLS certificate chain"],
    },
    "domain_intel": {
        "checked": "Domain brand-typosquatting edit distance, DNS delegation probe, and WHOIS registration availability",
        "always_unverified": [],
    },
    "reputation": {
        "checked": "Multi-vendor URL/domain blocklist and reputation feeds (VirusTotal, AbuseIPDB, Google Safe Browsing)",
        "always_unverified": [],
    },
    "dns_infra": {
        "checked": "DNS A/AAAA resolution, TCP port 80/443 reachability, and port 443 TLS handshake",
        "always_unverified": [],
    },
    "threat_intel": {
        "checked": "URL/domain indicators mapped to MITRE ATT&CK phishing techniques and CTI feed availability",
        "always_unverified": [],
    },
    "visual_analysis": {
        "checked": "Server-side Chromium visual capture and rendered DOM/credential-form inspection",
        "always_unverified": [],
    },
    "episodic_memory": {
        "checked": "Neo4j threat knowledge graph lookup for shared infrastructure and campaign matches",
        "always_unverified": [],
    },
    "debate_verification": {
        "checked": "Three-turn Prosecutor/Defender/Arbiter synthesis over upstream agent evidence",
        "always_unverified": ["Independent live sensor collection beyond upstream evidence"],
    },
    "risk_analysis": {
        "checked": "Weighted risk matrix aggregation, five-channel evidence coverage, and final verdict gating",
        "always_unverified": [],
    },
}


class BaseAgent(ABC):
    def __init__(
        self,
        agent_id: str,
        agent_name: str,
        default_source: Optional[str] = None,
        default_checked: Optional[str] = None,
        default_unverified: Optional[List[str]] = None,
    ):
        self.agent_id = agent_id
        self.agent_name = agent_name
        profile = AGENT_SUMMARY_PROFILES.get(agent_id, {})
        self.default_source = default_source or f"agent:{agent_id}"
        self.default_checked = default_checked or profile.get("checked") or f"{agent_name} inspection"
        self.default_unverified: List[str] = list(default_unverified or profile.get("always_unverified", []))
        self.logger = logging.getLogger(f"amacti.agents.{agent_id}")

    def _collect_linked_evidence_ids(self, own_id: str, context: Dict[str, Any]) -> List[str]:
        linked: List[str] = [own_id]
        upstream = context.get("evidence_map")
        if self.agent_id in ("episodic_memory", "debate_verification", "risk_analysis") and isinstance(upstream, dict):
            for item in upstream.values():
                ev_id = item.get("evidence_id") if isinstance(item, dict) else getattr(item, "evidence_id", None)
                if ev_id and ev_id not in linked:
                    linked.append(ev_id)
        return linked

    def _build_structured_summary(self, evidence: AgentEvidence, context: Dict[str, Any]) -> AgentSummary:
        checked = self.default_checked
        tool_or_source = (
            f"{evidence.source} (ref: {evidence.source_ref})"
            if evidence.source_ref and evidence.source_ref not in evidence.source
            else evidence.source
        )
        found = "; ".join(evidence.findings[:2]) if evidence.findings else "No findings recorded."
        linked_ids = self._collect_linked_evidence_ids(evidence.evidence_id, context)

        if evidence.status == "timed_out":
            risk_implication = "No direct risk weight applied; execution timed out and returned Unavailable."
        elif evidence.status == "failed":
            risk_implication = "No direct risk weight applied; agent failed and returned Unavailable."
        elif evidence.provenance == "Unavailable":
            risk_implication = "Excluded from active weighted scoring because supporting sensor telemetry is unavailable."
        elif evidence.provenance == "Simulated":
            risk_implication = f"Simulated fixture signal ({evidence.verdict}, raw risk {round(evidence.risk_score * 100)}/100); demonstration only."
        else:
            risk_implication = (
                f"Contributes {evidence.verdict} assessment (raw score {round(evidence.risk_score * 100)}/100, "
                f"provenance={evidence.provenance})."
            )

        could_not_verify: List[str] = []
        if evidence.status in ("timed_out", "failed"):
            could_not_verify.append(f"{self.agent_name} full execution ({evidence.status})")
        for field_name, prov in evidence.field_provenance.items():
            if prov == "Unavailable":
                label = f"{field_name} (unavailable)"
                if label not in could_not_verify:
                    could_not_verify.append(label)
        if evidence.provenance == "Unavailable" and not could_not_verify:
            could_not_verify.append(f"{self.agent_name} primary telemetry source unavailable")
        if self.agent_id == "risk_analysis":
            missing_signals = (
                (evidence.raw_metrics.get("decision_matrix") or {})
                .get("evidence_quality", {})
                .get("missing_signals", [])
            )
            for sig in missing_signals:
                sig_label = f"{sig} channel"
                if sig_label not in could_not_verify:
                    could_not_verify.append(sig_label)
        for item in self.default_unverified:
            if item not in could_not_verify:
                could_not_verify.append(item)

        return AgentSummary(
            checked=checked,
            tool_or_source=tool_or_source,
            found=found,
            linked_evidence_ids=linked_ids,
            risk_implication=risk_implication,
            could_not_verify=could_not_verify,
        )

    @staticmethod
    def _format_concise_summary(summary: AgentSummary) -> str:
        unver = ", ".join(summary.could_not_verify) if summary.could_not_verify else "None"
        links = ", ".join(summary.linked_evidence_ids[:4])
        if len(summary.linked_evidence_ids) > 4:
            links += f" (+{len(summary.linked_evidence_ids) - 4} more)"
        return (
            f"Checked: {summary.checked}. Source: {summary.tool_or_source}. "
            f"Found: {summary.found}. Evidence IDs: [{links}]. "
            f"Risk impact: {summary.risk_implication} Could not verify: {unver}."
        )

    async def run(self, target_url: str, domain: str, context: Dict[str, Any] = None) -> AgentEvidence:
        context = context or {}
        inv_perf_ref = context.get("_inv_started_perf")
        wait_started = time.perf_counter()
        semaphore = context.get("_worker_semaphore")
        tool_timeout = context.get("tool_timeout_seconds")

        if semaphore is not None:
            async with semaphore:
                return await self._execute_within_slot(
                    target_url=target_url,
                    domain=domain,
                    context=context,
                    wait_started=wait_started,
                    inv_perf_ref=inv_perf_ref,
                    tool_timeout=tool_timeout,
                )
        return await self._execute_within_slot(
            target_url=target_url,
            domain=domain,
            context=context,
            wait_started=wait_started,
            inv_perf_ref=inv_perf_ref,
            tool_timeout=tool_timeout,
        )

    async def _execute_within_slot(
        self,
        *,
        target_url: str,
        domain: str,
        context: Dict[str, Any],
        wait_started: float,
        inv_perf_ref: Optional[float],
        tool_timeout: Optional[float],
    ) -> AgentEvidence:
        slot_entered = time.perf_counter()
        queue_wait_ms = round((slot_entered - wait_started) * 1000, 2)
        start_time = time.time()
        inv_id = context.get("investigation_id")
        stable_id = f"ev:{inv_id}:{self.agent_id}" if inv_id else f"ev:{self.agent_id}"
        replay_source = context.get("replay_source")
        fixture_source = context.get("fixture_source")
        demo_mode = bool(context.get("demo_mode", False))
        stream_emit = context.get("_stream_emit")
        tool_name = AGENT_DEFAULT_TOOL_MAP.get(self.agent_id, self.agent_id)
        trace_collector = context.get("_trace_collector")
        stage_name = (
            "stage_3_scoring"
            if self.agent_id == "risk_analysis"
            else (
                "stage_2_enrichment"
                if self.agent_id in ("episodic_memory", "debate_verification")
                else "stage_1_collectors"
            )
        )
        upstream_input_ids = self._collect_linked_evidence_ids(stable_id, context)[1:]
        activity_mode = (
            "replay"
            if replay_source
            else ("simulated" if (demo_mode or fixture_source) else "live")
        )
        agent_span_id = (
            trace_collector.start_agent(
                agent_id=self.agent_id,
                agent_name=self.agent_name,
                stage=stage_name,
                queue_time_ms=queue_wait_ms,
                input_evidence_ids=upstream_input_ids,
                activity_mode=activity_mode,
            )
            if trace_collector is not None
            else f"span:{inv_id or 'local'}:agent:{self.agent_id}"
        )
        root_span_id = trace_collector.root_span_id if trace_collector is not None else None
        tool_call_ids_before = len(trace_collector._tool_calls) if trace_collector is not None else 0

        tracker = context.get("_concurrency_tracker")
        if isinstance(tracker, dict):
            tracker["active"] = tracker.get("active", 0) + 1
            tracker["max_active"] = max(tracker.get("max_active", 0), tracker["active"])

        async def _safe_stream(event_type: str, **kwargs):
            if stream_emit:
                try:
                    kwargs.setdefault("span_id", agent_span_id)
                    if root_span_id:
                        kwargs.setdefault("parent_span_id", root_span_id)
                    kwargs.setdefault("stage", stage_name)
                    await stream_emit(
                        event_type,
                        agent_id=self.agent_id,
                        agent_name=self.agent_name,
                        **kwargs,
                    )
                except asyncio.CancelledError:
                    raise
                except Exception as stream_err:
                    self.logger.debug(f"Stream emit notice: {stream_err}")

        def _record_window(status_label: str):
            ended_perf = time.perf_counter()
            if isinstance(tracker, dict):
                tracker["active"] = max(0, tracker.get("active", 1) - 1)
            timings = context.get("_worker_timings")
            if isinstance(timings, dict):
                base_perf = inv_perf_ref if isinstance(inv_perf_ref, (int, float)) else slot_entered
                timings[self.agent_id] = {
                    "started_offset_ms": round((slot_entered - base_perf) * 1000, 2),
                    "ended_offset_ms": round((ended_perf - base_perf) * 1000, 2),
                    "queue_wait_ms": queue_wait_ms,
                    "duration_ms": round((ended_perf - slot_entered) * 1000, 2),
                    "status": status_label,
                }

        await _safe_stream("agent_started", status="running", message=f"{self.agent_name} started.")
        await _safe_stream("tool_started", tool=tool_name, status="running", message=f"Running {tool_name}...")
        analyze_started_offset = trace_collector.offset_ms() if trace_collector is not None else 0.0
        simulate_timeout_agents = set(context.get("_simulate_timeout_agents") or ())

        async def _run_with_optional_timeout_sim():
            if self.agent_id in simulate_timeout_agents:
                wait_s = (float(tool_timeout) + 0.15) if isinstance(tool_timeout, (int, float)) and tool_timeout > 0 else 0.5
                await asyncio.sleep(wait_s)
            return await self.analyze(target_url, domain, context)

        try:
            coro = _run_with_optional_timeout_sim()
            if isinstance(tool_timeout, (int, float)) and tool_timeout > 0:
                evidence = await asyncio.wait_for(coro, timeout=float(tool_timeout))
            else:
                evidence = await coro
            evidence.execution_time_ms = round((time.time() - start_time) * 1000, 2)

            if inv_id and (not evidence.evidence_id or evidence.evidence_id == f"ev:{self.agent_id}"):
                evidence.evidence_id = stable_id
            elif not evidence.evidence_id:
                evidence.evidence_id = stable_id

            evidence.collected_at = datetime.now(timezone.utc).isoformat()

            if replay_source:
                trace = replay_source if str(replay_source).startswith("replay:") else f"replay:{replay_source}"
                if not evidence.source_ref or evidence.source_ref == f"fixture:synthetic/{self.agent_id}":
                    evidence.source_ref = trace
                if evidence.provenance == "Unavailable":
                    evidence.source = f"unavailable:{self.agent_id} ({trace})"
                else:
                    evidence.source = f"{trace}/{self.agent_id}"
            elif fixture_source:
                trace = fixture_source if str(fixture_source).startswith("fixture:") else f"fixture:{fixture_source}"
                if not evidence.source_ref or evidence.source_ref == f"fixture:synthetic/{self.agent_id}":
                    evidence.source_ref = trace
                if evidence.provenance == "Unavailable":
                    evidence.source = f"unavailable:{self.agent_id} ({trace})"
                else:
                    evidence.source = f"{trace}/{self.agent_id}"
            elif evidence.provenance == "Simulated":
                trace = f"fixture:demo_mode/{self.agent_id}" if demo_mode else f"fixture:template/{self.agent_id}"
                if not evidence.source_ref or evidence.source_ref == f"fixture:synthetic/{self.agent_id}":
                    evidence.source_ref = trace
                if not evidence.source or evidence.source.startswith(("agent:", "fixture:synthetic/")):
                    evidence.source = evidence.source_ref
            elif evidence.provenance == "Unavailable":
                if not evidence.source or evidence.source.startswith("agent:"):
                    evidence.source = f"unavailable:{self.agent_id}"
            else:
                if not evidence.source or evidence.source.startswith("agent:"):
                    evidence.source = self.default_source

            has_unavailable_field = any(v == "Unavailable" for v in evidence.field_provenance.values())
            if evidence.status == "completed" and (evidence.provenance == "Unavailable" or has_unavailable_field):
                evidence.status = "partial"

            evidence.structured_summary = self._build_structured_summary(evidence, context)
            evidence.summary = self._format_concise_summary(evidence.structured_summary)

            if evidence.status in ("timed_out", "failed") or evidence.provenance == "Unavailable":
                tool_status = evidence.status if evidence.status in ("timed_out", "failed") else "unavailable"
                if trace_collector is not None and len(trace_collector._tool_calls) == tool_call_ids_before:
                    trace_collector.record_tool_call(
                        agent_id=self.agent_id,
                        agent_name=self.agent_name,
                        tool_name=tool_name,
                        sanitized_input={"target_url": target_url, "domain": domain},
                        policy_decision="allow",
                        execution_kind="local" if self.agent_id in ("url_analysis", "threat_intel", "risk_analysis") else None,
                        started_offset_ms=analyze_started_offset,
                        duration_ms=evidence.execution_time_ms,
                        attempts=1,
                        status=tool_status,
                        error_category="timeout" if tool_status == "timed_out" else ("unconfigured" if tool_status == "unavailable" else "error"),
                        error_summary=evidence.findings[0] if evidence.findings else tool_status,
                        evidence_produced=evidence.evidence_id,
                        parent_id=agent_span_id,
                        activity_mode="simulated" if evidence.provenance == "Simulated" else activity_mode,
                    )
                await _safe_stream(
                    "tool_failed",
                    tool=tool_name,
                    status=tool_status,
                    duration_ms=evidence.execution_time_ms,
                    evidence_id=evidence.evidence_id,
                    provenance=evidence.provenance,
                    message=evidence.findings[0] if evidence.findings else f"{tool_name} {tool_status}",
                    payload={"error": evidence.findings[0] if evidence.findings else tool_status},
                )
            else:
                if trace_collector is not None and len(trace_collector._tool_calls) == tool_call_ids_before:
                    trace_collector.record_tool_call(
                        agent_id=self.agent_id,
                        agent_name=self.agent_name,
                        tool_name=tool_name,
                        sanitized_input={"target_url": target_url, "domain": domain},
                        policy_decision="allow",
                        execution_kind="local" if self.agent_id in ("url_analysis", "threat_intel", "risk_analysis") else None,
                        started_offset_ms=analyze_started_offset,
                        duration_ms=evidence.execution_time_ms,
                        attempts=1,
                        status=evidence.status,
                        error_category=None,
                        evidence_produced=evidence.evidence_id,
                        parent_id=agent_span_id,
                        activity_mode="simulated" if evidence.provenance == "Simulated" else activity_mode,
                    )
                await _safe_stream(
                    "tool_completed",
                    tool=tool_name,
                    status=evidence.status,
                    duration_ms=evidence.execution_time_ms,
                    evidence_id=evidence.evidence_id,
                    provenance=evidence.provenance,
                    message=f"{tool_name} finished ({evidence.status})",
                )

            if trace_collector is not None:
                trace_collector.finish_agent(
                    agent_id=self.agent_id,
                    status=evidence.status,
                    provenance=evidence.provenance,
                    duration_ms=evidence.execution_time_ms,
                    output_evidence_id=evidence.evidence_id,
                    activity_mode="simulated" if evidence.provenance == "Simulated" else activity_mode,
                )

            await _safe_stream(
                "evidence_collected",
                tool=tool_name,
                status=evidence.status,
                duration_ms=evidence.execution_time_ms,
                evidence_id=evidence.evidence_id,
                evidence_ids=evidence.structured_summary.linked_evidence_ids if evidence.structured_summary else [evidence.evidence_id],
                provenance=evidence.provenance,
                message=evidence.summary,
                payload={
                    "evidence_id": evidence.evidence_id,
                    "agent_id": self.agent_id,
                    "agent_name": self.agent_name,
                    "source": evidence.source,
                    "source_ref": evidence.source_ref,
                    "collected_at": evidence.collected_at,
                    "status": evidence.status,
                    "verdict": evidence.verdict,
                    "raw_score_100": round(evidence.risk_score * 100),
                    "provenance": evidence.provenance,
                    "summary": evidence.summary,
                    "structured_summary": evidence.structured_summary.model_dump() if evidence.structured_summary else None,
                },
            )
            await _safe_stream(
                "agent_completed",
                status=evidence.status,
                duration_ms=evidence.execution_time_ms,
                evidence_id=evidence.evidence_id,
                provenance=evidence.provenance,
                message=f"{self.agent_name} finished ({evidence.status})",
            )
            _record_window(evidence.status)
            return evidence
        except asyncio.CancelledError:
            if trace_collector is not None:
                trace_collector.finish_agent(
                    agent_id=self.agent_id,
                    status="cancelled",
                    provenance="Unavailable",
                    duration_ms=round((time.time() - start_time) * 1000, 2),
                )
            _record_window("cancelled")
            raise
        except asyncio.TimeoutError as e:
            self.logger.warning(f"Timeout in {self.agent_name}: {e}")
            ev = AgentEvidence(
                evidence_id=stable_id,
                agent_id=self.agent_id,
                agent_name=self.agent_name,
                source=f"timeout:{self.agent_id}",
                source_ref=(replay_source or fixture_source),
                collected_at=datetime.now(timezone.utc).isoformat(),
                status="timed_out",
                verdict="UNAVAILABLE",
                risk_score=0.0,
                confidence=None,
                provenance="Unavailable",
                findings=[f"Agent execution timed out: {str(e) or 'deadline exceeded'}"],
                raw_metrics={"error": str(e) or "timeout"},
                execution_time_ms=round((time.time() - start_time) * 1000, 2)
            )
            ev.structured_summary = self._build_structured_summary(ev, context)
            ev.summary = self._format_concise_summary(ev.structured_summary)
            if trace_collector is not None:
                trace_collector.record_tool_call(
                    agent_id=self.agent_id,
                    agent_name=self.agent_name,
                    tool_name=tool_name,
                    sanitized_input={"target_url": target_url, "domain": domain},
                    policy_decision="allow",
                    started_offset_ms=analyze_started_offset,
                    duration_ms=ev.execution_time_ms,
                    attempts=1,
                    status="timed_out",
                    error_category="timeout",
                    error_summary=ev.findings[0],
                    evidence_produced=ev.evidence_id,
                    parent_id=agent_span_id,
                    activity_mode=activity_mode,
                )
                trace_collector.finish_agent(
                    agent_id=self.agent_id,
                    status="timed_out",
                    provenance="Unavailable",
                    duration_ms=ev.execution_time_ms,
                    output_evidence_id=ev.evidence_id,
                    activity_mode=activity_mode,
                )
            await _safe_stream(
                "tool_failed",
                tool=tool_name,
                status="timed_out",
                duration_ms=ev.execution_time_ms,
                evidence_id=ev.evidence_id,
                provenance=ev.provenance,
                message=ev.findings[0],
                payload={"error": "timed_out"},
            )
            await _safe_stream(
                "evidence_collected",
                tool=tool_name,
                status=ev.status,
                duration_ms=ev.execution_time_ms,
                evidence_id=ev.evidence_id,
                evidence_ids=[ev.evidence_id],
                provenance=ev.provenance,
                message=ev.summary,
                payload={
                    "evidence_id": ev.evidence_id,
                    "agent_id": self.agent_id,
                    "agent_name": self.agent_name,
                    "source": ev.source,
                    "source_ref": ev.source_ref,
                    "collected_at": ev.collected_at,
                    "status": ev.status,
                    "verdict": ev.verdict,
                    "raw_score_100": 0,
                    "provenance": ev.provenance,
                    "summary": ev.summary,
                    "structured_summary": ev.structured_summary.model_dump() if ev.structured_summary else None,
                },
            )
            await _safe_stream(
                "agent_completed",
                status="timed_out",
                duration_ms=ev.execution_time_ms,
                evidence_id=ev.evidence_id,
                provenance=ev.provenance,
                message=f"{self.agent_name} timed out",
            )
            _record_window("timed_out")
            return ev
        except Exception as e:
            self.logger.error(f"Error in {self.agent_name}: {e}", exc_info=True)
            ev = AgentEvidence(
                evidence_id=stable_id,
                agent_id=self.agent_id,
                agent_name=self.agent_name,
                source=f"error:{self.agent_id}",
                source_ref=(replay_source or fixture_source),
                collected_at=datetime.now(timezone.utc).isoformat(),
                status="failed",
                verdict="UNAVAILABLE",
                risk_score=0.0,
                confidence=None,
                provenance="Unavailable",
                findings=[f"Agent execution failed: {str(e)}"],
                raw_metrics={"error": str(e)},
                execution_time_ms=round((time.time() - start_time) * 1000, 2)
            )
            ev.structured_summary = self._build_structured_summary(ev, context)
            ev.summary = self._format_concise_summary(ev.structured_summary)
            if trace_collector is not None:
                trace_collector.record_tool_call(
                    agent_id=self.agent_id,
                    agent_name=self.agent_name,
                    tool_name=tool_name,
                    sanitized_input={"target_url": target_url, "domain": domain},
                    policy_decision="allow",
                    started_offset_ms=analyze_started_offset,
                    duration_ms=ev.execution_time_ms,
                    attempts=1,
                    status="failed",
                    error_category="exception",
                    error_summary=ev.findings[0],
                    evidence_produced=ev.evidence_id,
                    parent_id=agent_span_id,
                    activity_mode=activity_mode,
                )
                trace_collector.finish_agent(
                    agent_id=self.agent_id,
                    status="failed",
                    provenance="Unavailable",
                    duration_ms=ev.execution_time_ms,
                    output_evidence_id=ev.evidence_id,
                    activity_mode=activity_mode,
                )
            await _safe_stream(
                "tool_failed",
                tool=tool_name,
                status="failed",
                duration_ms=ev.execution_time_ms,
                evidence_id=ev.evidence_id,
                provenance=ev.provenance,
                message=ev.findings[0],
                payload={"error": str(e)[:200]},
            )
            await _safe_stream(
                "evidence_collected",
                tool=tool_name,
                status=ev.status,
                duration_ms=ev.execution_time_ms,
                evidence_id=ev.evidence_id,
                evidence_ids=[ev.evidence_id],
                provenance=ev.provenance,
                message=ev.summary,
                payload={
                    "evidence_id": ev.evidence_id,
                    "agent_id": self.agent_id,
                    "agent_name": self.agent_name,
                    "source": ev.source,
                    "source_ref": ev.source_ref,
                    "collected_at": ev.collected_at,
                    "status": ev.status,
                    "verdict": ev.verdict,
                    "raw_score_100": 0,
                    "provenance": ev.provenance,
                    "summary": ev.summary,
                    "structured_summary": ev.structured_summary.model_dump() if ev.structured_summary else None,
                },
            )
            await _safe_stream(
                "agent_completed",
                status="failed",
                duration_ms=ev.execution_time_ms,
                evidence_id=ev.evidence_id,
                provenance=ev.provenance,
                message=f"{self.agent_name} failed",
            )
            _record_window("failed")
            return ev

    @abstractmethod
    async def analyze(self, target_url: str, domain: str, context: Dict[str, Any]) -> AgentEvidence:
        pass
