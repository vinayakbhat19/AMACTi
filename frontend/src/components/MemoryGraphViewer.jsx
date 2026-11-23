import React, { useState } from 'react';
import { Network, Database, Layers, ArrowUpRight, ShieldCheck, AlertOctagon, Sparkles, Filter, Info, X } from 'lucide-react';

export default function MemoryGraphViewer({ threatGraph }) {
  if (!threatGraph || !threatGraph.nodes || threatGraph.nodes.length === 0) return null;

  const [selectedNode, setSelectedNode] = useState(null);
  const [filterType, setFilterType] = useState('ALL');

  const getNodeColor = (type) => {
    switch (type) {
      case 'Domain':
        return {
          card: 'bg-sky-500/[0.08] border-sky-500/30 text-sky-200 hover:border-sky-400',
          badge: 'bg-sky-500/20 text-sky-300',
          dot: 'bg-sky-400'
        };
      case 'IP':
        return {
          card: 'bg-amber-500/[0.08] border-amber-500/30 text-amber-200 hover:border-amber-400',
          badge: 'bg-amber-500/20 text-amber-300',
          dot: 'bg-amber-400'
        };
      case 'Registrar':
        return {
          card: 'bg-indigo-500/[0.08] border-indigo-500/30 text-indigo-200 hover:border-indigo-400',
          badge: 'bg-indigo-500/20 text-indigo-300',
          dot: 'bg-indigo-400'
        };
      case 'Campaign':
        return {
          card: 'bg-rose-500/[0.1] border-rose-500/40 text-rose-200 hover:border-rose-400 shadow-glow-rose',
          badge: 'bg-rose-500/25 text-rose-300 font-bold',
          dot: 'bg-rose-400'
        };
      case 'ThreatActor':
        return {
          card: 'bg-red-600/[0.15] border-red-500/50 text-red-200 hover:border-red-400',
          badge: 'bg-red-500/30 text-red-200 font-bold',
          dot: 'bg-red-400'
        };
      case 'Brand':
        return {
          card: 'bg-purple-500/[0.08] border-purple-500/30 text-purple-200 hover:border-purple-400',
          badge: 'bg-purple-500/20 text-purple-300',
          dot: 'bg-purple-400'
        };
      default:
        return {
          card: 'bg-surface2 border-borderSubtle text-slate-300 hover:border-slate-400',
          badge: 'bg-slate-700 text-slate-300',
          dot: 'bg-slate-400'
        };
    }
  };

  const types = ['ALL', ...Array.from(new Set(threatGraph.nodes.map((n) => n.type)))];

  const filteredNodes = threatGraph.nodes.filter((n) => {
    if (filterType === 'ALL') return true;
    return n.type === filterType;
  });

  const overlap = Math.round((threatGraph.campaign_similarity_score || 0) * 100);

  return (
    <div className="bg-surface border border-borderSubtle rounded-2xl p-6 shadow-subtle relative overflow-hidden">
      {/* Background ambient accent */}
      <div className="absolute top-0 right-10 w-80 h-40 bg-purple-500/5 rounded-full blur-3xl pointer-events-none"></div>

      {/* Header */}
      <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6 pb-4 border-b border-borderSubtle">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-purple-500/10 border border-purple-500/30 text-purple-400 flex items-center justify-center shadow-glow-purple">
            <Network className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-base font-display font-bold text-white tracking-tight">
                Episodic Threat Memory & Infrastructure Graph
              </h3>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-purple-500/15 border border-purple-500/40 text-purple-300 font-bold uppercase tracking-wider flex items-center gap-1">
                <Sparkles className="w-2.5 h-2.5" />
                Novel Contribution 3
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Neo4j graph memory correlates current IOCs against past threat campaigns, bulletproof hosting subnets, and threat actor infrastructure.
            </p>
          </div>
        </div>

        {overlap > 0 && (
          <div className="flex items-center gap-2 bg-surface2 px-3 py-1.5 rounded-xl border border-rose-500/30 self-start sm:self-auto">
            <span className="text-xs text-slate-400 font-mono">Campaign Overlap:</span>
            <span className="text-xs font-mono font-bold text-rose-400 flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse"></span>
              {overlap}% Matched
            </span>
          </div>
        )}
      </div>

      {/* Linked Campaigns Banner */}
      {threatGraph.matched_campaigns && threatGraph.matched_campaigns.length > 0 && (
        <div className="mb-4 flex flex-wrap items-center gap-2 bg-rose-500/[0.05] p-3 rounded-xl border border-rose-500/20">
          <span className="text-xs text-slate-300 font-mono font-semibold flex items-center gap-1.5">
            <AlertOctagon className="w-3.5 h-3.5 text-rose-400" />
            Active Linked Threat Campaigns:
          </span>
          {threatGraph.matched_campaigns.map((camp, idx) => (
            <span
              key={idx}
              className="text-xs font-mono font-bold px-2.5 py-0.5 rounded-md bg-rose-500/20 border border-rose-500/40 text-rose-200"
            >
              {camp}
            </span>
          ))}
        </div>
      )}

      {/* Filter Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-3 mb-3 text-xs font-mono">
        <span className="text-slate-500 text-[11px] mr-1 flex items-center gap-1">
          <Filter className="w-3 h-3" />
          Filter:
        </span>
        {types.map((t) => (
          <button
            key={t}
            onClick={() => setFilterType(t)}
            className={`px-2.5 py-1 rounded-lg border transition ${
              filterType === t
                ? 'bg-sky-500/20 border-sky-500/40 text-sky-200 font-bold'
                : 'bg-background/60 border-borderSubtle text-slate-400 hover:text-white hover:bg-surface2'
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      {/* Visual Graph Layout Grid */}
      <div className="bg-background rounded-xl p-5 border border-surfaceBorder relative min-h-[240px]">
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
          {filteredNodes.map((node, i) => {
            const isSelected = selectedNode?.id === node.id;
            const theme = getNodeColor(node.type);

            return (
              <div
                key={node.id}
                onClick={() => setSelectedNode(node)}
                className={`p-3.5 rounded-xl border cursor-pointer transition-all duration-150 flex flex-col justify-between ${theme.card} ${
                  isSelected ? 'ring-2 ring-white shadow-xl scale-[1.02]' : 'hover:scale-[1.01]'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-1 mb-1.5">
                    <span className={`text-[9px] font-mono uppercase px-2 py-0.5 rounded-md font-semibold tracking-wider ${theme.badge}`}>
                      {node.type}
                    </span>
                    <span className="text-[10px] font-mono text-slate-500">#{i + 1}</span>
                  </div>

                  <div className="font-mono text-xs font-bold truncate text-white" title={node.label}>
                    {node.label}
                  </div>
                </div>

                {node.properties && Object.keys(node.properties).length > 0 && (
                  <div className="mt-2 pt-1.5 border-t border-borderSubtle/60 text-[10px] text-slate-300 font-mono truncate">
                    {Object.entries(node.properties)[0][0]}: <strong className="text-white">{String(Object.entries(node.properties)[0][1])}</strong>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Selected Node Details Drawer / Card */}
        {selectedNode && (
          <div className="mt-4 p-4 rounded-xl bg-surface2 border border-sky-500/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-slide-up">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-sky-500/20 text-sky-300 font-bold">
                  {selectedNode.type} Details
                </span>
                <span className="font-mono text-xs text-white font-bold">{selectedNode.label}</span>
              </div>
              <div className="text-xs font-mono text-slate-300 flex flex-wrap gap-3 pt-1">
                {selectedNode.properties &&
                  Object.entries(selectedNode.properties).map(([k, v]) => (
                    <span key={k}>
                      {k}: <strong className="text-white">{String(v)}</strong>
                    </span>
                  ))}
              </div>
            </div>

            <button
              onClick={() => setSelectedNode(null)}
              className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-surface transition self-start sm:self-auto"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Relationships & Graph Stats Footer */}
        <div className="mt-5 pt-3 border-t border-borderSubtle flex flex-wrap items-center justify-between gap-4 text-xs font-mono text-slate-400">
          <div className="flex items-center gap-3">
            <span>Graph Nodes: <strong className="text-white">{threatGraph.nodes.length}</strong></span>
            <span>Relationships: <strong className="text-white">{threatGraph.edges.length}</strong></span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-slate-500 text-[11px]">Subnet & Domain Links:</span>
            {threatGraph.edges.slice(0, 4).map((e, idx) => (
              <span key={idx} className="bg-surface px-2 py-0.5 rounded-md border border-borderSubtle text-[10px] text-slate-300">
                {e.source.split('.')[0]} → <span className="text-purple-300">{e.relationship}</span> → {e.target.split('.')[0]}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
