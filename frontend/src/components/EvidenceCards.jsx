import React, { useState } from 'react';
import { Shield, ChevronDown, ChevronUp, Cpu, Activity, Clock } from 'lucide-react';

export default function EvidenceCards({ agentEvidence }) {
  if (!agentEvidence) return null;

  const [expandedAgent, setExpandedAgent] = useState(null);

  const toggleExpand = (agentId) => {
    setExpandedAgent(expandedAgent === agentId ? null : agentId);
  };

  const getVerdictBadge = (verdict) => {
    if (verdict === 'MALICIOUS') {
      return 'bg-rose-500/10 border-rose-500/30 text-rose-400';
    } else if (verdict === 'SUSPICIOUS') {
      return 'bg-amber-500/10 border-amber-500/30 text-amber-400';
    }
    return 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400';
  };

  return (
    <div className="bg-surface border border-borderSubtle rounded-2xl p-6 shadow-xl mb-6">
      <div className="flex items-center justify-between mb-5">
        <div>
          <h3 className="text-base font-display font-bold text-white">
            Multi-Agent Evidence Telemetry (9 Agents)
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Individual risk scores, specific heuristic findings, and raw telemetry extracted by each specialized agent.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {Object.entries(agentEvidence).map(([agentId, ev]) => {
          const isExpanded = expandedAgent === agentId;
          const riskPercent = Math.round(ev.risk_score * 100);

          return (
            <div
              key={agentId}
              className="bg-background rounded-xl border border-borderSubtle p-4 flex flex-col justify-between hover:border-blue-500/40 transition"
            >
              <div>
                <div className="flex items-start justify-between gap-2 mb-2">
                  <span className="font-display font-semibold text-white text-xs leading-tight">
                    {ev.agent_name}
                  </span>
                  <span className={`text-[10px] font-mono px-2 py-0.5 rounded-full border font-bold uppercase shrink-0 ${getVerdictBadge(ev.verdict)}`}>
                    {ev.verdict}
                  </span>
                </div>

                {/* Risk Bar */}
                <div className="space-y-1 mb-3">
                  <div className="flex justify-between text-[10px] font-mono text-slate-400">
                    <span>Risk Contribution:</span>
                    <span className="font-bold text-white">{riskPercent}/100</span>
                  </div>
                  <div className="w-full h-1.5 bg-surface rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        riskPercent >= 70 ? 'bg-rose-500' : riskPercent >= 35 ? 'bg-amber-500' : 'bg-emerald-500'
                      }`}
                      style={{ width: `${riskPercent}%` }}
                    ></div>
                  </div>
                </div>

                {/* Findings List */}
                <ul className="space-y-1.5 mb-3">
                  {ev.findings?.slice(0, isExpanded ? 10 : 2).map((finding, idx) => (
                    <li key={idx} className="text-xs text-slate-300 leading-snug flex items-start gap-1.5">
                      <span className="text-blue-400 shrink-0 mt-0.5">▪</span>
                      <span>{finding}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Footer with execution time and expand */}
              <div className="pt-2 border-t border-borderSubtle/60 flex items-center justify-between text-[10px] font-mono text-slate-400">
                <span className="flex items-center gap-1">
                  <Clock className="w-3 h-3 text-slate-500" />
                  {ev.execution_time_ms} ms
                </span>

                <button
                  type="button"
                  onClick={() => toggleExpand(agentId)}
                  className="text-blue-400 hover:text-blue-300 flex items-center gap-0.5"
                >
                  <span>{isExpanded ? 'Less' : 'Details'}</span>
                  {isExpanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                </button>
              </div>

              {/* Raw Metrics JSON Drawer */}
              {isExpanded && ev.raw_metrics && (
                <div className="mt-3 p-2.5 bg-surface rounded-lg border border-borderSubtle text-[10px] font-mono text-slate-300 overflow-x-auto max-h-36">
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
