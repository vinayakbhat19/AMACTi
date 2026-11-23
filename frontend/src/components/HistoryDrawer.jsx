import React, { useState } from 'react';
import { X, Clock, ExternalLink, ArrowRight, Search, ShieldAlert, ShieldCheck, AlertTriangle } from 'lucide-react';

export default function HistoryDrawer({ isOpen, onClose, investigations, onSelectInvestigation }) {
  if (!isOpen) return null;

  const [query, setQuery] = useState('');

  const filtered = (investigations || []).filter((inv) => {
    if (!query.trim()) return true;
    const q = query.toLowerCase();
    return (
      inv.domain?.toLowerCase().includes(q) ||
      inv.target_url?.toLowerCase().includes(q) ||
      inv.targeted_brand?.toLowerCase().includes(q) ||
      inv.overall_verdict?.toLowerCase().includes(q)
    );
  });

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/75 backdrop-blur-md animate-fade-in">
      <div className="bg-surface/95 border-l border-borderSubtle w-full max-w-md h-full shadow-2xl flex flex-col backdrop-blur-xl">
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-borderSubtle flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-purple-500/10 border border-purple-500/30 text-purple-400">
              <Clock className="w-4 h-4" />
            </div>
            <div>
              <span className="font-display font-bold text-white text-base tracking-tight block">
                Investigation History
              </span>
              <span className="text-[10px] font-mono text-slate-400">
                {investigations?.length || 0} recorded threat audits
              </span>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-surface2 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Search */}
        <div className="p-3 border-b border-borderSubtle bg-surface2/50">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter by domain, brand, or verdict..."
              className="w-full pl-9 pr-3 py-1.5 bg-background rounded-lg border border-surfaceBorder text-xs font-mono text-slate-200 placeholder-slate-500 focus:outline-none focus:border-sky-500/60"
            />
          </div>
        </div>

        {/* List */}
        <div className="p-3 sm:p-4 overflow-y-auto flex-1 space-y-2.5">
          {filtered.length === 0 ? (
            <div className="text-center py-12 text-xs font-mono text-slate-500">
              {query ? 'No matching investigations found.' : 'No investigations recorded yet.'}
            </div>
          ) : (
            filtered.map((inv) => {
              const isMal = inv.overall_verdict === 'MALICIOUS';
              const isSusp = inv.overall_verdict === 'SUSPICIOUS';

              return (
                <div
                  key={inv.id}
                  onClick={() => {
                    onSelectInvestigation(inv.id);
                    onClose();
                  }}
                  className="p-3.5 bg-background/90 rounded-xl border border-surfaceBorder hover:border-sky-500/50 cursor-pointer transition-all duration-150 space-y-2 group shadow-sm hover:shadow-glow-cyan/20"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`text-[9px] font-mono font-bold px-2 py-0.5 rounded-md uppercase border ${
                        isMal
                          ? 'bg-rose-500/15 border-rose-500/30 text-rose-300'
                          : isSusp
                          ? 'bg-amber-500/15 border-amber-500/30 text-amber-300'
                          : 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                      }`}
                    >
                      {inv.overall_verdict} • {inv.risk_score}/100
                    </span>
                    <span className="text-[10px] font-mono text-slate-500">
                      {new Date(inv.created_at || Date.now()).toLocaleDateString([], {
                        month: 'short',
                        day: 'numeric'
                      })}{' '}
                      {new Date(inv.created_at || Date.now()).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit'
                      })}
                    </span>
                  </div>

                  <div className="font-mono text-xs text-white truncate font-medium group-hover:text-sky-400 transition-colors">
                    {inv.domain}
                  </div>

                  <div className="flex items-center justify-between text-[10px] font-mono text-slate-400 pt-1 border-t border-borderSubtle/60">
                    {inv.targeted_brand ? (
                      <span className="text-purple-300">
                        Target: <strong className="text-white">{inv.targeted_brand}</strong>
                      </span>
                    ) : (
                      <span className="text-slate-500">Direct Infrastructure</span>
                    )}
                    <span className="flex items-center gap-1 text-slate-500 group-hover:text-sky-400 transition-colors">
                      <span>View</span>
                      <ArrowRight className="w-3 h-3 group-hover:translate-x-0.5 transition-transform" />
                    </span>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
