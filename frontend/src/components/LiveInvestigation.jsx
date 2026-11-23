import React, { useRef, useEffect } from 'react';
import { Loader2, CheckCircle2, Shield, Eye, Brain, Scale, Cpu, Search, Terminal, Activity, ArrowRight, Zap } from 'lucide-react';

const AGENT_STEPS = [
  { id: 'url_analysis', name: 'Lexical & Entropy', wave: 'Wave 1', icon: Search },
  { id: 'domain_intel', name: 'Domain WHOIS', wave: 'Wave 1', icon: Shield },
  { id: 'reputation', name: 'Vendor Feeds', wave: 'Wave 1', icon: Cpu },
  { id: 'dns_infra', name: 'DNS & Network', wave: 'Wave 1', icon: Terminal },
  { id: 'threat_intel', name: 'MITRE ATT&CK', wave: 'Wave 1', icon: Shield },
  { id: 'visual_analysis', name: 'Visual Spoofing', wave: 'Wave 2', icon: Eye, novel: true },
  { id: 'episodic_memory', name: 'Graph Recall', wave: 'Wave 3', icon: Brain, novel: true },
  { id: 'debate_verification', name: 'Debate Tribunal', wave: 'Wave 4', icon: Scale, novel: true },
  { id: 'risk_analysis', name: 'ML Risk Classifier', wave: 'Wave 4', icon: Cpu }
];

export default function LiveInvestigation({ progress, currentStep, agentLogs }) {
  const terminalEndRef = useRef(null);

  useEffect(() => {
    terminalEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [agentLogs]);

  return (
    <div className="bg-surface border border-borderSubtle rounded-2xl p-6 shadow-subtle animate-fade-in relative overflow-hidden">
      {/* Background ambient pulse */}
      <div className="absolute top-0 right-0 w-96 h-96 bg-sky-500/5 rounded-full blur-3xl pointer-events-none"></div>

      {/* Header & Global Progress */}
      <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="relative flex h-3 w-3">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-sky-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-3 w-3 bg-sky-500"></span>
            </div>
            <h3 className="font-display font-bold text-white text-base tracking-tight">
              Multi-Agent Investigation in Progress
            </h3>
            <span className="text-[10px] font-mono uppercase bg-sky-500/10 border border-sky-500/30 text-sky-400 px-2 py-0.5 rounded-full font-semibold">
              Live WebSocket Stream
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Current Phase: <span className="font-mono text-sky-400 font-semibold">{currentStep || 'DISPATCHING_AGENTS'}</span>
          </p>
        </div>

        {/* Progress bar */}
        <div className="flex items-center gap-3">
          <div className="w-48 sm:w-64 h-2.5 bg-background rounded-full overflow-hidden border border-borderSubtle">
            <div
              className="h-full bg-gradient-to-r from-sky-500 via-emerald-400 to-purple-500 transition-all duration-300 ease-out"
              style={{ width: `${Math.min(progress, 100)}%` }}
            ></div>
          </div>
          <span className="font-mono text-xs font-bold text-white tabular-nums w-10 text-right">
            {progress}%
          </span>
        </div>
      </div>

      {/* 9-Agent Pipeline Workflow Grid */}
      <div className="relative z-10 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-9 gap-2 mb-6">
        {AGENT_STEPS.map((agent, i) => {
          const Icon = agent.icon;
          const isDone = progress >= ((i + 1) * 11);
          const isCurrent = !isDone && progress >= (i * 11);

          return (
            <div
              key={agent.id}
              className={`p-3 rounded-xl border flex flex-col items-center text-center transition-all duration-200 relative ${
                isDone
                  ? 'bg-sky-500/10 border-sky-500/30 text-sky-400'
                  : isCurrent
                  ? 'bg-surface2 border-sky-400 text-white shadow-glow-cyan animate-pulse'
                  : 'bg-background/40 border-borderSubtle text-slate-500 opacity-60'
              }`}
            >
              <div className="flex items-center justify-between w-full mb-1.5">
                <span className="text-[9px] font-mono text-slate-400 font-semibold">{agent.wave}</span>
                {agent.novel && (
                  <span className="text-[8px] font-mono bg-purple-500/20 text-purple-300 px-1 rounded">
                    ★ Novel
                  </span>
                )}
              </div>

              <div className="p-2 rounded-lg bg-surface mb-2">
                {isDone ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                ) : isCurrent ? (
                  <Loader2 className="w-4 h-4 text-sky-400 animate-spin" />
                ) : (
                  <Icon className="w-4 h-4 text-slate-500" />
                )}
              </div>

              <span className="font-mono text-[11px] font-medium leading-tight">
                {agent.name}
              </span>
            </div>
          );
        })}
      </div>

      {/* Real-time Agent Log Stream Terminal */}
      <div className="relative z-10 bg-background/90 rounded-xl border border-surfaceBorder overflow-hidden">
        <div className="bg-surface2/90 px-4 py-2 border-b border-borderSubtle flex items-center justify-between text-xs font-mono text-slate-400">
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-rose-500/80"></span>
              <span className="w-2.5 h-2.5 rounded-full bg-amber-500/80"></span>
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500/80"></span>
            </div>
            <span className="text-[11px] text-slate-300 font-semibold pl-2">
              LangGraph Multi-Agent Telemetry Terminal
            </span>
          </div>
          <span className="text-[10px] text-emerald-400 flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
            ACTIVE ORCHESTRATION
          </span>
        </div>

        <div className="p-4 font-mono text-xs text-slate-300 max-h-56 overflow-y-auto space-y-1.5 selection:bg-sky-500/30">
          {agentLogs.length === 0 ? (
            <div className="text-slate-500 italic flex items-center gap-2 py-4 justify-center">
              <Activity className="w-4 h-4 animate-spin text-sky-400" />
              <span>Connecting to LangGraph agent executor...</span>
            </div>
          ) : (
            agentLogs.map((log, index) => {
              const isError = log.includes('ERROR') || log.includes('FAIL');
              const isComplete = log.includes('COMPLETE') || log.includes('DONE');
              const isNovel = log.includes('Debate') || log.includes('Vision') || log.includes('Graph');

              return (
                <div
                  key={index}
                  className={`flex items-start gap-2 leading-relaxed ${
                    isError
                      ? 'text-rose-400'
                      : isComplete
                      ? 'text-emerald-400 font-medium'
                      : isNovel
                      ? 'text-purple-300'
                      : 'text-slate-300'
                  }`}
                >
                  <span className="text-slate-600 select-none text-[10px] pt-0.5">{`>`}</span>
                  <span className="break-all">{log}</span>
                </div>
              );
            })
          )}
          <div ref={terminalEndRef} />
        </div>
      </div>
    </div>
  );
}
