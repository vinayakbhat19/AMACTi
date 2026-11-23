import React from 'react';
import { Loader2, CheckCircle2, Shield, Eye, Brain, Scale, Cpu, Search, Terminal } from 'lucide-react';

const AGENT_STEPS = [
  { id: 'url_analysis', name: 'URL Analysis', icon: Search },
  { id: 'domain_intel', name: 'Domain Intel', icon: Shield },
  { id: 'reputation', name: 'Reputation Feeds', icon: Cpu },
  { id: 'dns_infra', name: 'DNS & Network', icon: Terminal },
  { id: 'threat_intel', name: 'MITRE ATT&CK', icon: Shield },
  { id: 'visual_analysis', name: 'Visual Brand (★)', icon: Eye, novel: true },
  { id: 'episodic_memory', name: 'Episodic Graph (★)', icon: Brain, novel: true },
  { id: 'debate_verification', name: 'Debate Tribunal (★)', icon: Scale, novel: true },
  { id: 'risk_analysis', name: 'Risk Correlator', icon: Cpu }
];

export default function LiveInvestigation({ progress, currentStep, agentLogs }) {
  return (
    <div className="bg-surface border border-borderSubtle rounded-2xl p-6 shadow-xl mt-6 animate-fadeIn">
      {/* Header & Progress Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5">
        <div>
          <div className="flex items-center gap-2">
            <Loader2 className="w-4 h-4 text-blue-400 animate-spin" />
            <h3 className="font-display font-semibold text-white text-base">
              Investigation in Progress...
            </h3>
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Current Phase: <span className="font-mono text-blue-400 font-semibold">{currentStep || 'DISPATCHING_AGENTS'}</span>
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="w-36 sm:w-48 h-2 bg-background rounded-full overflow-hidden border border-borderSubtle">
            <div
              className="h-full bg-gradient-to-r from-blue-500 via-emerald-400 to-pink-500 transition-all duration-300"
              style={{ width: `${progress}%` }}
            ></div>
          </div>
          <span className="font-mono text-xs font-semibold text-white">{progress}%</span>
        </div>
      </div>

      {/* Agent Workflow Grid */}
      <div className="grid grid-cols-3 sm:grid-cols-5 md:grid-cols-9 gap-2 mb-6">
        {AGENT_STEPS.map((agent, i) => {
          const Icon = agent.icon;
          const isDone = progress >= ((i + 1) * 11);
          const isCurrent = !isDone && progress >= (i * 11);

          return (
            <div
              key={agent.id}
              className={`p-2.5 rounded-xl border flex flex-col items-center text-center transition ${
                isDone
                  ? 'bg-blue-500/10 border-blue-500/30 text-blue-400'
                  : isCurrent
                  ? 'bg-blue-600/20 border-blue-400 text-white animate-pulse'
                  : 'bg-background/40 border-borderSubtle text-slate-500'
              }`}
            >
              <div className="relative mb-1">
                <Icon className="w-4 h-4" />
                {isDone && (
                  <CheckCircle2 className="w-2.5 h-2.5 text-emerald-400 absolute -top-1 -right-1 bg-surface rounded-full" />
                )}
              </div>
              <span className="text-[10px] font-medium leading-tight truncate w-full">
                {agent.name}
              </span>
              {agent.novel && (
                <span className="text-[8px] text-pink-400 font-mono mt-0.5 font-bold">★ NOVEL</span>
              )}
            </div>
          );
        })}
      </div>

      {/* Real-time Streaming Terminal */}
      <div className="bg-background rounded-xl p-4 border border-borderSubtle font-mono text-xs text-slate-300 max-h-48 overflow-y-auto">
        <div className="flex items-center justify-between pb-2 mb-2 border-b border-borderSubtle/60 text-slate-400 text-[10px]">
          <span>LIVE AGENT TELEMETRY LOG</span>
          <span className="flex items-center gap-1.5 text-emerald-400">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping"></span>
            ACTIVE STREAM
          </span>
        </div>
        <div className="space-y-1">
          {agentLogs.length === 0 ? (
            <div className="text-slate-500 italic">Initializing multi-agent graph state machine...</div>
          ) : (
            agentLogs.map((log, idx) => (
              <div key={idx} className="leading-relaxed flex items-start gap-2">
                <span className="text-blue-500 shrink-0">›</span>
                <span className={log.includes('MALICIOUS') ? 'text-rose-400 font-semibold' : log.includes('BENIGN') ? 'text-emerald-400' : 'text-slate-300'}>
                  {log}
                </span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
