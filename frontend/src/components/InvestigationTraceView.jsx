import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Cpu,
  Database,
  GitCompare,
  Layers,
  Play,
  RefreshCw,
  Scale,
  ShieldAlert,
  ShieldCheck,
  Wrench,
  XCircle,
} from 'lucide-react';
import { getInvestigationTrace, getObservabilityLinks, getReplayCases, listTraces } from '../api/client';
import { ProvenanceBadge } from '../utils/provenance';

function statusTone(status) {
  const s = String(status || '').toLowerCase();
  if (s === 'completed' || s === 'allow' || s === 'used' || s === 'benign') {
    return { pill: 'bg-[var(--teal)] text-[var(--cream)] border-ink', bar: 'bg-[var(--teal)]', Icon: CheckCircle2 };
  }
  if (s === 'partial' || s === 'review' || s === 'degraded' || s === 'suspicious') {
    return { pill: 'bg-[var(--amber)] text-ink border-ink', bar: 'bg-[var(--amber)]', Icon: AlertTriangle };
  }
  if (s === 'timed_out' || s === 'timeout') {
    return { pill: 'bg-[var(--red)] text-white border-ink', bar: 'bg-[var(--red)]', Icon: Clock };
  }
  if (s === 'failed' || s === 'block' || s === 'malicious') {
    return { pill: 'bg-[var(--red)] text-white border-ink', bar: 'bg-[var(--red)]', Icon: XCircle };
  }
  if (s === 'running' || s === 'streaming' || s === 'started') {
    return { pill: 'bg-[var(--navy)] text-white border-ink', bar: 'bg-[var(--navy)]', Icon: Activity };
  }
  return { pill: 'bg-[var(--cream-dark)] text-ink border-ink/50', bar: 'bg-[var(--muted)]', Icon: Layers };
}

function activityModeBadge(mode) {
  const m = String(mode || 'live').toLowerCase();
  if (m === 'replay') {
    return { label: 'REPLAY', cls: 'bg-[#E6F4F1] text-[#0E5A52] border-[var(--teal)]' };
  }
  if (m === 'simulated') {
    return { label: 'SIMULATED', cls: 'bg-[#FFF5D6] text-[#7A4B00] border-[var(--amber)]' };
  }
  return { label: 'LIVE', cls: 'bg-[#EEF3FF] text-[#1D3E8A] border-[var(--navy)]' };
}

function formatCost(costUsd, costKnown) {
  if (!costKnown || costUsd === null || costUsd === undefined) {
    return 'Unavailable (unknown)';
  }
  if (Number(costUsd) === 0) {
    return '$0.0000 (local/free)';
  }
  return `$${Number(costUsd).toFixed(6)}`;
}

function normalizeLiveTrace(streamState, currentReport, fetchedTrace) {
  if (fetchedTrace) return fetchedTrace;
  if (currentReport?.trace) return currentReport.trace;
  if (!streamState || (!streamState.activeInvestigationId && streamState.agentOrder.length === 0)) {
    return null;
  }

  const baseTs = streamState.timeline?.[0]?.timestamp ? Date.parse(streamState.timeline[0].timestamp) : null;
  const agentExecutions = streamState.agentOrder.map((aid) => {
    const grp = streamState.agentGroups[aid];
    const startMs = baseTs && grp?.startedAt ? Math.max(0, Date.parse(grp.startedAt) - baseTs) : 0;
    const durMs = grp?.durationMs ?? 0;
    return {
      span_id: grp?.spanId || `span:live:agent:${aid}`,
      parent_id: grp?.parentSpanId || 'span:live:root',
      agent_id: aid,
      agent_name: grp?.agentName || aid,
      stage: grp?.stage || (aid === 'risk_analysis' ? 'stage_3_scoring' : 'stage_1_collectors'),
      started_at: grp?.startedAt || '',
      ended_at: grp?.endedAt || null,
      started_offset_ms: Math.round(startMs),
      ended_offset_ms: Math.round(startMs + durMs),
      queue_time_ms: 0,
      duration_ms: durMs,
      status: grp?.status || 'running',
      provenance: grp?.evidence?.provenance || 'Unavailable',
      activity_mode: streamState.activityMode || 'live',
      input_evidence_ids: grp?.evidence?.structured_summary?.linked_evidence_ids?.slice(1) || [],
      output_evidence_id: grp?.evidence?.evidence_id || null,
      tool_call_ids: [],
    };
  });

  const toolCalls = [];
  for (const aid of streamState.agentOrder) {
    const grp = streamState.agentGroups[aid];
    for (const tName of grp?.toolOrder || []) {
      const t = grp.tools[tName];
      const tcId = `tool:live:${aid}:${tName}`;
      toolCalls.push({
        tool_call_id: tcId,
        parent_id: grp?.spanId || `span:live:agent:${aid}`,
        agent_id: aid,
        agent_name: grp?.agentName || aid,
        tool_name: tName,
        sanitized_input: {},
        policy_decision: t?.status === 'blocked' || t?.status === 'disabled' ? 'block' : 'allow',
        started_offset_ms: 0,
        ended_offset_ms: Number(t?.duration_ms || 0),
        duration_ms: Number(t?.duration_ms || 0),
        attempts: 1,
        status: t?.status || 'running',
        error_category: t?.status === 'timed_out' ? 'timeout' : (t?.error ? 'error' : null),
        error_summary: t?.error || null,
        evidence_produced: grp?.evidence?.evidence_id || null,
        activity_mode: streamState.activityMode || 'live',
      });
    }
  }

  return {
    trace_version: '1.0-streaming',
    investigation_id: streamState.activeInvestigationId || 'pending',
    correlation_id: streamState.correlationId || `corr-${streamState.activeInvestigationId || 'pending'}`,
    activity_mode: streamState.activityMode || 'live',
    replay_case_id: streamState.replayCaseId || null,
    sanitized_target_url: currentReport?.target_url || '',
    domain: currentReport?.domain || '',
    started_at: streamState.timeline?.[0]?.timestamp || '',
    elapsed_ms: agentExecutions.reduce((m, a) => Math.max(m, a.ended_offset_ms || a.duration_ms || 0), 0),
    overall_verdict: streamState.provisionalVerdict || currentReport?.overall_verdict || 'RUNNING',
    risk_score: streamState.provisionalScore ?? currentReport?.risk_score ?? 0,
    risk_tier: streamState.riskTier || currentReport?.risk_tier || 'PENDING',
    evidence_sufficiency: streamState.evidenceQuality || currentReport?.evidence_quality || {},
    agent_executions: agentExecutions,
    tool_calls: toolCalls,
    handoffs: streamState.handoffs || [],
    guardrails: streamState.guardrails || [],
    scoring: streamState.scoringTrace || null,
    model_advisory: streamState.advisoryTrace || null,
    persistence: streamState.persistenceTrace || {
      report_saved: streamState.persistenceError ? false : null,
      trace_saved: null,
      error: streamState.persistenceError || null,
    },
  };
}

export default function InvestigationTraceView({
  investigationId,
  currentReport,
  streamState,
  onRunReplayCase,
  onSelectHistoricalInvestigation,
  isRunning,
}) {
  const [fetchedTrace, setFetchedTrace] = useState(null);
  const [traceError, setTraceError] = useState(null);
  const [loadingTrace, setLoadingTrace] = useState(false);

  const [expandedAgents, setExpandedAgents] = useState({});
  const [selectedItem, setSelectedItem] = useState(null); // { kind: 'agent'|'tool'|'guardrail'|'handoff', data, agentId }

  const [subMode, setSubMode] = useState('explorer'); // 'explorer' | 'compare'
  const [replayCases, setReplayCases] = useState([]);
  const [selectedReplayId, setSelectedReplayId] = useState('replay-dev-01');
  const [obsLinks, setObsLinks] = useState({ langfuse_trace_url: null, grafana_dashboard_url: null });

  const [traceHistory, setTraceHistory] = useState([]);
  const [compareLeftId, setCompareLeftId] = useState('');
  const [compareRightId, setCompareRightId] = useState('');
  const [compareLeftTrace, setCompareLeftTrace] = useState(null);
  const [compareRightTrace, setCompareRightTrace] = useState(null);
  const [compareError, setCompareError] = useState(null);

  const effectiveId = investigationId || currentReport?.id || streamState?.activeInvestigationId || null;

  // Hydrate persisted trace when completed or reloaded after refresh
  useEffect(() => {
    let active = true;
    if (!effectiveId || isRunning) {
      if (isRunning) setFetchedTrace(null);
      return () => { active = false; };
    }
    if (currentReport?.trace && currentReport.trace.investigation_id === effectiveId) {
      setFetchedTrace(currentReport.trace);
      setTraceError(null);
      return () => { active = false; };
    }
    setLoadingTrace(true);
    getInvestigationTrace(effectiveId)
      .then((data) => {
        if (!active) return;
        setFetchedTrace(data);
        setTraceError(null);
      })
      .catch((err) => {
        if (!active) return;
        setTraceError(err.message || 'Trace not persisted');
      })
      .finally(() => {
        if (active) setLoadingTrace(false);
      });
    return () => { active = false; };
  }, [effectiveId, isRunning, currentReport]);

  // Load curated replay cases for one-click Slice 1 verification
  useEffect(() => {
    let active = true;
    getReplayCases()
      .then((rows) => {
        if (active && Array.isArray(rows)) setReplayCases(rows);
      })
      .catch(() => {});
    return () => { active = false; };
  }, []);

  const trace = useMemo(
    () => normalizeLiveTrace(streamState, currentReport, fetchedTrace),
    [streamState, currentReport, fetchedTrace]
  );

  // Fetch optional Langfuse / Grafana links only when backend configures them
  useEffect(() => {
    let active = true;
    if (!trace?.correlation_id) return () => { active = false; };
    getObservabilityLinks(trace.correlation_id)
      .then((links) => {
        if (active && links) setObsLinks(links);
      })
      .catch(() => {});
    return () => { active = false; };
  }, [trace?.correlation_id]);

  // Refresh trace history list when opening Compare view or after a run completes
  useEffect(() => {
    if (subMode !== 'compare' && !trace?.investigation_id) return;
    let active = true;
    listTraces({ limit: 25 })
      .then((rows) => {
        if (!active || !Array.isArray(rows)) return;
        setTraceHistory(rows);
        // Auto-select two runs of same replay_case_id if present
        const byReplay = {};
        for (const r of rows) {
          if (r.replay_case_id) {
            byReplay[r.replay_case_id] = byReplay[r.replay_case_id] || [];
            byReplay[r.replay_case_id].push(r.investigation_id);
          }
        }
        const preferredPair = Object.values(byReplay).find((arr) => arr.length >= 2);
        if (preferredPair && !compareLeftId && !compareRightId) {
          setCompareLeftId(preferredPair[0]);
          setCompareRightId(preferredPair[1]);
        } else if (rows.length >= 2 && !compareLeftId && !compareRightId) {
          setCompareLeftId(rows[0].investigation_id);
          setCompareRightId(rows[1].investigation_id);
        } else if (rows.length === 1 && !compareLeftId) {
          setCompareLeftId(rows[0].investigation_id);
        }
      })
      .catch((err) => {
        if (active) setCompareError(err.message);
      });
    return () => { active = false; };
  }, [subMode, trace?.investigation_id, compareLeftId, compareRightId]);

  useEffect(() => {
    let active = true;
    if (subMode !== 'compare') return () => { active = false; };
    if (compareLeftId) {
      getInvestigationTrace(compareLeftId)
        .then((t) => { if (active) setCompareLeftTrace(t); })
        .catch(() => {});
    }
    if (compareRightId) {
      getInvestigationTrace(compareRightId)
        .then((t) => { if (active) setCompareRightTrace(t); })
        .catch(() => {});
    }
    return () => { active = false; };
  }, [subMode, compareLeftId, compareRightId]);

  // Auto-select Risk Analysis or failed/timed-out step if nothing selected yet
  useEffect(() => {
    if (!trace || selectedItem) return;
    const agents = trace.agent_executions || [];
    if (agents.length > 0) {
      const target = agents.find((a) => a.status === 'timed_out' || a.status === 'failed') || agents[0];
      setSelectedItem({ kind: 'agent', data: target, agentId: target.agent_id });
    }
  }, [trace, selectedItem]);

  const toolsByAgent = useMemo(() => {
    const map = {};
    for (const tc of trace?.tool_calls || []) {
      map[tc.agent_id] = map[tc.agent_id] || [];
      map[tc.agent_id].push(tc);
    }
    return map;
  }, [trace]);

  const handoffsByProducer = useMemo(() => {
    const map = {};
    for (const h of trace?.handoffs || []) {
      map[h.producer_agent_id] = map[h.producer_agent_id] || [];
      map[h.producer_agent_id].push(h);
    }
    return map;
  }, [trace]);

  const handoffsByConsumer = useMemo(() => {
    const map = {};
    for (const h of trace?.handoffs || []) {
      map[h.consumer_agent_id] = map[h.consumer_agent_id] || [];
      map[h.consumer_agent_id].push(h);
    }
    return map;
  }, [trace]);

  const totalElapsedMs = useMemo(() => {
    if (!trace) return 1;
    const maxEnd = Math.max(
      Number(trace.elapsed_ms || 0),
      ...(trace.agent_executions || []).map((a) => Number(a.ended_offset_ms || a.duration_ms || 0)),
      1
    );
    return maxEnd;
  }, [trace]);

  const guardrailCounts = useMemo(() => {
    const counts = { allow: 0, review: 0, block: 0 };
    for (const g of trace?.guardrails || []) {
      const o = String(g.outcome || '').toLowerCase();
      if (o in counts) counts[o] += 1;
    }
    return counts;
  }, [trace]);

  const attributionBucketForAgent = (agentId) => {
    const attr = currentReport?.agent_attribution;
    if (!attr) return null;
    for (const bucket of ['affected_score', 'context_only', 'no_effect']) {
      if ((attr[bucket] || []).some((x) => x.agent_id === agentId)) return bucket;
    }
    return null;
  };

  const handleDrillDownContribution = (contrib) => {
    const evId = contrib.supporting_evidence_ids?.[0];
    const targetAgent =
      (trace?.agent_executions || []).find((a) => a.output_evidence_id && evId && a.output_evidence_id === evId) ||
      (trace?.agent_executions || []).find((a) => a.agent_id === contrib.agent_id || contrib.rule_id?.toLowerCase().includes(a.agent_id.split('_')[0]));
    if (!targetAgent) return;
    setExpandedAgents((prev) => ({ ...prev, [targetAgent.agent_id]: true }));
    const matchingTool = (toolsByAgent[targetAgent.agent_id] || []).find((t) => t.evidence_produced === evId) || (toolsByAgent[targetAgent.agent_id] || [])[0];
    setSelectedItem({
      kind: matchingTool ? 'tool' : 'agent',
      data: matchingTool || targetAgent,
      agentId: targetAgent.agent_id,
      drilledContribution: contrib,
    });
  };

  const activeScoreContributions = trace?.scoring?.contributions || currentReport?.score_explanation?.contributions || [];
  const modeBadge = activityModeBadge(trace?.activity_mode);
  const verdictMeta = statusTone(trace?.overall_verdict);

  return (
    <section className="space-y-5">
      {/* Top Replay Quick-Runner & Sub-Mode Switcher */}
      <div className="panel-card p-3 sm:p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => setSubMode('explorer')}
            className={`btn text-xs ${subMode === 'explorer' ? 'btn-tab-active' : 'btn-tab-inactive'}`}
          >
            <Activity className="w-3.5 h-3.5" />
            <span>Waterfall &amp; Evidence Trace</span>
          </button>
          <button
            type="button"
            onClick={() => setSubMode('compare')}
            className={`btn text-xs ${subMode === 'compare' ? 'btn-tab-active' : 'btn-tab-inactive'}`}
          >
            <GitCompare className="w-3.5 h-3.5" />
            <span>Compare Replay Runs</span>
          </button>
        </div>

        {/* Curated Local Replay Controls (Zero External Network Calls) */}
        <div className="flex items-center gap-2 flex-wrap">
          {replayCases.length > 0 && (
            <>
              <select
                value={selectedReplayId}
                onChange={(e) => setSelectedReplayId(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg border-2 border-ink bg-[var(--cream)] text-xs font-mono font-bold text-ink"
                aria-label="Select local offline replay case"
              >
                {replayCases.map((rc) => (
                  <option key={rc.case_id} value={rc.case_id}>
                    {rc.case_id} ({rc.case_type}{rc.simulated_timeout_agents?.length ? ' · timeout' : ''})
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={isRunning}
                onClick={() => {
                  const chosen = replayCases.find((c) => c.case_id === selectedReplayId);
                  if (onRunReplayCase && chosen) {
                    onRunReplayCase(chosen.case_id, chosen.url);
                  }
                }}
                className="btn btn-primary text-xs disabled:opacity-50"
              >
                <Play className="w-3.5 h-3.5" />
                <span>Run Selected Replay</span>
              </button>
              <button
                type="button"
                disabled={isRunning}
                onClick={() => {
                  const timeoutCase = replayCases.find((c) => (c.simulated_timeout_agents || []).length > 0) || replayCases[0];
                  if (onRunReplayCase && timeoutCase) {
                    setSelectedReplayId(timeoutCase.case_id);
                    onRunReplayCase(timeoutCase.case_id, timeoutCase.url);
                  }
                }}
                className="btn btn-tab-inactive text-xs disabled:opacity-50"
                title="Run controlled offline replay with simulated tool timeout (reputation)"
              >
                <Clock className="w-3.5 h-3.5 text-[var(--red)]" />
                <span>Run Timeout Replay</span>
              </button>
            </>
          )}
        </div>
      </div>

      {subMode === 'compare' ? (
        <div className="panel-card p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b-2 border-ink/20">
            <div>
              <h3 className="m-0 text-sm font-black uppercase tracking-wider text-ink">
                Compare Two Runs of the Same Replay Case or Investigation
              </h3>
              <p className="m-0 text-xs text-[var(--muted)] font-semibold">
                Select two saved traces owned by your session to inspect evidence coverage, agent timeouts, guardrails, latency, verdict, and cost side-by-side.
              </p>
            </div>
            <button
              type="button"
              onClick={() => listTraces({ limit: 25 }).then(setTraceHistory).catch(() => {})}
              className="btn btn-tab-inactive text-xs"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Refresh Saved Traces</span>
            </button>
          </div>

          {compareError && (
            <div className="p-2.5 rounded-lg border border-[var(--red)] bg-[#FFEBE8] text-xs font-bold text-ink">
              {compareError}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {[{ label: 'Run A (Baseline)', val: compareLeftId, set: setCompareLeftId }, { label: 'Run B (Candidate)', val: compareRightId, set: setCompareRightId }].map((slot) => (
              <div key={slot.label} className="kpi-card p-3 space-y-1.5">
                <div className="text-[10px] font-black uppercase text-[var(--muted)]">{slot.label}</div>
                <select
                  value={slot.val}
                  onChange={(e) => slot.set(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-lg border-2 border-ink bg-[var(--cream)] text-xs font-mono font-bold text-ink"
                >
                  <option value="">Select trace...</option>
                  {traceHistory.map((row) => (
                    <option key={row.investigation_id} value={row.investigation_id}>
                      [{row.activity_mode?.toUpperCase()}] {row.replay_case_id || row.domain} · {row.overall_verdict} ({row.risk_score}/100) · {row.investigation_id.slice(0, 8)}
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>

          {compareLeftTrace && compareRightTrace ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse font-mono">
                <thead>
                  <tr className="border-b-2 border-ink bg-[var(--cream-dark)] text-[10px] font-black uppercase">
                    <th className="py-2 px-3">Metric</th>
                    <th className="py-2 px-3">Run A ({compareLeftTrace.replay_case_id || compareLeftTrace.domain})</th>
                    <th className="py-2 px-3">Run B ({compareRightTrace.replay_case_id || compareRightTrace.domain})</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ink/15">
                  <tr>
                    <td className="py-2 px-3 font-bold">Replay / Case / Target</td>
                    <td className="py-2 px-3">{compareLeftTrace.replay_case_id || '—'} · {compareLeftTrace.sanitized_target_url}</td>
                    <td className="py-2 px-3">{compareRightTrace.replay_case_id || '—'} · {compareRightTrace.sanitized_target_url}</td>
                  </tr>
                  <tr>
                    <td className="py-2 px-3 font-bold">Verdict &amp; Risk Score</td>
                    <td className="py-2 px-3 font-black">{compareLeftTrace.overall_verdict} ({compareLeftTrace.risk_score}/100)</td>
                    <td className="py-2 px-3 font-black">{compareRightTrace.overall_verdict} ({compareRightTrace.risk_score}/100)</td>
                  </tr>
                  <tr>
                    <td className="py-2 px-3 font-bold">Evidence Coverage</td>
                    <td className="py-2 px-3">
                      {compareLeftTrace.evidence_sufficiency?.available_count ?? 0}/{compareLeftTrace.evidence_sufficiency?.total_signals ?? 5} ({compareLeftTrace.evidence_sufficiency?.sufficiency || 'N/A'})
                    </td>
                    <td className="py-2 px-3">
                      {compareRightTrace.evidence_sufficiency?.available_count ?? 0}/{compareRightTrace.evidence_sufficiency?.total_signals ?? 5} ({compareRightTrace.evidence_sufficiency?.sufficiency || 'N/A'})
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2 px-3 font-bold">Agent Quality (OK / Timeout / Fail)</td>
                    <td className="py-2 px-3">
                      {(compareLeftTrace.agent_executions || []).filter((a) => a.status === 'completed' || a.status === 'partial').length} ok / {(compareLeftTrace.agent_executions || []).filter((a) => a.status === 'timed_out').length} timed out / {(compareLeftTrace.agent_executions || []).filter((a) => a.status === 'failed').length} failed
                    </td>
                    <td className="py-2 px-3">
                      {(compareRightTrace.agent_executions || []).filter((a) => a.status === 'completed' || a.status === 'partial').length} ok / {(compareRightTrace.agent_executions || []).filter((a) => a.status === 'timed_out').length} timed out / {(compareRightTrace.agent_executions || []).filter((a) => a.status === 'failed').length} failed
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2 px-3 font-bold">Guardrail Outcomes</td>
                    <td className="py-2 px-3">{(compareLeftTrace.guardrails || []).map((g) => `${g.policy_name}:${g.outcome}`).join(', ') || 'None'}</td>
                    <td className="py-2 px-3">{(compareRightTrace.guardrails || []).map((g) => `${g.policy_name}:${g.outcome}`).join(', ') || 'None'}</td>
                  </tr>
                  <tr>
                    <td className="py-2 px-3 font-bold">Elapsed Latency</td>
                    <td className="py-2 px-3">{compareLeftTrace.elapsed_ms} ms</td>
                    <td className="py-2 px-3">{compareRightTrace.elapsed_ms} ms</td>
                  </tr>
                  <tr>
                    <td className="py-2 px-3 font-bold">Model Advisory &amp; Cost</td>
                    <td className="py-2 px-3">
                      {compareLeftTrace.model_advisory?.actual_provider || 'none'} ({compareLeftTrace.model_advisory?.status || 'unavailable'}) · Cost: {formatCost(compareLeftTrace.model_advisory?.cost_usd, compareLeftTrace.model_advisory?.cost_known)}
                    </td>
                    <td className="py-2 px-3">
                      {compareRightTrace.model_advisory?.actual_provider || 'none'} ({compareRightTrace.model_advisory?.status || 'unavailable'}) · Cost: {formatCost(compareRightTrace.model_advisory?.cost_usd, compareRightTrace.model_advisory?.cost_known)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          ) : (
            <div className="p-6 text-center text-xs font-bold text-[var(--muted)] bg-[var(--cream)] rounded-xl border border-ink/20">
              Run at least two investigations or replay cases (for example, click &ldquo;Run Selected Replay&rdquo; twice or compare `replay-dev-01` vs `replay-eval-12`) to populate side-by-side comparison.
            </div>
          )}
        </div>
      ) : !trace ? (
        <div className="panel-card p-8 text-center space-y-2">
          <h3 className="m-0 text-base font-black text-ink">No Investigation Trace Loaded</h3>
          <p className="m-0 text-xs text-[var(--muted)] font-semibold">
            {loadingTrace ? 'Loading persisted investigation trace...' : (traceError || 'Submit a URL above, pick an item from History, or click "Run Selected Replay" to stream an observable trace.')}
          </p>
        </div>
      ) : (
        <>
          {/* Header Summary Banner */}
          <div className="panel-card p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className={`text-[10px] font-black px-2 py-0.5 rounded border ${modeBadge.cls}`}>
                    {modeBadge.label}
                  </span>
                  {trace.replay_case_id && (
                    <span className="text-[10px] font-mono font-black px-2 py-0.5 rounded bg-[var(--cream-dark)] border border-ink text-ink">
                      Case: {trace.replay_case_id}
                    </span>
                  )}
                  <span className="text-[10px] font-mono text-[var(--muted)]">
                    Trace v{trace.trace_version} · ID: {trace.investigation_id}
                  </span>
                </div>
                <h2 className="m-0 text-lg sm:text-xl font-black text-ink">
                  Investigation Trace Waterfall
                </h2>
                <div className="text-xs font-mono font-bold text-ink break-all">
                  {trace.sanitized_target_url || trace.domain}
                </div>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                <span className={`px-3 py-1.5 rounded-lg text-xs font-black border-2 shadow-[2px_2px_0_var(--ink)] uppercase ${verdictMeta.pill}`}>
                  {trace.overall_verdict} ({trace.risk_score}/100)
                </span>
                {onSelectHistoricalInvestigation && trace.investigation_id && trace.investigation_id !== 'pending' && (
                  <button
                    type="button"
                    onClick={() => onSelectHistoricalInvestigation(trace.investigation_id)}
                    className="btn btn-tab-inactive text-xs"
                    title="Reload persisted trace from backend database"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Reload Saved Trace</span>
                  </button>
                )}
              </div>
            </div>

            {/* KPI Meta Row */}
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2 text-[11px] font-mono">
              <div className="bg-[var(--cream)] p-2 rounded-lg border border-ink/20">
                <span className="text-[9px] font-black uppercase text-[var(--muted)] block">Sufficiency</span>
                <strong className="text-ink">
                  {trace.evidence_sufficiency?.available_count ?? 0}/{trace.evidence_sufficiency?.total_signals ?? 5} ({trace.evidence_sufficiency?.sufficiency || 'PENDING'})
                </strong>
              </div>
              <div className="bg-[var(--cream)] p-2 rounded-lg border border-ink/20">
                <span className="text-[9px] font-black uppercase text-[var(--muted)] block">Elapsed</span>
                <strong className="text-ink">{Math.round(trace.elapsed_ms || totalElapsedMs)} ms</strong>
              </div>
              <div className="bg-[var(--cream)] p-2 rounded-lg border border-ink/20">
                <span className="text-[9px] font-black uppercase text-[var(--muted)] block">Agents / Tools</span>
                <strong className="text-ink">
                  {(trace.agent_executions || []).length} agents · {(trace.tool_calls || []).length} tools
                </strong>
              </div>
              <div className="bg-[var(--cream)] p-2 rounded-lg border border-ink/20">
                <span className="text-[9px] font-black uppercase text-[var(--muted)] block">Guardrails</span>
                <strong className="text-ink">
                  Allow {guardrailCounts.allow} · Rev {guardrailCounts.review} · Blk {guardrailCounts.block}
                </strong>
              </div>
              <div className="bg-[var(--cream)] p-2 rounded-lg border border-ink/20">
                <span className="text-[9px] font-black uppercase text-[var(--muted)] block">Provider / Scorer</span>
                <strong className="text-ink truncate block">
                  {trace.model_advisory?.actual_provider || 'none'} ({trace.model_advisory?.model_id || 'Unavailable'})
                </strong>
                <span className="text-[9px] text-[var(--muted)] block truncate">
                  {trace.model_advisory?.dispatched ? 'Dispatched' : 'Not dispatched'} · {trace.model_advisory?.response_status || trace.model_advisory?.status || 'unavailable'}
                  {trace.model_advisory?.latency_ms != null ? ` · ${trace.model_advisory.latency_ms}ms` : ''}
                  {trace.model_advisory?.total_tokens != null ? ` · ${trace.model_advisory.total_tokens} tok` : ''}
                </span>
              </div>
              <div className="bg-[var(--cream)] p-2 rounded-lg border border-ink/20">
                <span className="text-[9px] font-black uppercase text-[var(--muted)] block">Advisory Cost / TTFT</span>
                <strong className="text-ink block truncate">
                  {formatCost(trace.model_advisory?.cost_usd, trace.model_advisory?.cost_known)}
                </strong>
                <span className="text-[9px] text-[var(--muted)]">
                  TTFT: {trace.model_advisory?.ttft_measured ? `${trace.model_advisory.ttft_ms}ms` : 'Not measured'}
                </span>
              </div>
              <div className="bg-[var(--cream)] p-2 rounded-lg border border-ink/20">
                <span className="text-[9px] font-black uppercase text-[var(--muted)] block">Persistence &amp; Corr ID</span>
                <strong className="text-ink block">
                  {trace.persistence?.report_saved && trace.persistence?.trace_saved
                    ? 'Report + Trace Saved'
                    : trace.persistence?.trace_saved
                    ? 'Trace Only (Partial)'
                    : isRunning
                    ? 'Streaming'
                    : 'Not Persisted'}
                </strong>
                <span className="text-[9px] text-[var(--muted)] truncate block" title={trace.correlation_id}>
                  {trace.correlation_id}
                </span>
                {(obsLinks.langfuse_trace_url || obsLinks.grafana_dashboard_url) && (
                  <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                    {obsLinks.langfuse_trace_url && (
                      <a
                        href={obsLinks.langfuse_trace_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[9px] font-black text-[var(--teal)] underline"
                      >
                        Langfuse Trace ↗
                      </a>
                    )}
                    {obsLinks.grafana_dashboard_url && (
                      <a
                        href={obsLinks.grafana_dashboard_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[9px] font-black text-[var(--navy)] underline"
                      >
                        Grafana ↗
                      </a>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Timeout / Unavailable Advisory Notice Banner */}
          {((trace.agent_executions || []).some((a) => a.status === 'timed_out' || a.status === 'failed') ||
            trace.model_advisory?.status === 'unavailable') && (
            <div className="p-3.5 rounded-xl border-2 border-[var(--amber)] bg-[#FFF8E6] text-xs text-ink flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-[var(--brick)] shrink-0 mt-0.5" />
              <div className="space-y-1">
                <div className="font-black uppercase text-[11px] text-ink">
                  Degraded / Partial Execution Summary (Collected Evidence Preserved)
                </div>
                {(trace.agent_executions || [])
                  .filter((a) => a.status === 'timed_out' || a.status === 'failed')
                  .map((a) => (
                    <div key={a.span_id} className="font-semibold">
                      • <strong>{a.agent_name}</strong> ({a.agent_id}) <span className="uppercase font-mono text-[var(--red)]">{a.status}</span> after {a.duration_ms}ms — excluded from score weight while remaining sensors completed scoring.
                    </div>
                  ))}
                {trace.model_advisory?.status === 'unavailable' && (
                  <div className="font-semibold">
                    • <strong>Model Advisory Unavailable</strong> ({trace.model_advisory.failure_reason || trace.model_advisory.fallback_outcome}) — deterministic <strong>{trace.scoring?.scorer_version || 'SCORE_MATRIX_V1'}</strong> finished verdict autonomously.
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Main 12-Col Grid: Waterfall Left (7 cols) + Evidence/Handoff Panel Right (5 cols) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            {/* Left: Expandable Waterfall */}
            <div className="lg:col-span-7 panel-card p-4 space-y-3">
              <div className="flex items-center justify-between border-b-2 border-ink/20 pb-2">
                <div className="flex items-center gap-2">
                  <Layers className="w-4 h-4 text-[var(--teal)]" />
                  <h3 className="m-0 text-xs font-black uppercase tracking-wider text-ink">
                    Execution Waterfall (Parallel Overlap &amp; Nested Tool Calls)
                  </h3>
                </div>
                <span className="text-[10px] font-mono font-bold text-[var(--muted)]">
                  Click step to inspect · Expand for tool calls
                </span>
              </div>

              <div className="space-y-2">
                {(trace.agent_executions || []).map((ag) => {
                  const childTools = toolsByAgent[ag.agent_id] || [];
                  const expanded = Boolean(expandedAgents[ag.agent_id]);
                  const tone = statusTone(ag.status);
                  const Icon = tone.Icon;
                  const leftPct = Math.min(92, (Number(ag.started_offset_ms || 0) / totalElapsedMs) * 100);
                  const widthPct = Math.max(4, Math.min(100 - leftPct, (Math.max(1, Number(ag.duration_ms || 1)) / totalElapsedMs) * 100));
                  const isSel = selectedItem?.agentId === ag.agent_id && selectedItem?.kind === 'agent';

                  return (
                    <div
                      key={ag.span_id}
                      className={`rounded-xl border-2 transition-all ${isSel ? 'border-[var(--teal)] bg-[#EFF8F6]' : 'border-ink/25 bg-[var(--cream)]'}`}
                    >
                      <div
                        className="p-2.5 flex items-center gap-2 cursor-pointer"
                        onClick={() => setSelectedItem({ kind: 'agent', data: ag, agentId: ag.agent_id })}
                      >
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setExpandedAgents((prev) => ({ ...prev, [ag.agent_id]: !expanded }));
                          }}
                          className="p-0.5 rounded hover:bg-black/10 text-ink"
                          aria-label={`Toggle tool calls for ${ag.agent_id}`}
                        >
                          {expanded ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                        </button>

                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="text-xs font-black text-ink truncate">{ag.agent_name}</span>
                              <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-white/80 border border-ink/20 text-[var(--muted)]">
                                {ag.stage}
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <ProvenanceBadge provenance={ag.provenance || 'Unavailable'} />
                              <span className={`px-2 py-0.5 rounded-full border text-[9px] font-black uppercase inline-flex items-center gap-1 ${tone.pill}`}>
                                <Icon className="w-2.5 h-2.5" />
                                {ag.status}
                              </span>
                              <span className="text-[10px] font-mono font-black text-ink">
                                {ag.duration_ms}ms
                              </span>
                            </div>
                          </div>

                          {/* Parallel Offset Bar */}
                          <div className="mt-1.5 h-2 w-full bg-white/80 rounded-full border border-ink/15 relative overflow-hidden">
                            <div
                              style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                              className={`absolute top-0 bottom-0 rounded-full ${tone.bar}`}
                            />
                          </div>
                          <div className="mt-1 flex items-center justify-between text-[9px] font-mono text-[var(--muted)]">
                            <span>queue: {ag.queue_time_ms}ms · +{ag.started_offset_ms}ms → +{ag.ended_offset_ms}ms</span>
                            <span>{childTools.length} tool call(s)</span>
                          </div>
                        </div>
                      </div>

                      {/* Nested Tool Calls */}
                      {expanded && (
                        <div className="px-3 pb-2.5 pt-1 border-t border-ink/15 space-y-1.5 bg-white/60">
                          {childTools.length === 0 ? (
                            <div className="text-[10px] font-mono text-[var(--muted)]">No nested tool calls recorded.</div>
                          ) : (
                            childTools.map((tc) => {
                              const tTone = statusTone(tc.status);
                              const isToolSel = selectedItem?.kind === 'tool' && selectedItem?.data?.tool_call_id === tc.tool_call_id;
                              return (
                                <button
                                  key={tc.tool_call_id}
                                  type="button"
                                  onClick={() => setSelectedItem({ kind: 'tool', data: tc, agentId: ag.agent_id })}
                                  className={`w-full text-left px-2.5 py-1.5 rounded-lg border text-[10px] font-mono flex items-center justify-between gap-2 transition-all ${
                                    isToolSel ? 'border-[var(--teal)] bg-[#EFF8F6]' : 'border-ink/20 bg-[var(--cream)] hover:bg-white'
                                  }`}
                                >
                                  <div className="flex items-center gap-1.5 min-w-0">
                                    <Wrench className="w-3 h-3 text-[var(--teal)] shrink-0" />
                                    <span className="font-black text-ink truncate">{tc.tool_name}</span>
                                    {tc.execution_kind && (
                                      <span className="px-1 py-0.5 rounded bg-white border border-ink/20 text-[9px] font-black uppercase text-[var(--muted)]">
                                        {tc.execution_kind}
                                      </span>
                                    )}
                                    {tc.policy_decision === 'block' && (
                                      <span className="px-1 py-0.5 rounded bg-[#FFEBE8] border border-[var(--red)]/40 text-[9px] font-black text-[var(--red)]">
                                        POLICY BLOCK
                                      </span>
                                    )}
                                    {tc.error_category && (
                                      <span className="px-1 py-0.5 rounded bg-[#FFF5D6] border border-[var(--amber)] text-[9px] font-black text-ink">
                                        {tc.error_category}
                                      </span>
                                    )}
                                  </div>
                                  <div className="flex items-center gap-2 shrink-0">
                                    <span>att:{tc.attempts}</span>
                                    <span className={`px-1.5 py-0.5 rounded border text-[9px] font-black uppercase ${tTone.pill}`}>
                                      {tc.status}
                                    </span>
                                    <span className="font-bold">{tc.duration_ms}ms</span>
                                  </div>
                                </button>
                              );
                            })
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Right: Selected Step Evidence & Handoff Inspector */}
            <div className="lg:col-span-5 panel-card p-4 space-y-3">
              <div className="flex items-center justify-between border-b-2 border-ink/20 pb-2">
                <div className="flex items-center gap-2">
                  <Database className="w-4 h-4 text-[var(--navy)]" />
                  <h3 className="m-0 text-xs font-black uppercase tracking-wider text-ink">
                    Step Evidence &amp; Handoff Inspector
                  </h3>
                </div>
                {selectedItem && (
                  <span className="text-[10px] font-mono font-black uppercase px-2 py-0.5 rounded bg-[var(--cream-dark)] border border-ink">
                    {selectedItem.kind}
                  </span>
                )}
              </div>

              {!selectedItem ? (
                <div className="p-4 text-xs font-semibold text-[var(--muted)]">
                  Click any agent execution or nested tool call in the waterfall to inspect inputs, outputs, consumers, and verdict impact.
                </div>
              ) : (
                <div className="space-y-3 text-xs">
                  {selectedItem.drilledContribution && (
                    <div className="p-2.5 rounded-lg border-2 border-[var(--teal)] bg-[#EFF8F6] text-[11px] font-mono">
                      <strong>Drilled Score Contribution:</strong> {selectedItem.drilledContribution.rule_id} →{' '}
                      <strong>{selectedItem.drilledContribution.signed_delta} pts</strong> ({selectedItem.drilledContribution.weight_pct}% weight)
                    </div>
                  )}

                  <div className="bg-[var(--cream)] p-3 rounded-xl border border-ink/20 space-y-1.5 font-mono text-[11px]">
                    <div><strong className="text-[var(--muted)]">Span ID:</strong> {selectedItem.data.span_id || selectedItem.data.tool_call_id || selectedItem.data.guardrail_id}</div>
                    <div><strong className="text-[var(--muted)]">Parent ID:</strong> {selectedItem.data.parent_id}</div>
                    <div><strong className="text-[var(--muted)]">Agent:</strong> {selectedItem.agentId}</div>
                    {selectedItem.kind === 'tool' ? (
                      <>
                        <div><strong className="text-[var(--muted)]">Tool:</strong> {selectedItem.data.tool_name} (attempts: {selectedItem.data.attempts})</div>
                        <div><strong className="text-[var(--muted)]">Execution Kind:</strong> {selectedItem.data.execution_kind || 'local'}</div>
                        <div><strong className="text-[var(--muted)]">Policy Decision:</strong> {selectedItem.data.policy_decision}</div>
                        <div><strong className="text-[var(--muted)]">Produced Evidence:</strong> {selectedItem.data.evidence_produced || 'None'}</div>
                        {selectedItem.data.error_category && (
                          <div className="text-[var(--red)] font-bold">
                            Error ({selectedItem.data.error_category}): {selectedItem.data.error_summary}
                          </div>
                        )}
                        <div className="pt-1">
                          <span className="text-[10px] font-black uppercase text-[var(--muted)] block">Sanitized Input:</span>
                          <pre className="m-0 mt-0.5 p-2 rounded bg-white border border-ink/15 overflow-x-auto text-[10px]">
                            {JSON.stringify(selectedItem.data.sanitized_input || {}, null, 2)}
                          </pre>
                        </div>
                      </>
                    ) : selectedItem.kind === 'agent' ? (
                      <>
                        <div><strong className="text-[var(--muted)]">Stage:</strong> {selectedItem.data.stage}</div>
                        <div><strong className="text-[var(--muted)]">Produced Evidence ID:</strong> {selectedItem.data.output_evidence_id || 'None'}</div>
                        <div>
                          <strong className="text-[var(--muted)]">Received Input IDs:</strong>{' '}
                          {(selectedItem.data.input_evidence_ids || []).length > 0
                            ? selectedItem.data.input_evidence_ids.join(', ')
                            : 'None (Stage-1 Collector)'}
                        </div>
                        <div>
                          <strong className="text-[var(--muted)]">Verdict Impact Bucket:</strong>{' '}
                          {attributionBucketForAgent(selectedItem.agentId) || (selectedItem.agentId === 'risk_analysis' ? 'authoritative_scorer' : 'recorded')}
                        </div>
                      </>
                    ) : null}
                  </div>

                  {/* Upstream Handoffs Consumed */}
                  <div className="space-y-1.5">
                    <div className="text-[10px] font-black uppercase text-[var(--muted)]">
                      Handoffs Into {selectedItem.agentId} ({(handoffsByConsumer[selectedItem.agentId] || []).length})
                    </div>
                    {(handoffsByConsumer[selectedItem.agentId] || []).length === 0 ? (
                      <div className="text-[11px] font-semibold text-[var(--muted)]">None (root/independent input stage).</div>
                    ) : (
                      (handoffsByConsumer[selectedItem.agentId] || []).slice(0, 8).map((h) => (
                        <div key={h.handoff_id} className="p-2 rounded-lg bg-[var(--cream)] border border-ink/20 text-[10px] font-mono">
                          <div className="font-bold text-ink flex items-center gap-1">
                            <span>{h.producer_agent_id}</span>
                            <ArrowRight className="w-3 h-3" />
                            <span>{h.consumer_agent_id}</span>
                            <span className={`ml-auto px-1.5 py-0.5 rounded text-[9px] font-black ${h.used_by_downstream ? 'bg-[var(--teal)] text-white' : 'bg-[var(--cream-dark)] text-ink'}`}>
                              {h.used_by_downstream ? 'USED' : 'IGNORED'}
                            </span>
                          </div>
                          <div className="text-[var(--muted)]">{h.usage_note}</div>
                        </div>
                      ))
                    )}
                  </div>

                  {/* Downstream Handoffs Produced */}
                  <div className="space-y-1.5">
                    <div className="text-[10px] font-black uppercase text-[var(--muted)]">
                      Downstream Consumers of {selectedItem.agentId} ({(handoffsByProducer[selectedItem.agentId] || []).length})
                    </div>
                    {(handoffsByProducer[selectedItem.agentId] || []).length === 0 ? (
                      <div className="text-[11px] font-semibold text-[var(--muted)]">Terminal stage or no downstream handoff recorded.</div>
                    ) : (
                      (handoffsByProducer[selectedItem.agentId] || []).map((h) => (
                        <div key={h.handoff_id} className="p-2 rounded-lg bg-[var(--cream)] border border-ink/20 text-[10px] font-mono">
                          <div className="font-bold text-ink flex items-center gap-1">
                            <span>{h.producer_agent_id}</span>
                            <ArrowRight className="w-3 h-3" />
                            <span>{h.consumer_agent_id}</span>
                            <span className={`ml-auto px-1.5 py-0.5 rounded text-[9px] font-black ${h.used_by_downstream ? 'bg-[var(--teal)] text-white' : 'bg-[var(--cream-dark)] text-ink'}`}>
                              {h.used_by_downstream ? 'AFFECTED STAGE' : 'EXCLUDED'}
                            </span>
                          </div>
                          <div className="text-[var(--muted)]">Keys: {(h.shared_state_keys || []).join(', ')} · {h.usage_note}</div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Bottom Row: Guardrail Decisions + Clickable Verdict Drill-Down */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            {/* Guardrail Decisions */}
            <div className="lg:col-span-5 panel-card p-4 space-y-2.5">
              <div className="flex items-center gap-2 border-b-2 border-ink/20 pb-2">
                <ShieldCheck className="w-4 h-4 text-[var(--teal)]" />
                <h3 className="m-0 text-xs font-black uppercase tracking-wider text-ink">
                  Guardrail Policy Decisions ({(trace.guardrails || []).length})
                </h3>
              </div>
              {(trace.guardrails || []).length === 0 ? (
                <div className="text-xs font-semibold text-[var(--muted)]">No guardrail decisions recorded.</div>
              ) : (
                <div className="space-y-2">
                  {trace.guardrails.map((g) => {
                    const gTone = statusTone(g.outcome);
                    return (
                      <div key={g.guardrail_id} className="p-2.5 rounded-lg bg-[var(--cream)] border border-ink/20 text-[11px] font-mono space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-black text-ink">{g.policy_name} (v{g.policy_version})</span>
                          <span className={`px-2 py-0.5 rounded border text-[9px] font-black uppercase ${gTone.pill}`}>
                            {g.outcome}
                          </span>
                        </div>
                        <div className="text-[10px] text-[var(--muted)]">
                          Action: {g.requested_action} · Reason: <strong className="text-ink">{g.reason_code}</strong> · Dispatched: {String(g.dispatched)}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Verdict Score Contributions Drill-Down */}
            <div className="lg:col-span-7 panel-card p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2 border-b-2 border-ink/20 pb-2 flex-wrap">
                <div className="flex items-center gap-2">
                  <Scale className="w-4 h-4 text-[var(--brick)]" />
                  <h3 className="m-0 text-xs font-black uppercase tracking-wider text-ink">
                    Verdict Drill-Down ({trace.scoring?.scorer_version || 'SCORE_MATRIX_V1'})
                  </h3>
                </div>
                <span className="text-[10px] font-mono font-bold text-[var(--muted)]">
                  Click any contribution row to jump to source agent &amp; tool call
                </span>
              </div>

              {activeScoreContributions.length === 0 ? (
                <div className="text-xs font-semibold text-[var(--muted)]">Score breakdown will appear once Stage 3 completes.</div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-[11px] font-mono border-collapse">
                    <thead>
                      <tr className="border-b-2 border-ink bg-[var(--cream-dark)] text-[9px] font-black uppercase">
                        <th className="py-1.5 px-2">Rule / Agent</th>
                        <th className="py-1.5 px-2">Provenance</th>
                        <th className="py-1.5 px-2">Weight</th>
                        <th className="py-1.5 px-2">Delta</th>
                        <th className="py-1.5 px-2">Evidence ID</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-ink/15">
                      {activeScoreContributions.map((c) => (
                        <tr
                          key={c.rule_id}
                          onClick={() => handleDrillDownContribution(c)}
                          className="cursor-pointer hover:bg-[#EFF8F6] transition-colors"
                          title="Click to jump to source evidence, tool call, and agent"
                        >
                          <td className="py-1.5 px-2 font-bold text-ink">
                            {c.agent_name}
                            <span className="block text-[9px] text-[var(--muted)]">{c.rule_id}</span>
                          </td>
                          <td className="py-1.5 px-2">
                            <ProvenanceBadge provenance={c.provenance || 'Unavailable'} />
                          </td>
                          <td className="py-1.5 px-2">{c.weight_pct}%</td>
                          <td className="py-1.5 px-2 font-black text-[var(--navy)]">{c.signed_delta}</td>
                          <td className="py-1.5 px-2 text-[10px] text-[var(--teal)] font-bold">
                            {c.supporting_evidence_ids?.[0] || '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </section>
  );
}
