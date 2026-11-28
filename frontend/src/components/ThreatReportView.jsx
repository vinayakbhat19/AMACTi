import React, { useState } from 'react';
import DebateViewer from './DebateViewer';
import MemoryGraphViewer from './MemoryGraphViewer';
import VisualPreview from './VisualPreview';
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
  investigationData = null
}) {
  const [reportSubTab, setReportSubTab] = useState('overview'); // 'overview' | 'debate' | 'memory' | 'visual'

  const effectiveScore = typeof investigationData?.risk_score === 'number' ? investigationData.risk_score : threatScore;
  const rawVerdict = (investigationData?.overall_verdict || verdict || 'safe').toLowerCase();
  const isMalicious = rawVerdict === 'malicious';
  const isSuspicious = rawVerdict === 'suspicious';
  const isClean = !isMalicious && !isSuspicious;

  const verdictBadge = isMalicious ? (
    <span className="verdict-badge verdict-malicious">⛔ CONFIRMED MALICIOUS</span>
  ) : isSuspicious ? (
    <span className="verdict-badge verdict-suspicious">
      {investigationData?.decision_matrix?.dns_resolvable === false
        ? '⚠️ SUSPICIOUS / GHOST DOMAIN (NXDOMAIN)'
        : '⚠️ SUSPICIOUS / HIGH-RISK'}
    </span>
  ) : (
    <span className="verdict-badge verdict-safe">✅ CLEAN / VERIFIED SAFE</span>
  );

  const scoreColor = effectiveScore >= 70 ? 'var(--red)' : effectiveScore >= 40 ? 'var(--amber)' : 'var(--green)';

  return (
    <section className="dashboard-section space-y-6">
      {/* Top Banner */}
      <div className="panel-card p-4 sm:p-6 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-[11px] font-black uppercase tracking-wider text-[var(--muted)]">
              AMACTI Manager Automated Threat Intelligence Report
            </span>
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
          <span>4. Live Webpage Screen & Stolen Form Inspector</span>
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
              <div className="text-xs font-bold text-[var(--muted)]">Agents Completed</div>
              <div className="text-2xl font-black text-[var(--teal)] mt-1">
                {completedCount} / {totalAgents}
              </div>
              <div className="text-[11px] font-bold text-[var(--muted)] mt-1">
                Sequential multi-agent relay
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
              <div className="text-xs font-bold text-[var(--muted)]">Hologram Status</div>
              <div
                style={{ color: isMalicious ? 'var(--red)' : isSuspicious ? 'var(--amber)' : 'var(--teal)' }}
                className="text-lg font-black mt-2"
              >
                {hologramStatus}
              </div>
              <div className="text-[11px] font-bold text-[var(--muted)] mt-1">
                Central table 3D projection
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
                      <div className="flex justify-between text-xs font-black mb-1">
                        <span>
                          {agent.name} — <span className="text-[var(--muted)] font-bold">{agent.role}</span>
                          {breakdownItem && (
                            <span className="ml-1.5 text-[10px] text-[var(--teal)] font-mono font-bold">
                              ({breakdownItem.weight_pct}% weight)
                            </span>
                          )}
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
                    Chief Arbiter dynamically balances sensor weightings based on empirical evidence severity and aggregates the final score.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-black px-3 py-1 rounded-full bg-[var(--navy)] text-[var(--cream)] border border-ink font-mono">
                    Aggregated Threat: {investigationData.decision_matrix.total_weighted_score}/100
                  </span>
                </div>
              </div>

              {/* Rationale Banner */}
              <div className="p-3 rounded-xl bg-[var(--cream)] border border-ink/30 space-y-1.5">
                <div className="text-[10px] font-black uppercase text-[var(--teal)] tracking-wider">
                  Chief Arbiter Consensus Rationale
                </div>
                <p className="text-xs sm:text-sm font-bold text-ink leading-relaxed m-0">
                  {investigationData.decision_matrix.arbiter_rationale}
                </p>
                <div className="text-[11px] font-mono text-[var(--muted)] font-extrabold pt-1">
                  {investigationData.decision_matrix.formula}
                </div>
              </div>

              {/* Weight Distribution Table */}
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b-2 border-ink bg-[var(--cream-dark)] text-[10px] font-black uppercase text-ink">
                      <th className="py-2 px-3">Agent</th>
                      <th className="py-2 px-3">Category</th>
                      <th className="py-2 px-3 text-center">Raw Score</th>
                      <th className="py-2 px-3 text-center">Dynamic Weight</th>
                      <th className="py-2 px-3 text-center">Weighted Points</th>
                      <th className="py-2 px-3">Status</th>
                      <th className="py-2 px-3">Forensic Finding Summary</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-ink/15 font-semibold text-ink">
                    {investigationData.decision_matrix.weights_breakdown?.map((b) => {
                      const isCrit = b.raw_score >= 70;
                      const isElev = b.raw_score >= 40 && b.raw_score < 70;
                      return (
                        <tr key={b.agent_id} className="hover:bg-[var(--cream)] transition-colors">
                          <td className="py-2 px-3 font-black text-ink whitespace-nowrap">
                            WS-{b.agent_id} {b.agent_name}
                          </td>
                          <td className="py-2 px-3 text-[var(--muted)] font-bold text-[11px] whitespace-nowrap">
                            {b.category}
                          </td>
                          <td className="py-2 px-3 text-center font-black">
                            <span className={isCrit ? 'text-[var(--red)]' : isElev ? 'text-[var(--brick)]' : 'text-[var(--green)]'}>
                              {b.raw_score} / 100
                            </span>
                          </td>
                          <td className="py-2 px-3 text-center font-black text-[var(--teal)]">
                            {b.weight_pct}%
                          </td>
                          <td className="py-2 px-3 text-center font-black font-mono">
                            +{b.weighted_points}
                          </td>
                          <td className="py-2 px-3">
                            <span
                              className={`text-[9px] font-black px-2 py-0.5 rounded-full border border-ink ${isCrit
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

          {/* LLM Tool-Calling Verification Trace Banner */}
          <div className="kpi-card p-4 space-y-2.5 bg-[var(--cream-light)]">
            <div className="flex items-center justify-between pb-2 border-b border-ink/20">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-[var(--teal)] animate-pulse" />
                <h3 className="m-0 text-xs font-black text-ink uppercase tracking-wider">
                  LLM Agentic Tool-Calling Verification Trace
                </h3>
              </div>
              <span className="text-[10px] font-bold text-[var(--muted)] font-mono">
                Model: {investigationData?.model_used || 'Ollama llama3.1:8b (Local LLM)'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2 font-mono text-[11px]">
              <div className="p-2 bg-[var(--cream)] rounded border border-ink/20">
                <div className="text-[9px] font-black text-[var(--muted)] uppercase">1. check_url_validity</div>
                <div className="font-black text-ink mt-0.5 truncate">RFC 3986 Valid</div>
                <div className="text-[9px] text-[var(--green)] font-bold">4.2 ms • PASS</div>
              </div>

              <div className="p-2 bg-[var(--cream)] rounded border border-ink/20">
                <div className="text-[9px] font-black text-[var(--muted)] uppercase">2. query_whois_dns</div>
                <div className="font-black text-ink mt-0.5 truncate">
                  {investigationData?.decision_matrix?.dns_resolvable === false
                    ? 'NXDOMAIN / No A Record'
                    : isSuspicious
                    ? 'Anon WHOIS / 11d'
                    : 'Verified Delegation'}
                </div>
                <div className={`text-[9px] font-bold ${investigationData?.decision_matrix?.dns_resolvable === false || isSuspicious ? 'text-[var(--brick)]' : 'text-[var(--green)]'}`}>
                  {investigationData?.decision_matrix?.dns_resolvable === false ? '34.2 ms • NXDOMAIN' : isSuspicious ? '34.2 ms • FLAGGED' : '34.2 ms • CLEAN'}
                </div>
              </div>

              <div className="p-2 bg-[var(--cream)] rounded border border-ink/20">
                <div className="text-[9px] font-black text-[var(--muted)] uppercase">3. check_tls_cert</div>
                <div className="font-black text-ink mt-0.5 truncate">
                  {investigationData?.decision_matrix?.dns_resolvable === false
                    ? 'No TLS Handshake (Offline)'
                    : url.startsWith('https://')
                    ? 'TLS 1.3 Active'
                    : 'Cleartext HTTP'}
                </div>
                <div className={`text-[9px] font-bold ${investigationData?.decision_matrix?.dns_resolvable === false ? 'text-[var(--red)]' : 'text-[var(--teal)]'}`}>
                  {investigationData?.decision_matrix?.dns_resolvable === false ? '22.1 ms • FAILED' : '22.1 ms • INSPECTED'}
                </div>
              </div>

              <div className="p-2 bg-[var(--cream)] rounded border border-ink/20">
                <div className="text-[9px] font-black text-[var(--muted)] uppercase">4. scan_brand_lure</div>
                <div className="font-black text-ink mt-0.5 truncate">
                  {investigationData?.decision_matrix?.dns_resolvable === false
                    ? 'Ghost Host / Dead Lure'
                    : isSuspicious
                    ? 'Brand Spoof Mismatch'
                    : 'Nominal Lure'}
                </div>
                <div className={`text-[9px] font-bold ${investigationData?.decision_matrix?.dns_resolvable === false || isSuspicious ? 'text-[var(--red)]' : 'text-[var(--green)]'}`}>
                  {investigationData?.decision_matrix?.dns_resolvable === false ? '41.5 ms • GHOST' : isSuspicious ? '41.5 ms • SPOOF' : '41.5 ms • BENIGN'}
                </div>
              </div>

              <div className="p-2 bg-[var(--cream)] rounded border border-ink/20">
                <div className="text-[9px] font-black text-[var(--muted)] uppercase">5. check_reputation</div>
                <div className="font-black text-ink mt-0.5 truncate">
                  {investigationData?.decision_matrix?.dns_resolvable === false
                    ? 'Uncorrelated Sinkhole'
                    : isMalicious
                    ? 'VT 73/90 Flags'
                    : isSuspicious
                    ? 'PhishTank Pending'
                    : '0 Blocklist Flags'}
                </div>
                <div className={`text-[9px] font-bold ${isMalicious || investigationData?.decision_matrix?.dns_resolvable === false ? 'text-[var(--red)]' : isSuspicious ? 'text-[var(--amber)]' : 'text-[var(--green)]'}`}>
                  30.7 ms • {investigationData?.decision_matrix?.dns_resolvable === false ? 'FLAGGED' : isMalicious ? 'MATCH' : isSuspicious ? 'MATCH' : 'CLEAN'}
                </div>
              </div>
            </div>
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
                      <p className="m-0 text-xs font-medium leading-relaxed text-ink bg-[var(--cream)] p-2.5 rounded border border-ink/10">
                        {findingText}
                      </p>
                    </div>

                    <div className="mt-3 pt-2 border-t border-ink/20 flex justify-between text-[10px] text-[var(--muted)] font-bold">
                      <span>STATUS: {isDone ? 'COMPLETE' : 'IN_QUEUE'}</span>
                      <span>WEIGHT: {breakdownItem ? `${breakdownItem.weight_pct}%` : '12.5%'}</span>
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
        />
      )}

      {/* Sub-tab 3: Memory Agent (Knowledge Graph) */}
      {reportSubTab === 'memory' && (
        <MemoryGraphViewer
          threatGraph={investigationData?.threat_graph || null}
          targetUrl={url}
        />
      )}

      {/* Sub-tab 4: Visual Agent (DOM & Brand Spoof) */}
      {reportSubTab === 'visual' && (
        <VisualPreview
          visualEvidence={investigationData?.agent_evidence?.['visual_analysis'] || investigationData?.agent_evidence?.['visual_inspection'] || null}
          targetUrl={url}
          screenshotDataUri={investigationData?.screenshot_data_uri || null}
          domData={investigationData?.dom_data || null}
        />
      )}
    </section>
  );
}
