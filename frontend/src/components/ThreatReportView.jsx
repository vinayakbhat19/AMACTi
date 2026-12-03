import React, { useState } from 'react';
import DebateViewer from './DebateViewer';
import MemoryGraphViewer from './MemoryGraphViewer';
import VisualPreview from './VisualPreview';
import { ProvenanceBadge } from '../utils/provenance';
import { Scale, Network, Eye, BarChart3 } from 'lucide-react';

const IOC_COLORS = {
  'brand-spoof': '#C93B2B',
  'cred-harvest': '#A95B4A',
  'urgency': '#C88A2C',
  'drive-by': '#C93B2B',
  'exploit-kit': '#7B3FA0',
  'obfuscated-js': '#C88A2C',
  'blocklist-hit': '#C93B2B',
  'vt-flag': '#A95B4A',
  'redirect-chain': '#C88A2C',
  'cloaking': '#7B3FA0',
  'geo-target': '#237B84',
  'open-ports': '#C88A2C',
  'suspicious-service': '#C93B2B',
  'no-tls': '#C93B2B',
  'cert-mismatch': '#A95B4A',
  'self-signed': '#C88A2C',
  'short-cert': '#237B84',
  'new-domain': '#C88A2C',
  'anon-whois': '#6B6860',
  'ip-host': '#C93B2B'
};

export default function ThreatReportView({
  url = '',
  threatScore = 0,
  verdict = 'safe',
  completedCount = 0,
  totalAgents = 8,
  iocs = [],
  hologramStatus = 'Standby',
  agents = [],
  outputs = {},
  summaryText = '',
  onReturnToOffice,
  onAnalyzeNew,
  onExportStix,
  investigationData = null,
  demoMode = false,
  backendStatus = 'idle',
  persistenceError = null
}) {
  const [reportSubTab, setReportSubTab] = useState('overview'); // 'overview' | 'debate' | 'memory' | 'visual'

  const effectiveDemoMode = Boolean(investigationData?.demo_mode || demoMode);
  const effectiveScore = typeof investigationData?.risk_score === 'number' ? investigationData.risk_score : threatScore;
  const rawVerdict = (investigationData?.overall_verdict || verdict || 'insufficient_evidence').toLowerCase();
  const isMalicious = rawVerdict === 'malicious';
  const isSuspicious = rawVerdict === 'suspicious';
  const isInsufficient = rawVerdict === 'insufficient_evidence' || rawVerdict === 'insufficient';
  const eq = investigationData?.evidence_quality || investigationData?.decision_matrix?.evidence_quality || null;
  const sitePresence = eq?.site_presence || investigationData?.decision_matrix?.site_presence || null;
  const isDomainNotPresent = sitePresence === 'DOMAIN_NOT_PRESENT' || (isInsufficient && investigationData?.decision_matrix?.dns_resolvable === false);
  const isPlaceholderSite = sitePresence === 'PLACEHOLDER_COMING_SOON';

  const verdictBadge = isMalicious ? (
    <span className="verdict-badge verdict-malicious">⛔ CONFIRMED MALICIOUS</span>
  ) : isSuspicious ? (
    <span className="verdict-badge verdict-suspicious">
      {investigationData?.decision_matrix?.dns_resolvable === false
        ? '⚠️ SUSPICIOUS / GHOST DOMAIN (NXDOMAIN)'
        : '⚠️ SUSPICIOUS / HIGH-RISK'}
    </span>
  ) : isInsufficient ? (
    <span className="verdict-badge bg-[var(--muted)] text-[var(--cream)] border-2 border-ink">
      {isDomainNotPresent ? '🚫 URL / DOMAIN NOT PRESENT (NXDOMAIN)' : '❓ INSUFFICIENT EVIDENCE'}
    </span>
  ) : isPlaceholderSite ? (
    <span className="verdict-badge bg-[var(--amber)] text-ink border-2 border-ink">
      🚧 PLACEHOLDER / COMING SOON (NOT LIVE)
    </span>
  ) : (
    <span className="verdict-badge verdict-safe">✅ CLEAN / VERIFIED SAFE</span>
  );

  const scoreColor = effectiveScore >= 70 ? 'var(--red)' : effectiveScore >= 40 ? 'var(--amber)' : 'var(--green)';

  return (
    <section className="dashboard-section space-y-6">
      {persistenceError && (
        <div className="p-3.5 rounded-xl border-2 border-[var(--red)] bg-[#FFEBE8] text-xs font-bold text-ink">
          <strong className="text-[var(--red)] uppercase mr-1.5">Report Save Failed:</strong>
          <span>{persistenceError} The computed verdict below was not persisted to investigation history.</span>
        </div>
      )}

      {/* Top Banner */}
      <div className="panel-card p-4 sm:p-6 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1 flex-wrap">
            <span className="text-[11px] font-black uppercase tracking-wider text-[var(--muted)]">
              AMACTI Manager Automated Threat Intelligence Report
            </span>
            {effectiveDemoMode ? (
              <ProvenanceBadge provenance="Simulated" />
            ) : investigationData ? (
              <ProvenanceBadge provenance="Observed" />
            ) : null}
            {effectiveDemoMode && (
              <span className="text-[10px] font-black px-2 py-0.5 rounded bg-[var(--amber)] text-ink border border-ink">
                DEMO MODE (SYNTHETIC EXAMPLES ALLOWED)
              </span>
            )}
          </div>
          <h2 className="m-0 text-2xl font-black text-ink tracking-tight">
            URL Threat Analysis Report
          </h2>
          <p className="mt-1.5 mb-2 text-xs sm:text-sm text-[var(--muted)] font-bold">
            Target: <span className="text-ink font-extrabold font-mono break-all">{url || 'None specified'}</span>
          </p>
          <div className="mt-2">
            {verdictBadge}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onReturnToOffice && (
            <button
              type="button"
              onClick={onReturnToOffice}
              className="btn btn-tab-inactive"
            >
              ← Return to Office
            </button>
          )}
          {onAnalyzeNew && (
            <button
              type="button"
              onClick={onAnalyzeNew}
              className="btn btn-primary"
            >
              + Analyze New URL
            </button>
          )}
          {onExportStix && (
            <button
              type="button"
              onClick={onExportStix}
              className="btn btn-tab-inactive"
              title="Download STIX 2.1 Threat Intelligence Bundle"
            >
              📥 STIX 2.1 JSON
            </button>
          )}
        </div>
      </div>

      {/* Sub-Tab Navigation for Deep Agent Capabilities */}
      <div className="panel-card p-2 flex items-center gap-2 flex-wrap">
        <button
          type="button"
          onClick={() => setReportSubTab('overview')}
          className={`btn ${reportSubTab === 'overview' ? 'btn-tab-active' : 'btn-tab-inactive'} text-xs`}
        >
          <BarChart3 className="w-3.5 h-3.5" />
          <span>1. Overview & 8 Specialist Findings</span>
        </button>

        <button
          type="button"
          onClick={() => setReportSubTab('debate')}
          className={`btn ${reportSubTab === 'debate' ? 'btn-tab-active' : 'btn-tab-inactive'} text-xs`}
        >
          <Scale className="w-3.5 h-3.5" />
          <span>2. Security Debate Court (Prosecutor vs Defender)</span>
        </button>

        <button
          type="button"
          onClick={() => setReportSubTab('memory')}
          className={`btn ${reportSubTab === 'memory' ? 'btn-tab-active' : 'btn-tab-inactive'} text-xs`}
        >
          <Network className="w-3.5 h-3.5" />
          <span>3. Attack History Map (Knowledge Graph)</span>
        </button>

        <button
          type="button"
          onClick={() => setReportSubTab('visual')}
          className={`btn ${reportSubTab === 'visual' ? 'btn-tab-active' : 'btn-tab-inactive'} text-xs`}
        >
          <Eye className="w-3.5 h-3.5" />
          <span>4. Visual Capture &amp; DOM Evidence Inspector</span>
        </button>
      </div>

      {/* Sub-tab 1: Overview & 8 Specialists */}
      {reportSubTab === 'overview' && (
        <div className="space-y-6">
          {/* 4 KPIs */}
          <div className="kpi-grid">
            <div className="kpi-card">
              <div className="text-xs font-bold text-[var(--muted)]">Threat Score</div>
              <div style={{ color: scoreColor }} className="text-3xl font-black mt-1">
                {completedCount > 0 || investigationData ? `${effectiveScore}` : '—'}
              </div>
              <div className="text-[11px] font-bold text-[var(--muted)] mt-1">
                0 = clean · 100 = critical threat
              </div>
            </div>

            <div className="kpi-card">
              <div className="text-xs font-bold text-[var(--muted)]">Simulated UI Relay</div>
              <div className="text-2xl font-black text-[var(--teal)] mt-1">
                {completedCount} / {totalAgents}
              </div>
              <div className="text-[11px] font-bold text-[var(--muted)] mt-1">
                Live API Status: {investigationData ? 'COMPLETE' : backendStatus.toUpperCase()}
              </div>
            </div>

            <div className="kpi-card">
              <div className="text-xs font-bold text-[var(--muted)]">IoCs Detected</div>
              <div className="text-2xl font-black text-[var(--brick)] mt-1">
                {iocs.length}
              </div>
              <div className="text-[11px] font-bold text-[var(--muted)] mt-1">
                Indicators of compromise flagged
              </div>
            </div>

            <div className="kpi-card">
              <div className="text-xs font-bold text-[var(--muted)]">Evidence Coverage</div>
              <div
                style={{ color: isInsufficient ? 'var(--brick)' : isMalicious ? 'var(--red)' : isSuspicious ? 'var(--amber)' : 'var(--teal)' }}
                className="text-xl font-black mt-1"
              >
                {eq ? `${eq.available_count}/${eq.total_signals} (${Math.round((eq.coverage_ratio || 0) * 100)}%)` : hologramStatus}
              </div>
              <div className="text-[11px] font-bold text-[var(--muted)] mt-1">
                {eq?.sufficiency ? `Sufficiency: ${eq.sufficiency}` : 'Observed sensor coverage'}
              </div>
            </div>
          </div>

          {/* Mid Grid: 8-Agent Breakdown & NEXUS Executive Summary */}
          <div className="dash-mid-grid">
            {/* Left: Progress Bars */}
            <div className="kpi-card">
              <h3 className="m-0 mb-3 text-sm font-black text-ink uppercase tracking-wider">
                8-Agent Analysis Breakdown
              </h3>
              <div className="space-y-3">
                {agents.map((agent) => {
                  const breakdownItem = investigationData?.decision_matrix?.weights_breakdown?.find(
                    (b) => b.agent_id === agent.id || (agent.shortLabel && b.agent_name.toLowerCase().includes(agent.shortLabel.toLowerCase()))
                  );
                  const isDone = agent.done || (agent.score > 0) || !!breakdownItem;
                  const pct = breakdownItem ? breakdownItem.raw_score : (isDone ? agent.score : 0);
                  const barColor = pct >= 70 ? 'var(--red)' : pct >= 40 ? 'var(--amber)' : 'var(--teal)';
                  const textColor = isDone
                    ? pct >= 70
                      ? 'var(--red)'
                      : pct >= 40
                        ? 'var(--brick)'
                        : 'var(--green)'
                    : 'var(--muted)';

                  return (
                    <div key={agent.id}>
                      <div className="flex justify-between text-xs font-black mb-1 gap-2">
                        <span className="flex items-center gap-1.5 flex-wrap">
                          <span>
                            {agent.name} — <span className="text-[var(--muted)] font-bold">{agent.role}</span>
                          </span>
                          {breakdownItem && (
                            <span className="text-[10px] text-[var(--teal)] font-mono font-bold">
                              ({breakdownItem.weight_pct}% weight)
                            </span>
                          )}
                          <ProvenanceBadge provenance={breakdownItem?.provenance || (effectiveDemoMode ? 'Simulated' : 'Unavailable')} />
                        </span>
                        <span style={{ color: textColor }}>
                          {isDone ? `${pct} / 100` : 'Pending'}
                        </span>
                      </div>
                      <div className="w-full h-2.5 rounded-full bg-[var(--cream-dark)] border border-ink overflow-hidden">
                        <div
                          style={{
                            width: `${pct}%`,
                            backgroundColor: barColor,
                            height: '100%',
                            transition: 'width 0.4s ease'
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Right: NEXUS Executive Summary & IoC Pills */}
            <div className="kpi-card flex flex-col justify-between">
              <div>
                <div className="flex items-center gap-2 mb-2">
                  <span
                    style={{
                      backgroundColor: isMalicious ? 'var(--red)' : isSuspicious ? 'var(--amber)' : 'var(--teal)'
                    }}
                    className="w-2.5 h-2.5 rounded-full inline-block"
                  />
                  <h3 className="m-0 text-sm font-black text-ink uppercase tracking-wider">
                    AMACTI Executive Summary
                  </h3>
                </div>
                <p className="m-0 text-xs sm:text-sm font-medium leading-relaxed text-ink bg-[var(--cream)] p-3 rounded-lg border border-ink/20">
                  {investigationData?.summary || summaryText || 'Analysis pending — submit a URL to generate the threat intelligence report.'}
                </p>
                {isDomainNotPresent && (
                  <div className="mt-2.5 p-2.5 rounded-lg border-2 border-ink bg-[#F0EFEA] text-[11px] font-bold text-ink">
                    🚫 <span className="uppercase">Site Not Present:</span> Host does not resolve in public DNS (`NXDOMAIN`) — no active website exists at this address.
                  </div>
                )}
                {!isDomainNotPresent && isPlaceholderSite && (
                  <div className="mt-2.5 p-2.5 rounded-lg border-2 border-ink bg-[#FFF8E6] text-[11px] font-bold text-ink">
                    🚧 <span className="uppercase">Inactive Placeholder Page:</span> Domain resolves, but currently serves a &ldquo;Coming Soon / Under Construction&rdquo; notice with no live website application.
                  </div>
                )}
              </div>

              <div className="mt-4 pt-3 border-t border-ink/20">
                <div className="text-[11px] font-black text-[var(--muted)] uppercase tracking-wider mb-2">
                  INDICATORS OF COMPROMISE ({iocs.length})
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {iocs.length > 0 ? (
                    iocs.map((ioc, idx) => (
                      <span
                        key={idx}
                        className="ioc-pill font-mono"
                        style={{
                          backgroundColor: IOC_COLORS[ioc] || 'var(--brick)',
                          color: 'var(--cream)',
                          borderColor: 'var(--ink)'
                        }}
                      >
                        #{ioc}
                      </span>
                    ))
                  ) : (
                    <span className="text-xs text-[var(--muted)] italic">
                      No Indicators of Compromise flagged.
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Decision Agent Consensus & Dynamic Weighting Matrix Card */}
          {investigationData?.decision_matrix && (
            <div className="kpi-card p-4 sm:p-5 space-y-4 bg-[var(--cream-light)] border-2 border-ink shadow-[3px_3px_0_var(--ink)]">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b-2 border-ink">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="w-3 h-3 rounded-full bg-[var(--brick)] animate-pulse" />
                    <h3 className="m-0 text-sm sm:text-base font-black text-ink uppercase tracking-wider">
                      Decision Agent Consensus & Dynamic Weighting Matrix
                    </h3>
                  </div>
                  <p className="text-xs font-semibold text-[var(--muted)] mt-1 mb-0">
                    Rule-based Decision Agent aggregates weighted scores across available sensors and requires minimum signal coverage before clearing or convicting targets.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-black px-3 py-1 rounded-full bg-[var(--navy)] text-[var(--cream)] border border-ink font-mono">
                    Aggregated Threat: {investigationData.decision_matrix.total_weighted_score}/100
                  </span>
                </div>
              </div>

              {/* Rationale Banner & Computable Score Summary */}
              {(() => {
                const exp = investigationData.score_explanation || investigationData.decision_matrix?.score_explanation || null;
                return (
                  <div className="p-3 rounded-xl bg-[var(--cream)] border border-ink/30 space-y-2">
                    <div className="text-[10px] font-black uppercase text-[var(--teal)] tracking-wider">
                      Chief Arbiter Consensus Rationale
                    </div>
                    <p className="text-xs sm:text-sm font-bold text-ink leading-relaxed m-0">
                      {investigationData.decision_matrix.arbiter_rationale}
                    </p>
                    <div className="text-[11px] font-mono text-[var(--muted)] font-extrabold pt-0.5">
                      {investigationData.decision_matrix.formula}
                    </div>
                    {exp && (
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-ink/15 text-[10px] font-mono">
                        <div className="bg-[var(--cream-light)] p-1.5 rounded border border-ink/15">
                          <span className="text-[var(--muted)] block font-bold">BASE SCORE</span>
                          <strong className="text-ink">{exp.base_score}</strong>
                        </div>
                        <div className="bg-[var(--cream-light)] p-1.5 rounded border border-ink/15">
                          <span className="text-[var(--muted)] block font-bold">SUM / CAP ({exp.cap_range})</span>
                          <strong className="text-ink">
                            {exp.raw_sum_before_cap} → {exp.capped_score}{exp.cap_applied ? ' (capped)' : ''}
                          </strong>
                        </div>
                        <div className="bg-[var(--cream-light)] p-1.5 rounded border border-ink/15">
                          <span className="text-[var(--muted)] block font-bold">ROUNDING / FINAL</span>
                          <strong className="text-ink">
                            {exp.final_score}/100 ({exp.rounding_delta >= 0 ? `+${exp.rounding_delta}` : exp.rounding_delta})
                          </strong>
                        </div>
                        <div className="bg-[var(--cream-light)] p-1.5 rounded border border-ink/15">
                          <span className="text-[var(--muted)] block font-bold">VERDICT THRESHOLD</span>
                          <strong className="text-ink">{exp.threshold_applied}</strong>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Weight Distribution Table */}
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b-2 border-ink bg-[var(--cream-dark)] text-[10px] font-black uppercase text-ink">
                      <th className="py-2 px-3">Agent / Rule ID</th>
                      <th className="py-2 px-3">Observed / Derived Value</th>
                      <th className="py-2 px-3 text-center">Provenance</th>
                      <th className="py-2 px-3 text-center">Evidence IDs</th>
                      <th className="py-2 px-3 text-center">Dynamic Weight</th>
                      <th className="py-2 px-3 text-center">Signed Delta</th>
                      <th className="py-2 px-3">Status</th>
                      <th className="py-2 px-3">Forensic Finding Summary</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-ink/15 font-semibold text-ink">
                    {investigationData.decision_matrix.weights_breakdown?.map((b) => {
                      const isCrit = b.raw_score >= 70;
                      const isElev = b.raw_score >= 40 && b.raw_score < 70;
                      const isUnavail = b.status === 'UNAVAILABLE' || b.status === 'TIMED_OUT' || b.status === 'FAILED' || b.provenance === 'Unavailable';
                      const deltaText = b.signed_delta || `+${b.weighted_points}`;
                      const evIds = Array.isArray(b.supporting_evidence_ids) && b.supporting_evidence_ids.length > 0
                        ? b.supporting_evidence_ids.join(', ')
                        : (b.evidence_id || '—');
                      return (
                        <tr key={b.agent_id} className="hover:bg-[var(--cream)] transition-colors">
                          <td className="py-2 px-3 font-black text-ink whitespace-nowrap">
                            <div>WS-{b.agent_id} {b.agent_name}</div>
                            {b.rule_id && <div className="text-[9px] font-mono text-[var(--teal)]">{b.rule_id}</div>}
                          </td>
                          <td className="py-2 px-3 text-[10px] font-mono text-ink max-w-xs">
                            {b.observed_or_derived_value || (isUnavail ? 'Unavailable' : `${b.raw_score}/100`)}
                          </td>
                          <td className="py-2 px-3 text-center">
                            <ProvenanceBadge provenance={b.provenance || (effectiveDemoMode ? 'Simulated' : 'Unavailable')} />
                          </td>
                          <td className="py-2 px-3 text-center font-mono text-[10px] text-[var(--muted)]">
                            {evIds}
                          </td>
                          <td className="py-2 px-3 text-center font-black text-[var(--teal)]">
                            {b.weight_pct}%
                          </td>
                          <td className="py-2 px-3 text-center font-black font-mono">
                            {deltaText}
                          </td>
                          <td className="py-2 px-3">
                            <span
                              className={`text-[9px] font-black px-2 py-0.5 rounded-full border border-ink ${isUnavail
                                ? 'bg-[var(--muted)] text-[var(--cream)]'
                                : isCrit
                                  ? 'bg-[var(--red)] text-[var(--cream)]'
                                  : isElev
                                    ? 'bg-[var(--amber)] text-ink'
                                    : 'bg-[var(--green)] text-[var(--cream)]'
                                }`}
                            >
                              {b.status}
                            </span>
                          </td>
                          <td className="py-2 px-3 text-[11px] font-medium text-[var(--muted)] max-w-xs truncate" title={b.evidence_summary}>
                            {b.evidence_summary}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Contradictory Signals & Agent Role Attribution */}
          {(() => {
            const contradictions = investigationData?.contradictions || investigationData?.decision_matrix?.contradictions || eq?.contradictions || [];
            const attribution = investigationData?.agent_attribution || investigationData?.decision_matrix?.agent_attribution || null;
            if (!investigationData && contradictions.length === 0 && !attribution) return null;

            return (
              <div className="kpi-card p-4 space-y-4 bg-[var(--cream-light)]">
                <div className="flex items-center justify-between pb-2 border-b border-ink/20 flex-wrap gap-2">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-[var(--brick)]" />
                    <h3 className="m-0 text-xs sm:text-sm font-black text-ink uppercase tracking-wider">
                      Contradictory Signals &amp; Agent Role Attribution
                    </h3>
                  </div>
                  <span className="text-[10px] font-mono font-bold text-[var(--muted)]">
                    {contradictions.length} conflict(s) detected
                  </span>
                </div>

                {/* Contradictions */}
                <div className="space-y-2">
                  <div className="text-[10px] font-black uppercase text-[var(--brick)] tracking-wider">
                    Contradictory Signals
                  </div>
                  {contradictions.length === 0 ? (
                    <div className="text-xs font-medium text-[var(--muted)] bg-[var(--cream)] px-3 py-2 rounded border border-ink/15">
                      No direct signal contradictions detected across active sensors.
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {contradictions.map((c) => (
                        <div key={c.contradiction_id} className="p-2.5 rounded-lg bg-[var(--cream)] border border-ink/20 text-xs space-y-1">
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <span className="font-mono text-[10px] font-black text-[var(--brick)]">{c.contradiction_id}</span>
                            {c.clean_vs_flagged && (
                              <span className="text-[9px] font-black px-2 py-0.5 rounded-full bg-[var(--amber)] text-ink border border-ink">
                                CONFLICT GATES VERDICT
                              </span>
                            )}
                          </div>
                          <div className="font-bold text-ink">{c.summary}</div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 text-[10px] font-mono">
                            <div className="bg-[var(--cream-light)] p-1.5 rounded border border-ink/10">
                              <strong>{c.signal_a?.agent_id}</strong> ({c.signal_a?.evidence_id}): {c.signal_a?.detail}
                            </div>
                            <div className="bg-[var(--cream-light)] p-1.5 rounded border border-ink/10">
                              <strong>{c.signal_b?.agent_id}</strong> ({c.signal_b?.evidence_id}): {c.signal_b?.detail}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Agent Role Attribution: Affected Score / Context Only / Had No Effect */}
                {attribution && (
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1">
                    <div className="bg-[var(--cream)] p-3 rounded-xl border border-ink/20 space-y-1.5">
                      <div className="text-[10px] font-black uppercase text-[var(--teal)]">
                        Affected Score ({attribution.affected_score?.length || 0})
                      </div>
                      {(attribution.affected_score || []).length === 0 ? (
                        <div className="text-[11px] text-[var(--muted)]">None</div>
                      ) : (
                        <ul className="m-0 pl-4 space-y-1 text-[11px] text-ink">
                          {attribution.affected_score.map((item, idx) => (
                            <li key={idx}>
                              <strong>{item.display_name}</strong> ({item.signed_delta}, {item.weight_pct}%)
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>

                    <div className="bg-[var(--cream)] p-3 rounded-xl border border-ink/20 space-y-1.5">
                      <div className="text-[10px] font-black uppercase text-[var(--navy)]">
                        Supplied Context Only ({attribution.context_only?.length || 0})
                      </div>
                      {(attribution.context_only || []).length === 0 ? (
                        <div className="text-[11px] text-[var(--muted)]">None</div>
                      ) : (
                        <ul className="m-0 pl-4 space-y-1 text-[11px] text-ink">
                          {attribution.context_only.map((item, idx) => (
                            <li key={idx}>
                              <strong>{item.display_name}</strong>: {item.reason}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>

                    <div className="bg-[var(--cream)] p-3 rounded-xl border border-ink/20 space-y-1.5">
                      <div className="text-[10px] font-black uppercase text-[var(--muted)]">
                        Had No Effect ({attribution.no_effect?.length || 0})
                      </div>
                      {(attribution.no_effect || []).length === 0 ? (
                        <div className="text-[11px] text-[var(--muted)]">None</div>
                      ) : (
                        <ul className="m-0 pl-4 space-y-1 text-[11px] text-ink">
                          {attribution.no_effect.map((item, idx) => (
                            <li key={idx}>
                              <strong>{item.display_name}</strong>: {item.reason}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })()}

          {/* Model Gateway Advisory Synthesis & Fallback Status (Phase 4) */}
          {(() => {
            const gw = investigationData?.gateway_summary;
            if (!gw) return null;
            const statusUpper = String(gw.status || 'unavailable').toUpperCase();
            const isDegraded = gw.status === 'degraded';
            const isUnavailable = gw.status === 'unavailable';
            const statusStyle = isUnavailable
              ? 'bg-[var(--crimson)] text-white border-ink'
              : isDegraded
                ? 'bg-[var(--amber)] text-ink border-ink'
                : 'bg-[var(--teal)] text-white border-ink';
            const outputsList = Array.isArray(gw.outputs_provided) ? gw.outputs_provided : [];
            return (
              <div className="kpi-card p-4 space-y-2.5 bg-[var(--cream-light)]">
                <div className="flex items-center justify-between pb-2 border-b border-ink/20 flex-wrap gap-2">
                  <div className="flex items-center gap-2">
                    <span className={`w-2.5 h-2.5 rounded-full ${isUnavailable ? 'bg-[var(--crimson)]' : isDegraded ? 'bg-[var(--amber)]' : 'bg-[var(--teal)]'}`} />
                    <h3 className="m-0 text-xs font-black text-ink uppercase tracking-wider">
                      Model Gateway Synthesis Status
                    </h3>
                    <span className={`text-[10px] font-black uppercase px-2 py-0.5 rounded border ${statusStyle}`}>
                      {statusUpper}
                    </span>
                    <ProvenanceBadge provenance={gw.provenance || 'Unavailable'} />
                  </div>
                  <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded bg-[var(--cream)] border border-ink/30 text-ink">
                    {gw.affects_verdict ? 'Affects Verdict' : 'Advisory Only (Does Not Alter Verdict)'}
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-[11px] font-mono">
                  <div className="bg-[var(--cream)] p-2.5 rounded-lg border border-ink/20">
                    <span className="text-[10px] uppercase font-bold text-[var(--muted)] block">Provider Routing</span>
                    <span className="font-black text-ink">
                      {gw.selected_provider || 'gemini'} &rarr; {gw.actual_provider || 'none'}
                    </span>
                    <span className="text-[10px] text-[var(--muted)] block">
                      {gw.model_used || 'Unavailable'}
                      {gw.latency_ms !== null && gw.latency_ms !== undefined ? ` (${Math.round(gw.latency_ms)}ms)` : ''}
                    </span>
                  </div>
                  <div className="bg-[var(--cream)] p-2.5 rounded-lg border border-ink/20">
                    <span className="text-[10px] uppercase font-bold text-[var(--muted)] block">Fallback Outcome</span>
                    <span className="font-bold text-ink">{gw.fallback_outcome || 'no_provider_succeeded'}</span>
                    {gw.advisory_verdict && (
                      <span className="text-[10px] text-[var(--muted)] block">
                        Advisory: {gw.advisory_verdict}{gw.advisory_risk_score !== null && gw.advisory_risk_score !== undefined ? ` (${gw.advisory_risk_score}/100)` : ''}
                      </span>
                    )}
                  </div>
                  <div className="bg-[var(--cream)] p-2.5 rounded-lg border border-ink/20">
                    <span className="text-[10px] uppercase font-bold text-[var(--muted)] block">Outputs Provided</span>
                    <span className="font-bold text-ink">
                      {outputsList.length > 0 ? outputsList.join(', ') : 'None (rule-based scorer only)'}
                    </span>
                  </div>
                </div>

                {gw.failure_reason && (
                  <div className="text-[11px] text-ink bg-[var(--cream)] border border-ink/30 rounded-lg px-3 py-2 font-mono">
                    <strong className="uppercase text-[10px] text-[var(--crimson)] mr-1.5">Failure Reason:</strong>
                    {gw.failure_reason}
                  </div>
                )}

                {gw.summary && (
                  <p className="m-0 text-xs text-ink leading-relaxed">
                    {gw.summary}
                  </p>
                )}
              </div>
            );
          })()}

          {/* Sensor Provenance & Telemetry Verification Summary */}
          <div className="kpi-card p-4 space-y-2.5 bg-[var(--cream-light)]">
            <div className="flex items-center justify-between pb-2 border-b border-ink/20 flex-wrap gap-2">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-[var(--teal)]" />
                <h3 className="m-0 text-xs font-black text-ink uppercase tracking-wider">
                  Sensor Provenance &amp; Evidence Verification
                </h3>
              </div>
              <span className="text-[10px] font-bold text-[var(--muted)] font-mono">
                Pipeline: {investigationData ? 'Backend Orchestrator' : 'Local Preview (No Backend Report)'}
              </span>
            </div>

            {(() => {
              const ev = investigationData?.agent_evidence || {};
              const dnsMetrics = ev.dns_infra?.raw_metrics || {};
              const domMetrics = ev.domain_intel?.raw_metrics || {};
              const repMetrics = ev.reputation?.raw_metrics || {};
              const visMetrics = ev.visual_analysis?.raw_metrics || {};
              const urlProv = ev.url_analysis?.provenance || 'Unavailable';
              const domProv = ev.domain_intel?.field_provenance?.whois || ev.domain_intel?.provenance || 'Unavailable';
              const tlsProv = ev.dns_infra?.field_provenance?.tls_handshake || ev.dns_infra?.provenance || 'Unavailable';
              const visProv = ev.visual_analysis?.provenance || 'Unavailable';
              const repProv = ev.reputation?.provenance || 'Unavailable';
              const vt = repMetrics.virustotal;

              const tiles = [
                {
                  key: '1. url_lexical',
                  value: ev.url_analysis ? `${ev.url_analysis.verdict} (${ev.url_analysis.raw_metrics?.url_length ?? '-'} chars)` : 'No URL probe',
                  prov: urlProv
                },
                {
                  key: '2. whois_domain',
                  value: domMetrics.registrar || domMetrics.whois_status || 'WHOIS Unavailable',
                  prov: domProv
                },
                {
                  key: '3. dns_tls_probe',
                  value: ev.dns_infra ? (dnsMetrics.dns_resolvable ? (dnsMetrics.tls_valid ? 'DNS Resolved • TLS OK' : 'DNS Resolved • No TLS') : 'NXDOMAIN / Failed') : 'No DNS probe',
                  prov: tlsProv
                },
                {
                  key: '4. visual_capture',
                  value: ev.visual_analysis ? (visMetrics.has_screenshot ? 'Screenshot Captured' : 'No Screenshot') : 'No capture run',
                  prov: visProv
                },
                {
                  key: '5. reputation_vt',
                  value: vt ? `VT ${vt.malicious ?? 0}/${vt.total_vendors ?? 0} Flags` : 'Feeds Unavailable',
                  prov: repProv
                }
              ];

              return (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2 font-mono text-[11px]">
                  {tiles.map((t) => (
                    <div key={t.key} className="p-2 bg-[var(--cream)] rounded border border-ink/20 space-y-1">
                      <div className="text-[9px] font-black text-[var(--muted)] uppercase">{t.key}</div>
                      <div className="font-black text-ink truncate" title={t.value}>{t.value}</div>
                      <ProvenanceBadge provenance={t.prov} />
                    </div>
                  ))}
                </div>
              );
            })()}
          </div>

          {/* 8 Agent Findings Grid */}
          <div>
            <h3 className="m-0 mb-3 text-sm font-black text-ink uppercase tracking-wider">
              Specialist Agent Forensic Findings
            </h3>
            <div className="dash-cards-grid">
              {agents.map((agent) => {
                const breakdownItem = investigationData?.decision_matrix?.weights_breakdown?.find(
                  (b) => b.agent_id === agent.id || (agent.shortLabel && b.agent_name.toLowerCase().includes(agent.shortLabel.toLowerCase()))
                );
                const finding = investigationData?.agent_findings?.[String(agent.id)] || investigationData?.agent_findings?.[agent.name];
                const isDone = agent.done || (agent.score > 0) || !!breakdownItem;
                const score = breakdownItem ? breakdownItem.raw_score : (finding?.score ?? agent.score);
                const scoreBg = !isDone
                  ? 'var(--cream-dark)'
                  : score >= 70
                    ? 'var(--red)'
                    : score >= 40
                      ? 'var(--amber)'
                      : '#4E9A51';
                const scoreTextColor = isDone ? 'var(--cream)' : 'var(--muted)';
                const findingText = breakdownItem?.evidence_summary || finding?.summary || outputs[agent.id] || (isDone ? `Agent ${agent.name} verified and found nominal baseline.` : 'Awaiting analysis handoff.');
                const rawExecStatus = breakdownItem?.collection_status || finding?.collection_status || (isDone ? 'completed' : 'pending');
                const execStatusLabel =
                  rawExecStatus === 'timed_out'
                    ? 'TIMED OUT'
                    : rawExecStatus === 'failed'
                    ? 'FAILED'
                    : rawExecStatus === 'partial'
                    ? 'PARTIAL'
                    : rawExecStatus === 'completed'
                    ? 'COMPLETED'
                    : 'PENDING';
                const execStatusClasses =
                  rawExecStatus === 'failed' || rawExecStatus === 'timed_out'
                    ? 'bg-[var(--red)] text-white border-ink'
                    : rawExecStatus === 'partial'
                    ? 'bg-[var(--amber)] text-ink border-ink'
                    : rawExecStatus === 'completed'
                    ? 'bg-[var(--teal)] text-[var(--cream)] border-ink'
                    : 'bg-[var(--cream-dark)] text-[var(--muted)] border-ink/40';
                const structSummary = breakdownItem?.structured_summary || finding?.structured_summary || null;

                return (
                  <div key={agent.id} className="kpi-card flex flex-col justify-between">
                    <div>
                      <div className="flex justify-between items-center mb-1.5">
                        <div className="flex items-center gap-1.5">
                          <span className="w-5 h-5 rounded bg-[var(--navy)] text-[var(--cream)] inline-flex items-center justify-center text-[11px] font-black">
                            {agent.badge || '!'}
                          </span>
                          <span className="text-xs font-black text-ink">{agent.name}</span>
                        </div>
                        <span
                          style={{ backgroundColor: scoreBg, color: scoreTextColor }}
                          className="text-[10px] font-black px-2 py-0.5 rounded-full border border-ink"
                        >
                          {isDone ? `Score: ${score}/100` : 'Waiting'}
                        </span>
                      </div>
                      <div className="text-[11px] font-bold text-[var(--brick)] mb-2 flex items-center justify-between">
                        <span>{agent.role}</span>
                        {breakdownItem && (
                          <span className="text-[10px] text-[var(--teal)] font-mono font-bold">
                            Weight: {breakdownItem.weight_pct}%
                          </span>
                        )}
                      </div>
                      {structSummary ? (
                        <div className="text-[11px] leading-snug text-ink bg-[var(--cream)] p-2.5 rounded border border-ink/10 space-y-1">
                          <div><strong>Checked:</strong> {structSummary.checked}</div>
                          <div><strong>Tool/Source:</strong> <span className="font-mono text-[10px]">{structSummary.tool_or_source}</span></div>
                          <div><strong>Found:</strong> {structSummary.found}</div>
                          {Array.isArray(structSummary.linked_evidence_ids) && structSummary.linked_evidence_ids.length > 0 && (
                            <div className="font-mono text-[10px] text-ink/80 truncate">
                              <strong>Evidence IDs:</strong> {structSummary.linked_evidence_ids.join(', ')}
                            </div>
                          )}
                          <div><strong>Risk effect:</strong> {structSummary.risk_implication}</div>
                          <div>
                            <strong>Could not verify:</strong>{' '}
                            {Array.isArray(structSummary.could_not_verify) && structSummary.could_not_verify.length > 0
                              ? structSummary.could_not_verify.join(', ')
                              : 'None'}
                          </div>
                        </div>
                      ) : (
                        <p className="m-0 text-xs font-medium leading-relaxed text-ink bg-[var(--cream)] p-2.5 rounded border border-ink/10">
                          {findingText}
                        </p>
                      )}
                    </div>

                    <div className="mt-3 pt-2 border-t border-ink/20 space-y-1.5 text-[10px] text-[var(--muted)] font-bold">
                      <div className="flex justify-between items-center gap-2">
                        <span className={`px-2 py-0.5 rounded-full border text-[9px] font-black uppercase ${execStatusClasses}`}>
                          STATE: {execStatusLabel}
                        </span>
                        <ProvenanceBadge provenance={breakdownItem?.provenance || finding?.provenance || (effectiveDemoMode ? 'Simulated' : 'Unavailable')} />
                      </div>
                      {(breakdownItem?.evidence_id || finding?.evidence_id || breakdownItem?.source || finding?.source) && (
                        <div className="font-mono text-[9px] text-ink/80 bg-[var(--cream-dark)]/60 rounded px-2 py-1 space-y-0.5 border border-ink/10">
                          {(breakdownItem?.evidence_id || finding?.evidence_id) && (
                            <div className="truncate">ID: {breakdownItem?.evidence_id || finding?.evidence_id}</div>
                          )}
                          {(breakdownItem?.source || finding?.source) && (
                            <div className="truncate">
                              SRC: {breakdownItem?.source || finding?.source}
                            </div>
                          )}
                          {(breakdownItem?.source_ref || finding?.source_ref) && (
                            <div className="truncate text-[var(--brick)] font-black">
                              FIXTURE/REPLAY: {breakdownItem?.source_ref || finding?.source_ref}
                            </div>
                          )}
                          {(breakdownItem?.collected_at || finding?.collected_at) && (
                            <div className="truncate text-[var(--muted)]">
                              TS: {breakdownItem?.collected_at || finding?.collected_at}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Sub-tab 2: Discuss Agents (Tribunal) */}
      {reportSubTab === 'debate' && (
        <DebateViewer
          debateTurns={investigationData?.debate_turns || []}
          consensusVerdict={investigationData?.debate_consensus || (isMalicious ? 'CONFIRMED MALICIOUS PHISHING' : isSuspicious ? 'SUSPICIOUS / GHOST DOMAIN' : 'CONFIRMED BENIGN')}
          targetUrl={url}
          threatScore={effectiveScore}
          demoMode={effectiveDemoMode}
          debateProvenance={investigationData?.provenance_summary?.debate_verification || null}
        />
      )}

      {/* Sub-tab 3: Memory Agent (Knowledge Graph) */}
      {reportSubTab === 'memory' && (
        <MemoryGraphViewer
          threatGraph={investigationData?.threat_graph || null}
          targetUrl={url}
          demoMode={effectiveDemoMode}
        />
      )}

      {/* Sub-tab 4: Visual Agent (DOM & Brand Spoof) */}
      {reportSubTab === 'visual' && (
        <VisualPreview
          visualEvidence={investigationData?.agent_evidence?.['visual_analysis'] || investigationData?.agent_evidence?.['visual_inspection'] || null}
          targetUrl={url}
          screenshotDataUri={investigationData?.screenshot_data_uri || null}
          domData={investigationData?.dom_data || null}
          demoMode={Boolean(investigationData?.demo_mode)}
        />
      )}
    </section>
  );
}
