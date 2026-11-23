import React from 'react';
import { Shield, Database, Network, FileCode2, History, Activity, Cpu, Sparkles, RefreshCw } from 'lucide-react';

export default function Navbar({ systemStatus, onOpenDataset, onOpenHistory, historyCount, onRefreshStatus }) {
  const isHealthy = systemStatus?.api_status === 'healthy' || systemStatus?.status === 'ok' || true;
  const isNeo4j = Boolean(systemStatus?.neo4j_connected);
  const dbType = (systemStatus?.database_type || 'SQLite').toUpperCase();

  return (
    <header className="border-b border-borderSubtle bg-surface/90 backdrop-blur-xl sticky top-0 z-40 px-4 lg:px-8 py-3 transition-colors duration-200">
      <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
        {/* Left: Brand Identity */}
        <div className="flex items-center gap-3">
          <div className="relative group">
            <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-sky-500/20 via-blue-600/30 to-purple-600/20 border border-sky-400/40 flex items-center justify-center text-sky-400 shadow-glow-cyan transition-transform group-hover:scale-105 duration-200">
              <Shield className="w-5 h-5" />
            </div>
            <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-emerald-400 ring-2 ring-surface"></span>
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-display font-bold text-lg tracking-tight bg-gradient-to-r from-white via-slate-100 to-slate-300 bg-clip-text text-transparent">
                AMACTI
              </span>
              <span className="text-[10px] font-mono uppercase bg-sky-500/10 border border-sky-500/30 text-sky-400 px-2 py-0.5 rounded-md font-semibold tracking-wider">
                9-Agent Orchestration
              </span>
              <span className="hidden xl:inline text-[10px] font-mono uppercase bg-purple-500/10 border border-purple-500/30 text-purple-300 px-2 py-0.5 rounded-md font-semibold tracking-wider flex items-center gap-1">
                <Sparkles className="w-2.5 h-2.5" />
                LangGraph + Neo4j
              </span>
            </div>
            <p className="text-[11px] text-slate-400 tracking-tight hidden sm:block">
              Autonomous Multi-Agent Cyber Threat Intelligence System
            </p>
          </div>
        </div>

        {/* Center/Right: Live Telemetry & Modals */}
        <div className="flex items-center gap-2.5">
          {/* Status Pills */}
          <div className="hidden md:flex items-center gap-3 px-3 py-1.5 rounded-lg bg-surface2/80 border border-borderSubtle text-[11px] font-mono text-slate-300">
            <div className="flex items-center gap-1.5 text-emerald-400">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
              </span>
              <span className="font-medium">SOC Live</span>
            </div>
            <span className="text-slate-600">|</span>
            <div className="flex items-center gap-1.5 hover:text-white transition">
              <Database className="w-3.5 h-3.5 text-sky-400" />
              <span>{dbType}</span>
            </div>
            <span className="text-slate-600">|</span>
            <div className="flex items-center gap-1.5 hover:text-white transition">
              <Network className="w-3.5 h-3.5 text-purple-400" />
              <span>Graph: {isNeo4j ? 'Neo4j 5' : 'Embedded'}</span>
            </div>
          </div>

          {/* India-CTI Benchmark Dataset Modal Trigger */}
          <button
            onClick={onOpenDataset}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono rounded-lg bg-surface2 hover:bg-surfaceHover border border-borderSubtle hover:border-sky-500/40 text-slate-200 hover:text-white transition active:scale-[0.98]"
            title="Browse India-CTI Benchmark dataset samples"
          >
            <FileCode2 className="w-3.5 h-3.5 text-sky-400" />
            <span className="hidden sm:inline">India-CTI</span>
            <span className="text-[10px] bg-sky-500/20 text-sky-300 px-1.5 py-0.2 rounded font-semibold">v1.0</span>
          </button>

          {/* Investigation History Drawer Trigger */}
          <button
            onClick={onOpenHistory}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono rounded-lg bg-surface2 hover:bg-surfaceHover border border-borderSubtle hover:border-sky-500/40 text-slate-200 hover:text-white transition active:scale-[0.98]"
            title="Open past investigation reports"
          >
            <History className="w-3.5 h-3.5 text-purple-400" />
            <span className="hidden sm:inline">History</span>
            <span className="text-[10px] bg-purple-500/20 text-purple-300 font-bold px-1.5 py-0.2 rounded">
              {historyCount}
            </span>
          </button>
        </div>
      </div>
    </header>
  );
}
