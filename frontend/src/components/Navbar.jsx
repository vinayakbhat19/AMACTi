import React from 'react';
import { Shield, Database, Network, FileCode2, History, Activity, Sparkles, Rocket, FileText, CornerRightDown, ArrowDown } from 'lucide-react';

export default function Navbar({
  systemStatus,
  onOpenDataset,
  onOpenHistory,
  historyCount,
  onReplayIntro,
  onScrollToConsole,
  onScrollToOffice,
  onScrollToReport,
  hasReport,
  reportRiskScore
}) {
  const isNeo4j = Boolean(systemStatus?.neo4j_connected);
  const dbType = (systemStatus?.database_type || 'SQLite').toUpperCase();

  return (
    <header className="border-b border-white/[0.08] bg-black/85 backdrop-blur-2xl sticky top-0 z-40 px-4 lg:px-8 py-3 transition-colors duration-200 shadow-xl">
      <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
        {/* Brand */}
        <div className="flex items-center gap-3">
          <div
            className="relative group cursor-pointer"
            onClick={onReplayIntro}
            title="Click to replay booster intro animation"
          >
            <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-sky-500/20 via-blue-600/30 to-purple-600/20 border border-sky-400/40 flex items-center justify-center text-sky-400 shadow-glow-cyan transition-transform group-hover:scale-105 duration-200">
              <Shield className="w-5 h-5" />
            </div>
            <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-emerald-400 ring-2 ring-black"></span>
          </div>

          <div>
            <div className="flex items-center gap-2">
              <span className="font-display font-bold text-lg tracking-tight bg-gradient-to-r from-white via-slate-100 to-slate-300 bg-clip-text text-transparent">
                AMACTI
              </span>
              <span className="text-[10px] font-mono uppercase bg-sky-500/10 border border-sky-500/30 text-sky-400 px-2 py-0.5 rounded-md font-semibold tracking-wider">
                Autonomous SOC
              </span>
              <span className="hidden xl:inline text-[10px] font-mono uppercase bg-purple-500/10 border border-purple-500/30 text-purple-300 px-2 py-0.5 rounded-md font-semibold tracking-wider">
                9 Animated Agents
              </span>
            </div>
            <p className="text-[11px] text-slate-400 tracking-tight hidden sm:block">
              Multi-Agent Cyber Threat Intelligence • Real-Time Animated Office
            </p>
          </div>
        </div>

        {/* Center Quick Navigation Links (Scrolling Anchors) */}
        <div className="hidden md:flex items-center gap-1 text-xs font-mono">
          <button
            onClick={onScrollToConsole}
            className="px-3 py-1.5 rounded-xl hover:bg-white/[0.06] text-slate-300 hover:text-white transition flex items-center gap-1.5"
          >
            <span>🔗 Paste Link</span>
          </button>
          <button
            onClick={onScrollToOffice}
            className="px-3 py-1.5 rounded-xl hover:bg-white/[0.06] text-slate-300 hover:text-white transition flex items-center gap-1.5"
          >
            <span>🏢 9-Agent Office</span>
          </button>
          <button
            onClick={onScrollToReport}
            className="px-3 py-1.5 rounded-xl hover:bg-white/[0.06] text-slate-300 hover:text-white transition flex items-center gap-1.5"
          >
            <span>📋 Report Card</span>
            {hasReport && (
              <span className="text-[9px] px-1.5 py-0.2 rounded-full bg-sky-500/20 text-sky-300 border border-sky-500/40">
                {reportRiskScore}/100
              </span>
            )}
          </button>
        </div>

        {/* Right Nav Items */}
        <div className="flex items-center gap-2 sm:gap-2.5">
          {/* Status indicators */}
          <div className="hidden xl:flex items-center gap-2.5 px-3 py-1.5 rounded-xl bg-white/[0.04] border border-white/[0.08] text-[11px] font-mono text-slate-300 backdrop-blur-md">
            <div className="flex items-center gap-1.5 text-emerald-400">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
              </span>
              <span className="font-medium">SOC Live</span>
            </div>
            <span className="text-slate-700">|</span>
            <div className="flex items-center gap-1.5 text-slate-400">
              <span>Gemini 2.5</span>
            </div>
          </div>

          {/* Replay Booster Intro Button */}
          <button
            onClick={onReplayIntro}
            className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs font-mono rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] hover:border-sky-500/40 text-slate-300 hover:text-white transition active:scale-95 shadow-sm"
            title="Replay Booster Flying Intro Hero Animation"
          >
            <Rocket className="w-3.5 h-3.5 text-sky-400" />
            <span className="hidden sm:inline">Intro</span>
          </button>

          {/* India-CTI Benchmark Dataset Trigger */}
          <button
            onClick={onOpenDataset}
            className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs font-mono rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] hover:border-sky-500/40 text-slate-300 hover:text-white transition active:scale-95"
            title="Browse India-CTI Benchmark dataset samples (2,500 samples)"
          >
            <FileCode2 className="w-3.5 h-3.5 text-purple-400" />
            <span className="hidden sm:inline">Dataset</span>
            <span className="text-[10px] text-purple-300 font-bold hidden md:inline">(2,500)</span>
          </button>

          {/* History Drawer Trigger */}
          <button
            onClick={onOpenHistory}
            className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs font-mono rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] hover:border-sky-500/40 text-slate-300 hover:text-white transition active:scale-95"
            title="Open past investigation reports archive"
          >
            <History className="w-3.5 h-3.5 text-amber-400" />
            <span className="hidden sm:inline">History</span>
            <span className="text-[10px] bg-amber-500/20 text-amber-300 font-bold px-1.5 py-0.2 rounded">
              {historyCount}
            </span>
          </button>
        </div>
      </div>
    </header>
  );
}
