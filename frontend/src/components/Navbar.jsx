import React from 'react';
import { Shield, Database, Radio, Network, FileCode2, History } from 'lucide-react';

export default function Navbar({ systemStatus, onOpenDataset, onOpenHistory, historyCount }) {
  return (
    <header className="border-b border-borderSubtle bg-surface/80 backdrop-blur-md sticky top-0 z-40 px-4 lg:px-8 py-3 flex items-center justify-between">
      <div className="flex items-center gap-3">
        <div className="h-9 w-9 rounded-lg bg-blue-600/20 border border-blue-500/40 flex items-center justify-center text-blue-400">
          <Shield className="w-5 h-5" />
        </div>
        <div>
          <div className="flex items-center gap-2">
            <span className="font-display font-bold text-lg tracking-tight text-white">AMACTI</span>
            <span className="text-[10px] font-mono uppercase bg-blue-500/10 border border-blue-500/30 text-blue-400 px-2 py-0.5 rounded-full font-semibold">
              v1.0 • 9 Agents
            </span>
          </div>
          <p className="text-xs text-slate-400 hidden sm:block">
            Autonomous Multi-Agent Cyber Threat Intelligence System
          </p>
        </div>
      </div>

      <div className="flex items-center gap-3">
        {/* Status Indicators */}
        <div className="hidden md:flex items-center gap-4 px-3 py-1.5 rounded-lg bg-background/60 border border-borderSubtle text-xs font-mono">
          <div className="flex items-center gap-1.5 text-emerald-400">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
            <span>API Online</span>
          </div>
          <div className="text-slate-500">|</div>
          <div className="flex items-center gap-1.5 text-slate-300">
            <Database className="w-3.5 h-3.5 text-blue-400" />
            <span>{systemStatus?.database_type?.toUpperCase() || 'SQLITE'}</span>
          </div>
          <div className="text-slate-500">|</div>
          <div className="flex items-center gap-1.5 text-slate-300">
            <Network className="w-3.5 h-3.5 text-pink-400" />
            <span>Graph Memory: {systemStatus?.neo4j_connected ? 'NEO4J' : 'EMBEDDED'}</span>
          </div>
        </div>

        {/* Buttons */}
        <button
          onClick={onOpenDataset}
          className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-surfaceHover border border-borderSubtle hover:border-blue-500/50 text-slate-200 transition"
        >
          <FileCode2 className="w-3.5 h-3.5 text-blue-400" />
          <span className="hidden sm:inline">India-CTI</span> Dataset
        </button>

        <button
          onClick={onOpenHistory}
          className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-surfaceHover border border-borderSubtle hover:border-blue-500/50 text-slate-200 transition"
        >
          <History className="w-3.5 h-3.5 text-emerald-400" />
          <span>History ({historyCount})</span>
        </button>
      </div>
    </header>
  );
}
