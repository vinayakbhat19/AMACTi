import React, { useState } from 'react';
import { Shield, ChevronDown, ChevronUp, Cpu, Activity, Clock, Filter, Copy, Check, Terminal } from 'lucide-react';

export default function EvidenceCards({ agentEvidence }) {
  if (!agentEvidence) return null;

  const [expandedAgent, setExpandedAgent] = useState(null);
  const [filterWave, setFilterWave] = useState('ALL');
  const [copiedAgent, setCopiedAgent] = useState(null);

  const toggleExpand = (agentId) => {
    setExpandedAgent(expandedAgent === agentId ? null : agentId);
  };

  const handleCopyMetrics = (agentId, data) => {
    navigator.clipboard.writeText(JSON.stringify(data, null, 2));
    setCopiedAgent(agentId);
    setTimeout(() => setCopiedAgent(null), 2000);
  };

  const getVerdictTheme = (verdict) => {
    if (verdict === 'MALICIOUS') {
      return {
        badge: 'bg-rose-500/15 border-rose-500/30 text-rose-300 font-bold',
        bar: 'bg-rose-500',
        dot: 'bg-rose-400'
      };
    } else if (verdict === 'SUSPICIOUS') {
      return {
        badge: 'bg-amber-500/15 border-amber-500/30 text-amber-300 font-bold',
        bar: 'bg-amber-500',
        dot: 'bg-amber-400'
      };
    }
    return {
      badge: 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300 font-bold',
      bar: 'bg-emerald-500',
      dot: 'bg-emerald-400'
    };
  };

  const entries = Object.entries(agentEvidence);

  const filteredEntries = entries.filter(([agentId]) => {
    if (filterWave === 'ALL') return true;
    if (filterWave === 'WAVE1') {
      return ['url_analysis', 'domain_intel', 'reputation', 'dns_infra', 'threat_intel'].includes(agentId);
    }
    if (filterWave === 'NOVEL') {
      return ['visual_analysis', 'episodic_memory', 'debate_verification'].includes(agentId);
    }
    if (filterWave === 'SYNTHESIS') {
      return ['risk_analysis'].includes(agentId);
    }
    return true;
  });

  return (
    <div className="bg-surface border border-borderSubtle rounded-2xl p-6 shadow-subtle relative overflow-hidden">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6 pb-4 border-b border-borderSubtle">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-base font-display font-bold text-white tracking-tight">
              Multi-Agent Telemetry & Heuristic Matrix
            </h3>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-sky-500/10 border border-sky-500/30 text-sky-400 font-semibold">
              9 Specialized Agents
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-0.5">
            Individual risk scores, specific heuristic findings, and raw telemetry extracted by each specialized agent.
          </p>
        </div>

        {/* Filter Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto text-xs font-mono">
          <button
            onClick={() => setFilterWave('ALL')}
            className={`px-2.5 py-1 rounded-lg border transition ${
              filterWave === 'ALL'
                ? 'bg-sky-500/20 border-sky-500/40 text-sky-200 font-bold'
                : 'bg-surface2 border-borderSubtle text-slate-400 hover:text-white'
            }`}
          >
            All (9)
          </button>
          <button
            onClick={() => setFilterWave('WAVE1')}
            className={`px-2.5 py-1 rounded-lg border transition ${
              filterWave === 'WAVE1'
                ? 'bg-sky-500/20 border-sky-500/40 text-sky-200 font-bold'
                : 'bg-surface2 border-borderSubtle text-slate-400 hover:text-white'
            }`}
          >
            Wave 1: Parallel (5)
          </button>
          <button
            onClick={() => setFilterWave('NOVEL')}
            className={`px-2.5 py-1 rounded-lg border transition ${
              filterWave === 'NOVEL'
                ? 'bg-purple-500/20 border-purple-500/40 text-purple-200 font-bold'
                : 'bg-surface2 border-borderSubtle text-slate-400 hover:text-white'
            }`}
          >
            ★ Novel AI (3)
          </button>
          <button
            onClick={() => setFilterWave('SYNTHESIS')}
            className={`px-2.5 py-1 rounded-lg border transition ${
              filterWave === 'SYNTHESIS'
                ? 'bg-amber-500/20 border-amber-500/40 text-amber-200 font-bold'
                : 'bg-surface2 border-borderSubtle text-slate-400 hover:text-white'
            }`}
          >
            Synthesis (1)
          </button>
        </div>
      </div>

      {/* Grid of Agent Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filteredEntries.map(([agentId, ev]) => {
          const isExpanded = expandedAgent === agentId;
          const riskPercent = Math.round(ev.risk_score * 100);
          const theme = getVerdictTheme(ev.verdict);
          const isNovel = ['visual_analysis', 'episodic_memory', 'debate_verification'].includes(agentId);

          return (
            <div
              key={agentId}
              className={`bg-background/90 rounded-xl border p-4.5 flex flex-col justify-between transition-all duration-200 ${
                isNovel
                  ? 'border-purple-500/30 hover:border-purple-400/60'
                  : 'border-surfaceBorder hover:border-sky-500/40'
              }`}
            >
              <div>
                {/* Agent Header */}
                <div className="flex items-start justify-between gap-2 mb-3">
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span className="font-display font-bold text-white text-xs tracking-tight">
                        {ev.agent_name}
                      </span>
                      {isNovel && (
                        <span className="text-[8px] font-mono uppercase bg-purple-500/20 text-purple-300 px-1 rounded font-bold">
                          ★ Novel
                        </span>
                      )}
                    </div>
                    <span className="text-[10px] font-mono text-slate-500">
                      ID: {agentId}
                    </span>
                  </div>

                  <span className={`text-[10px] font-mono px-2 py-0.5 rounded-full border uppercase shrink-0 ${theme.badge}`}>
                    {ev.verdict}
                  </span>
                </div>

                {/* Risk Contribution Bar */}
                <div className="space-y-1 mb-3 bg-surface/50 p-2.5 rounded-lg border border-borderSubtle">
                  <div className="flex justify-between text-[10px] font-mono text-slate-400">
                    <span>Risk Impact</span>
                    <span className="font-bold text-white tabular-nums">{riskPercent}/100</span>
                  </div>
                  <div className="w-full h-1.5 bg-background rounded-full overflow-hidden border border-borderSubtle">
                    <div
                      className={`h-full rounded-full ${theme.bar} transition-all duration-500`}
                      style={{ width: `${riskPercent}%` }}
                    ></div>
                  </div>
                </div>

                {/* Findings Bullet Points */}
                <div className="space-y-1.5 mb-3">
                  <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400 font-semibold block">
                    Forensic Indicators:
                  </span>
                  <ul className="space-y-1.5">
                    {ev.findings?.slice(0, isExpanded ? 15 : 2).map((finding, idx) => (
                      <li key={idx} className="text-xs text-slate-300 leading-snug flex items-start gap-2">
                        <span className="text-sky-400 shrink-0 mt-0.5 text-[10px]">▸</span>
                        <span className="break-words">{finding}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              {/* Card Footer */}
              <div className="pt-2.5 border-t border-borderSubtle flex items-center justify-between text-[10px] font-mono text-slate-400">
                <span className="flex items-center gap-1">
                  <Clock className="w-3 h-3 text-slate-500" />
                  {ev.execution_time_ms} ms
                </span>

                <div className="flex items-center gap-2">
                  {ev.raw_metrics && (
                    <button
                      type="button"
                      onClick={() => handleCopyMetrics(agentId, ev.raw_metrics)}
                      className="text-slate-400 hover:text-white flex items-center gap-1 transition"
                      title="Copy raw metrics JSON"
                    >
                      {copiedAgent === agentId ? (
                        <Check className="w-3 h-3 text-emerald-400" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => toggleExpand(agentId)}
                    className="text-sky-400 hover:text-sky-300 font-semibold flex items-center gap-0.5 transition"
                  >
                    <span>{isExpanded ? 'Less' : 'Details'}</span>
                    {isExpanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                  </button>
                </div>
              </div>

              {/* Raw JSON metrics expandable block */}
              {isExpanded && ev.raw_metrics && (
                <div className="mt-3 p-3 bg-surface rounded-xl border border-borderSubtle text-[10px] font-mono text-slate-300 overflow-x-auto max-h-48 selection:bg-sky-500/30">
                  <pre>{JSON.stringify(ev.raw_metrics, null, 2)}</pre>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
