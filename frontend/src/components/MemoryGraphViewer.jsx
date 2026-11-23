import React, { useState } from 'react';
import { Network, Database, Layers, ArrowUpRight, ShieldCheck, AlertOctagon } from 'lucide-react';

export default function MemoryGraphViewer({ threatGraph }) {
  if (!threatGraph || !threatGraph.nodes || threatGraph.nodes.length === 0) return null;

  const [selectedNode, setSelectedNode] = useState(null);

  const getNodeColor = (type) => {
    switch (type) {
      case 'Domain':
        return 'bg-blue-500/20 border-blue-500/50 text-blue-300';
      case 'IP':
        return 'bg-amber-500/20 border-amber-500/50 text-amber-300';
      case 'Registrar':
        return 'bg-purple-500/20 border-purple-500/50 text-purple-300';
      case 'Campaign':
        return 'bg-rose-500/20 border-rose-500/50 text-rose-300';
      case 'ThreatActor':
        return 'bg-red-600/30 border-red-500 text-red-200';
      case 'Brand':
        return 'bg-pink-500/20 border-pink-500/50 text-pink-300';
      default:
        return 'bg-slate-700/50 border-slate-600 text-slate-300';
    }
  };

  return (
    <div className="bg-surface border border-pink-500/30 rounded-2xl p-6 shadow-xl mb-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5">
        <div className="flex items-center gap-2">
          <div className="p-2 rounded-lg bg-pink-500/20 text-pink-400 border border-pink-500/30">
            <Network className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-base font-display font-bold text-white">
                Episodic Threat Memory & Infrastructure Graph
              </h3>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-pink-500/10 border border-pink-500/40 text-pink-400 font-bold">
                ★ Core Novelty
              </span>
            </div>
            <p className="text-xs text-slate-400">
              Neo4j graph memory correlates current IOCs against past threat campaigns, bulletproof hosting, and actor clusters.
            </p>
          </div>
        </div>

        {threatGraph.campaign_similarity_score > 0 && (
          <div className="flex items-center gap-2 bg-background px-3 py-1.5 rounded-lg border border-borderSubtle">
            <span className="text-xs text-slate-400 font-mono">Campaign Overlap:</span>
            <span className="text-xs font-mono font-bold text-rose-400">
              {Math.round(threatGraph.campaign_similarity_score * 100)}%
            </span>
          </div>
        )}
      </div>

      {/* Linked Campaigns Pill Bar */}
      {threatGraph.matched_campaigns && threatGraph.matched_campaigns.length > 0 && (
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <span className="text-xs text-slate-400 font-mono">Matched Campaigns:</span>
          {threatGraph.matched_campaigns.map((camp, idx) => (
            <span
              key={idx}
              className="text-xs font-mono font-semibold px-2.5 py-1 rounded-md bg-rose-500/10 border border-rose-500/30 text-rose-300 flex items-center gap-1.5"
            >
              <AlertOctagon className="w-3.5 h-3.5" />
              <span>{camp}</span>
            </span>
          ))}
        </div>
      )}

      {/* Visual Graph Layout Grid */}
      <div className="bg-background rounded-xl p-6 border border-borderSubtle relative min-h-[260px] flex flex-col justify-center">
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
          {threatGraph.nodes.map((node, i) => {
            const isSelected = selectedNode?.id === node.id;
            return (
              <div
                key={node.id}
                onClick={() => setSelectedNode(node)}
                className={`p-3 rounded-xl border cursor-pointer transition hover:scale-[1.02] ${getNodeColor(node.type)} ${
                  isSelected ? 'ring-2 ring-white shadow-lg' : ''
                }`}
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[10px] font-mono uppercase tracking-wider opacity-80">
                    {node.type}
                  </span>
                  <span className="text-[10px] font-mono opacity-60">#{i + 1}</span>
                </div>
                <div className="font-mono text-xs font-bold truncate">
                  {node.label}
                </div>
                {node.properties && Object.keys(node.properties).length > 0 && (
                  <div className="mt-1 text-[10px] opacity-70 truncate font-mono">
                    {Object.entries(node.properties)[0][0]}: {Object.entries(node.properties)[0][1]}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Selected Node Details or Relationships summary */}
        <div className="mt-5 pt-4 border-t border-borderSubtle flex flex-wrap items-center justify-between gap-4 text-xs font-mono text-slate-400">
          <div className="flex items-center gap-4">
            <span>Nodes: <strong className="text-white">{threatGraph.nodes.length}</strong></span>
            <span>Relationships: <strong className="text-white">{threatGraph.edges.length}</strong></span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-slate-500">Active Links:</span>
            {threatGraph.edges.slice(0, 5).map((e, idx) => (
              <span key={idx} className="bg-surface px-2 py-0.5 rounded border border-borderSubtle text-[10px] text-slate-300">
                {e.source.split('.')[0]} → {e.relationship} → {e.target.split('.')[0]}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
