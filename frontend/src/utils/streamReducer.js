export const WORKSTATION_MAP = {
  domain_intel: [1],
  dns_infra: [2, 3, 7],
  url_analysis: [4],
  threat_intel: [5],
  reputation: [6],
  visual_analysis: [8],
  episodic_memory: [8],
  debate_verification: [8],
  risk_analysis: [8],
};

export function createInitialStreamState(runSeq = 0) {
  return {
    runSeq,
    activeInvestigationId: null,
    correlationId: null,
    activityMode: null,
    replayCaseId: null,
    cancelled: false,
    lastSeq: 0,
    status: 'idle', // 'idle' | 'streaming' | 'completed' | 'partial' | 'timed_out' | 'failed' | 'cancelled' | 'disconnected'
    phase: 'IDLE', // 'IDLE' | 'CALL_MEETING' | 'AGENT_WORK' | 'DASHBOARD_READY'
    progress: 0,
    provisionalScore: null,
    isProvisionalScore: false,
    provisionalVerdict: null,
    riskTier: null,
    scoreExplanation: null,
    evidenceQuality: null,
    contradictions: [],
    agentAttribution: null,
    workstationScores: {},
    agentGroups: {},
    agentOrder: [],
    guardrails: [],
    handoffs: [],
    advisoryTrace: null,
    scoringTrace: null,
    persistenceTrace: null,
    timeline: [],
    persistenceError: null,
    streamError: null,
    browserCapture: {
      status: 'idle', // 'idle' | 'running' | 'completed' | 'disabled' | 'blocked' | 'timeout' | 'failed' | 'unavailable'
      loadStatus: null,
      captureMode: null,
      capturedAt: null,
      evidenceId: null,
      sourceRef: null,
      screenshotDataUri: null,
      errorCode: null,
      errorMessage: null,
      title: null,
      finalUrl: null,
      httpStatus: null,
      redirectChain: [],
      externalScripts: 0,
      apiCallsCount: 0,
      thirdPartyDomains: [],
      networkRequests: [],
    },
    finalReport: null,
  };
}

export function cancelStreamState(state) {
  return {
    ...state,
    cancelled: true,
    status: 'cancelled',
    phase: 'IDLE',
  };
}

export function markStreamDisconnected(state, reason = 'WebSocket connection closed before completion') {
  if (state.cancelled || state.status === 'completed') return state;
  return {
    ...state,
    status: state.agentOrder.length > 0 ? 'partial' : 'disconnected',
    streamError: reason,
  };
}

export function markStreamTimedOut(state, reason = 'Investigation stream timed out') {
  if (state.cancelled || state.status === 'completed') return state;
  return {
    ...state,
    status: 'timed_out',
    streamError: reason,
  };
}

function attachScoreBreakdown(agentGroups, workstationScores, breakdown = []) {
  const nextGroups = { ...agentGroups };
  const nextWs = { ...workstationScores };

  for (const item of breakdown) {
    const wsId = item.agent_id;
    const prevWs = nextWs[wsId] || {};
    nextWs[wsId] = {
      ...prevWs,
      score: item.raw_score ?? prevWs.score ?? 0,
      weightPct: item.weight_pct,
      signedDelta: item.signed_delta,
      deltaPoints: item.delta_points,
      ruleId: item.rule_id,
      status: item.collection_status || prevWs.status || 'completed',
      provenance: item.provenance || prevWs.provenance || 'Unavailable',
      evidenceId: item.evidence_id || prevWs.evidenceId,
    };

    const backendAgentId = item.evidence_agent_id;
    if (backendAgentId && nextGroups[backendAgentId]) {
      const existingContribs = Array.isArray(nextGroups[backendAgentId].scoreContributions)
        ? nextGroups[backendAgentId].scoreContributions.filter((c) => c.rule_id !== item.rule_id)
        : [];
      nextGroups[backendAgentId] = {
        ...nextGroups[backendAgentId],
        scoreContributions: [
          ...existingContribs,
          {
            rule_id: item.rule_id,
            workstation_id: wsId,
            weight_pct: item.weight_pct,
            delta_points: item.delta_points,
            signed_delta: item.signed_delta,
            provenance: item.provenance,
            status: item.collection_status || item.status,
            effect_summary:
              item.weight_pct > 0
                ? `${item.signed_delta} pts (${item.weight_pct}% weight via ${item.rule_id})`
                : `0.0 pts (${item.collection_status === 'timed_out' || item.collection_status === 'failed' ? item.collection_status : item.provenance} — excluded from score)`,
          },
        ],
      };
    }
  }
  return { nextGroups, nextWs };
}

export function applyStreamEvent(state, rawMsg, { currentRunSeq } = {}) {
  if (!rawMsg) return state;
  if (currentRunSeq !== undefined && currentRunSeq !== state.runSeq) {
    return state;
  }
  if (state.cancelled) {
    return state;
  }

  // Handle terminal WS COMPLETE message cleanly
  if (rawMsg.type === 'COMPLETE' && rawMsg.report) {
    const rep = rawMsg.report;
    if (state.activeInvestigationId && rep.id && rep.id !== state.activeInvestigationId) {
      return state;
    }
    const breakdown = rep.decision_matrix?.weights_breakdown || [];
    const { nextGroups, nextWs } = attachScoreBreakdown(state.agentGroups, state.workstationScores, breakdown);
    return {
      ...state,
      activeInvestigationId: rep.id || state.activeInvestigationId,
      correlationId: rep.correlation_id || rep.trace?.correlation_id || state.correlationId,
      activityMode: rep.trace?.activity_mode || state.activityMode,
      replayCaseId: rep.trace?.replay_case_id || state.replayCaseId,
      status: 'completed',
      phase: 'DASHBOARD_READY',
      progress: 100,
      provisionalScore: typeof rep.risk_score === 'number' ? rep.risk_score : state.provisionalScore,
      isProvisionalScore: false,
      provisionalVerdict: rep.overall_verdict || state.provisionalVerdict,
      riskTier: rep.risk_tier || state.riskTier,
      scoreExplanation: rep.score_explanation || rep.decision_matrix?.score_explanation || state.scoreExplanation,
      evidenceQuality: rep.evidence_quality || state.evidenceQuality,
      contradictions: rep.contradictions || state.contradictions,
      agentAttribution: rep.agent_attribution || state.agentAttribution,
      agentGroups: nextGroups,
      workstationScores: nextWs,
      guardrails: rep.trace?.guardrails || state.guardrails,
      handoffs: rep.trace?.handoffs || state.handoffs,
      advisoryTrace: rep.trace?.model_advisory || state.advisoryTrace,
      scoringTrace: rep.trace?.scoring || state.scoringTrace,
      persistenceTrace: rep.trace?.persistence || state.persistenceTrace,
      persistenceError: rawMsg.persistence_failed
        ? (rawMsg.persistence_error || 'Failed to save investigation report to database.')
        : state.persistenceError,
      finalReport: rep,
    };
  }

  if (rawMsg.type === 'ERROR') {
    return {
      ...state,
      status: 'failed',
      streamError: rawMsg.error || 'Investigation failed',
    };
  }

  const evt = rawMsg.event || rawMsg.data || rawMsg;
  if (!evt || typeof evt !== 'object' || !evt.event_type) {
    return state;
  }

  // Filter stale investigations or out-of-order/duplicate seq
  if (evt.event_type === 'investigation_started') {
    if (state.activeInvestigationId && evt.investigation_id && evt.investigation_id !== state.activeInvestigationId) {
      return state;
    }
  } else if (state.activeInvestigationId && evt.investigation_id && evt.investigation_id !== state.activeInvestigationId) {
    return state;
  }

  if (typeof evt.seq === 'number') {
    if (evt.seq <= state.lastSeq) {
      return state;
    }
  }

  const nextLastSeq = typeof evt.seq === 'number' ? Math.max(state.lastSeq, evt.seq) : state.lastSeq;
  const activeId = state.activeInvestigationId || evt.investigation_id || null;
  const nextTimeline = [...state.timeline, evt];

  let nextPhase = state.phase;
  let nextStatus = state.status === 'idle' ? 'streaming' : state.status;
  let nextProgress = typeof evt.progress === 'number' ? evt.progress : state.progress;
  let nextCorrelationId = evt.correlation_id || state.correlationId;
  let nextActivityMode = state.activityMode;
  let nextReplayCaseId = state.replayCaseId;
  let nextGroups = { ...state.agentGroups };
  let nextOrder = [...state.agentOrder];
  let nextWs = { ...state.workstationScores };
  let nextGuardrails = state.guardrails;
  let nextHandoffs = state.handoffs;
  let nextAdvisoryTrace = state.advisoryTrace;
  let nextScoringTrace = state.scoringTrace;
  let nextPersistenceTrace = state.persistenceTrace;
  let nextScore = state.provisionalScore;
  let nextIsProvisional = state.isProvisionalScore;
  let nextVerdict = state.provisionalVerdict;
  let nextTier = state.riskTier;
  let nextScoreExp = state.scoreExplanation;
  let nextEq = state.evidenceQuality;
  let nextContras = state.contradictions;
  let nextAttr = state.agentAttribution;
  let nextPersistenceError = state.persistenceError;
  let nextStreamError = state.streamError;
  let nextBrowserCapture = state.browserCapture;

  if (evt.tool === 'playwright_browser_capture') {
    const p = evt.payload || {};
    if (evt.event_type === 'tool_started') {
      nextBrowserCapture = {
        ...state.browserCapture,
        status: 'running',
        loadStatus: 'PENDING',
        evidenceId: evt.evidence_id || state.browserCapture?.evidenceId || null,
        errorCode: null,
        errorMessage: null,
      };
    } else if (evt.event_type === 'tool_completed') {
      nextBrowserCapture = {
        status: 'completed',
        loadStatus: p.load_status || 'SUCCESS',
        captureMode: p.capture_mode || 'isolated_live',
        capturedAt: p.captured_at || evt.timestamp || null,
        evidenceId: evt.evidence_id || state.browserCapture?.evidenceId || null,
        sourceRef: p.source_ref || null,
        screenshotDataUri: p.capture_preview_uri || null,
        errorCode: null,
        errorMessage: null,
        title: p.title || null,
        finalUrl: p.final_url || null,
        httpStatus: p.http_status ?? null,
        redirectChain: Array.isArray(p.redirect_chain) ? p.redirect_chain : [],
        externalScripts: Number(p.external_scripts || 0),
        apiCallsCount: Number(p.api_calls_count || 0),
        thirdPartyDomains: Array.isArray(p.third_party_domains) ? p.third_party_domains : [],
        networkRequests: Array.isArray(p.network_requests) ? p.network_requests : [],
      };
    } else if (evt.event_type === 'tool_failed') {
      nextBrowserCapture = {
        status: evt.status || 'unavailable',
        loadStatus: p.load_status || 'UNAVAILABLE',
        captureMode: p.capture_mode || 'disabled',
        capturedAt: p.captured_at || evt.timestamp || null,
        evidenceId: evt.evidence_id || state.browserCapture?.evidenceId || null,
        sourceRef: p.source_ref || null,
        screenshotDataUri: null,
        errorCode: p.error_code || null,
        errorMessage: p.error_message || evt.message || null,
        title: null,
      };
    }
  }

  const agentId = evt.agent_id;
  if (
    agentId &&
    agentId !== 'orchestrator' &&
    agentId !== 'persistence' &&
    evt.event_type !== 'score_updated'
  ) {
    if (!nextGroups[agentId]) {
      nextGroups[agentId] = {
        agentId,
        agentName: evt.agent_name || agentId,
        workstationIds: evt.workstation_ids || WORKSTATION_MAP[agentId] || [],
        spanId: evt.span_id || null,
        parentSpanId: evt.parent_span_id || null,
        stage: evt.stage || null,
        startedAt: evt.timestamp || null,
        endedAt: null,
        status: 'pending',
        tools: {},
        toolOrder: [],
        events: [],
        evidence: null,
        scoreContributions: [],
        durationMs: null,
      };
      nextOrder.push(agentId);
    }
    const grp = {
      ...nextGroups[agentId],
      agentName: evt.agent_name || nextGroups[agentId].agentName,
      spanId: evt.span_id && evt.event_type === 'agent_started' ? evt.span_id : (nextGroups[agentId].spanId || evt.span_id || null),
      parentSpanId: nextGroups[agentId].parentSpanId || evt.parent_span_id || null,
      stage: nextGroups[agentId].stage || evt.stage || null,
      events: [...nextGroups[agentId].events, evt],
      tools: { ...nextGroups[agentId].tools },
      toolOrder: [...nextGroups[agentId].toolOrder],
    };

    if (evt.event_type === 'agent_started') {
      grp.status = 'running';
      for (const wsId of grp.workstationIds) {
        nextWs[wsId] = { ...(nextWs[wsId] || {}), working: true, done: false };
      }
    } else if (evt.event_type === 'tool_started') {
      if (evt.tool) {
        if (!grp.toolOrder.includes(evt.tool)) grp.toolOrder.push(evt.tool);
        grp.tools[evt.tool] = { tool: evt.tool, status: 'running', duration_ms: null, error: null };
      }
      if (grp.status === 'pending') grp.status = 'running';
    } else if (evt.event_type === 'tool_completed' || evt.event_type === 'tool_failed') {
      if (evt.tool) {
        if (!grp.toolOrder.includes(evt.tool)) grp.toolOrder.push(evt.tool);
        grp.tools[evt.tool] = {
          tool: evt.tool,
          status: evt.status || (evt.event_type === 'tool_failed' ? 'failed' : 'completed'),
          duration_ms: evt.duration_ms ?? null,
          error: evt.event_type === 'tool_failed' ? (evt.payload?.error || evt.message) : null,
        };
      }
    } else if (evt.event_type === 'evidence_collected') {
      grp.evidence = evt.payload || {
        evidence_id: evt.evidence_id,
        status: evt.status,
        provenance: evt.provenance,
        summary: evt.message,
      };
      for (const wsId of grp.workstationIds) {
        nextWs[wsId] = {
          ...(nextWs[wsId] || {}),
          score: evt.payload?.raw_score_100 ?? nextWs[wsId]?.score ?? 0,
          status: evt.status || 'completed',
          provenance: evt.provenance || 'Unavailable',
          evidenceId: evt.evidence_id,
          working: false,
          done: true,
        };
      }
    } else if (evt.event_type === 'agent_completed') {
      grp.status = evt.status || 'completed';
      grp.durationMs = evt.duration_ms ?? grp.durationMs;
      grp.endedAt = evt.timestamp || grp.endedAt;
      for (const wsId of grp.workstationIds) {
        nextWs[wsId] = {
          ...(nextWs[wsId] || {}),
          working: false,
          done: true,
          status: evt.status || nextWs[wsId]?.status || 'completed',
        };
      }
    }
    nextGroups[agentId] = grp;
  }

  if (evt.event_type === 'investigation_started') {
    nextStatus = 'streaming';
    nextPhase = 'CALL_MEETING';
    if (evt.payload?.activity_mode) nextActivityMode = evt.payload.activity_mode;
    if (evt.payload?.replay_case_id) nextReplayCaseId = evt.payload.replay_case_id;
    if (evt.payload?.correlation_id) nextCorrelationId = evt.payload.correlation_id;
  } else if (evt.event_type === 'guardrail_evaluated' && evt.payload) {
    nextGuardrails = [...nextGuardrails, evt.payload];
  } else if (evt.event_type === 'agent_handoff' && evt.payload) {
    nextHandoffs = [...nextHandoffs, evt.payload];
  } else if (evt.event_type === 'model_advisory_completed' && evt.payload) {
    nextAdvisoryTrace = evt.payload;
  } else if (evt.event_type === 'scorer_completed' && evt.payload) {
    nextScoringTrace = evt.payload;
  } else if (evt.event_type === 'trace_persisted' && evt.payload) {
    nextPersistenceTrace = evt.payload;
  } else if (evt.event_type === 'agent_started' || evt.event_type === 'tool_started') {
    if (nextPhase !== 'DASHBOARD_READY') nextPhase = 'AGENT_WORK';
  } else if (evt.event_type === 'score_updated') {
    const p = evt.payload || {};
    nextScore = typeof p.score === 'number' ? p.score : nextScore;
    nextIsProvisional = Boolean(p.provisional);
    nextVerdict = p.verdict || nextVerdict;
    nextTier = p.risk_tier || nextTier;
    nextScoreExp = p.score_explanation || nextScoreExp;
    nextEq = p.evidence_quality || nextEq;
    nextContras = p.contradictions || nextContras;
    nextAttr = p.agent_attribution || nextAttr;
    if (Array.isArray(p.weights_breakdown)) {
      const updated = attachScoreBreakdown(nextGroups, nextWs, p.weights_breakdown);
      nextGroups = updated.nextGroups;
      nextWs = updated.nextWs;
    }
  } else if (evt.event_type === 'report_completed') {
    const p = evt.payload || {};
    nextStatus = 'completed';
    nextPhase = 'DASHBOARD_READY';
    nextProgress = 100;
    nextIsProvisional = false;
    if (typeof p.risk_score === 'number') nextScore = p.risk_score;
    if (p.overall_verdict) nextVerdict = p.overall_verdict;
    if (p.risk_tier) nextTier = p.risk_tier;
  } else if (evt.event_type === 'persistence_failed') {
    nextPersistenceError = evt.payload?.error || evt.message || 'Failed to save investigation report.';
  } else if (evt.event_type === 'investigation_timed_out') {
    nextStatus = 'timed_out';
    nextStreamError = evt.message || 'Investigation timed out.';
  } else if (evt.event_type === 'investigation_cancelled') {
    nextStatus = 'cancelled';
    nextPhase = 'IDLE';
  }

  return {
    ...state,
    activeInvestigationId: activeId,
    correlationId: nextCorrelationId,
    activityMode: nextActivityMode,
    replayCaseId: nextReplayCaseId,
    lastSeq: nextLastSeq,
    status: nextStatus,
    phase: nextPhase,
    progress: nextProgress,
    provisionalScore: nextScore,
    isProvisionalScore: nextIsProvisional,
    provisionalVerdict: nextVerdict,
    riskTier: nextTier,
    scoreExplanation: nextScoreExp,
    evidenceQuality: nextEq,
    contradictions: nextContras,
    agentAttribution: nextAttr,
    workstationScores: nextWs,
    agentGroups: nextGroups,
    agentOrder: nextOrder,
    guardrails: nextGuardrails,
    handoffs: nextHandoffs,
    advisoryTrace: nextAdvisoryTrace,
    scoringTrace: nextScoringTrace,
    persistenceTrace: nextPersistenceTrace,
    timeline: nextTimeline,
    persistenceError: nextPersistenceError,
    streamError: nextStreamError,
    browserCapture: nextBrowserCapture,
  };
}
