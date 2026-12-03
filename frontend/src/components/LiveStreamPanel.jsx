import React from 'react';
import { Activity, AlertTriangle, CheckCircle2, Clock, Loader2, ShieldAlert, XCircle } from 'lucide-react';
import { ProvenanceBadge } from '../utils/provenance';

function statusPillMeta(status) {
  switch (status) {
    case 'completed':
      return { label: 'COMPLETED', cls: 'bg-[var(--teal)] text-[var(--cream)] border-ink', Icon: CheckCircle2 };
    case 'partial':
    case 'unavailable':
      return { label: status.toUpperCase(), cls: 'bg-[var(--amber)] text-ink border-ink', Icon: AlertTriangle };
    case 'timed_out':
      return { label: 'TIMED OUT', cls: 'bg-[var(--red)] text-white border-ink', Icon: Clock };
    case 'failed':
      return { label: 'FAILED', cls: 'bg-[var(--red)] text-white border-ink', Icon: XCircle };
    case 'running':
      return { label: 'RUNNING', cls: 'bg-[var(--navy)] text-white border-ink', Icon: Loader2 };
    default:
      return { label: 'PENDING', cls: 'bg-[var(--cream-dark)] text-[var(--muted)] border-ink/40', Icon: Activity };
  }
}

export default function LiveStreamPanel({ streamState }) {
  if (!streamState || (streamState.status === 'idle' && !streamState.persistenceError && streamState.agentOrder.length === 0)) {
    return null;
  }

  const isCompleted = streamState.status === 'completed';
  const showScoreBanner = streamState.provisionalScore !== null || isCompleted;

  return (
    <div className="panel-card p-4 space-y-4">
      {/* Header & Lifecycle Banner */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b-2 border-ink/20">
        <div className="flex items-center gap-2">
          <Activity className="w-4 h-4 text-[var(--teal)]" />
          <h3 className="m-0 text-xs sm:text-sm font-black uppercase tracking-wider text-ink">
            Live Execution Stream &amp; Grouped Agent Evidence
          </h3>
        </div>
        <div className="flex items-center gap-2 flex-wrap text-[10px] font-mono font-bold">
          {streamState.activeInvestigationId && (
            <span className="px-2 py-0.5 rounded bg-[var(--cream)] border border-ink/30 text-ink">
              ID: {streamState.activeInvestigationId}
            </span>
          )}
          <span className="px-2 py-0.5 rounded bg-[var(--cream-dark)] border border-ink text-ink uppercase">
            STREAM: {streamState.status} • seq #{streamState.lastSeq}
          </span>
        </div>
      </div>

      {/* Persistence Failure Banner (surfaced separately from computed verdict) */}
      {streamState.persistenceError && (
        <div className="p-3 rounded-xl border-2 border-[var(--red)] bg-[#FFEBE8] text-xs font-bold text-ink flex items-start gap-2">
          <ShieldAlert className="w-4 h-4 text-[var(--red)] shrink-0 mt-0.5" />
          <div>
            <div className="font-black text-[var(--red)] uppercase text-[11px]">
              Report Save Failed (Verdict Not Persisted)
            </div>
            <div>{streamState.persistenceError}</div>
          </div>
        </div>
      )}

      {/* Cancellation / Timeout / Disconnect Warning Banner */}
      {(streamState.status === 'cancelled' || streamState.status === 'timed_out' || streamState.status === 'disconnected' || streamState.status === 'partial') && (
        <div className="p-3 rounded-xl border-2 border-[var(--brick)] bg-[#FFF8E6] text-xs font-bold text-ink">
          <strong className="uppercase mr-1.5">
            {streamState.status === 'cancelled'
              ? 'Investigation Cancelled:'
              : streamState.status === 'timed_out'
              ? 'Investigation Timed Out:'
              : streamState.status === 'partial'
              ? 'Partial Completion (Stream Closed Early):'
              : 'Stream Disconnected:'}
          </strong>
          <span>{streamState.streamError || 'Run ended before final report completion; partial findings preserved without overwriting finalized state.'}</span>
        </div>
      )}

      {/* Provisional vs Final Score Strip */}
      {showScoreBanner && (
        <div className="p-3 rounded-xl bg-[var(--cream)] border border-ink/25 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 flex-wrap">
            <span
              className={`px-2 py-0.5 rounded-full border border-ink text-[10px] font-black uppercase ${
                streamState.isProvisionalScore
                  ? 'bg-[var(--amber)] text-ink'
                  : 'bg-[var(--teal)] text-[var(--cream)]'
              }`}
            >
              {streamState.isProvisionalScore ? 'PROVISIONAL SCORE' : 'FINAL VERDICT'}
            </span>
            <strong className="text-ink font-mono">
              {streamState.provisionalScore ?? 0}/100 ({streamState.provisionalVerdict || 'PENDING'})
            </strong>
            {streamState.isProvisionalScore && (
              <span className="text-[11px] font-semibold text-[var(--muted)]">
                Intermediate calculation while remaining agents/tools finish.
              </span>
            )}
          </div>
          {streamState.evidenceQuality && (
            <span className="text-[11px] font-mono font-bold text-[var(--muted)]">
              Coverage: {streamState.evidenceQuality.available_count}/{streamState.evidenceQuality.total_signals} channels
            </span>
          )}
        </div>
      )}

      {/* Interleaved Events Grouped by Agent */}
      {streamState.agentOrder.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {streamState.agentOrder.map((agentId) => {
            const grp = streamState.agentGroups[agentId];
            if (!grp) return null;
            const meta = statusPillMeta(grp.status);
            const Icon = meta.Icon;

            return (
              <div key={agentId} className="kpi-card p-3 flex flex-col justify-between gap-2">
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-black text-ink truncate">{grp.agentName}</div>
                      <div className="text-[10px] font-mono text-[var(--muted)]">{agentId}</div>
                    </div>
                    <span className={`px-2 py-0.5 rounded-full border text-[9px] font-black uppercase inline-flex items-center gap-1 shrink-0 ${meta.cls}`}>
                      <Icon className="w-3 h-3" />
                      {meta.label}
                    </span>
                  </div>

                  {/* Tool Activity */}
                  {grp.toolOrder.length > 0 && (
                    <div className="space-y-1">
                      {grp.toolOrder.map((tName) => {
                        const toolInfo = grp.tools[tName];
                        const isToolFail = toolInfo.status === 'failed' || toolInfo.status === 'timed_out' || toolInfo.status === 'unavailable' || toolInfo.status === 'disabled' || toolInfo.status === 'blocked';
                        return (
                          <div
                            key={tName}
                            className={`text-[10px] font-mono px-2 py-1 rounded border flex items-center justify-between gap-2 ${
                              isToolFail
                                ? 'bg-[#FFEBE8] border-[var(--red)]/40 text-ink'
                                : 'bg-[var(--cream)] border-ink/15 text-ink'
                            }`}
                          >
                            <span className="truncate font-bold">{toolInfo.tool}</span>
                            <span className="shrink-0 uppercase font-black">
                              {toolInfo.status}{toolInfo.duration_ms !== null ? ` (${toolInfo.duration_ms}ms)` : ''}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Collected Evidence Preview */}
                  {grp.evidence && (
                    <div className="text-[11px] bg-[var(--cream)] p-2 rounded border border-ink/15 space-y-1">
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="font-mono text-[9px] text-[var(--muted)] truncate">
                          {grp.evidence.evidence_id}
                        </span>
                        <ProvenanceBadge provenance={grp.evidence.provenance || 'Unavailable'} />
                      </div>
                      <p className="m-0 text-[11px] leading-snug text-ink font-medium">
                        {grp.evidence.summary}
                      </p>
                    </div>
                  )}

                  {/* Linked Score Contributions */}
                  {Array.isArray(grp.scoreContributions) && grp.scoreContributions.length > 0 && (
                    <div className="space-y-1">
                      {grp.scoreContributions.map((sc) => (
                        <div key={sc.rule_id} className="text-[10px] font-mono bg-[var(--cream-dark)]/60 px-2 py-1 rounded border border-ink/15">
                          <span className="font-black text-[var(--teal)]">{streamState.isProvisionalScore ? 'Provisional' : 'Final'}:</span>{' '}
                          {sc.effect_summary}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {grp.durationMs !== null && (
                  <div className="text-[9px] font-mono text-[var(--muted)] pt-1 border-t border-ink/10 flex justify-between">
                    <span>{grp.events.length} event(s)</span>
                    <span>{grp.durationMs} ms</span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
