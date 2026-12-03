import React, { useState } from 'react';
import { X, Clock, ArrowRight, Search, ShieldAlert, ShieldCheck, AlertTriangle } from 'lucide-react';

export default function HistoryDrawer({ isOpen, onClose, investigations, onSelectInvestigation }) {
  const [query, setQuery] = useState('');

  if (!isOpen) return null;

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
    <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-sm animate-fade-in">
      <div className="w-full max-w-md h-full bg-[var(--cream)] border-l-4 border-ink shadow-[-8px_0_0_rgba(35,32,36,0.3)] flex flex-col z-50">
        {/* Header */}
        <div className="p-4 border-b-2 border-ink bg-[var(--cream-dark)] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-[var(--navy)] text-[var(--cream)] flex items-center justify-center font-black text-sm border-2 border-ink shadow-[2px_2px_0_var(--ink)]">
              <Clock className="w-4 h-4" />
            </div>
            <div>
              <span className="font-black text-ink text-base tracking-tight block">
                Investigation History
              </span>
              <span className="text-[11px] font-bold text-[var(--muted)]">
                Showing latest {investigations?.length || 0}/15 scans (Rolling Memory Cache)
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg border-2 border-ink bg-[var(--cream-light)] text-ink flex items-center justify-center font-black hover:bg-[var(--brick)] hover:text-white transition shadow-[1px_1px_0_var(--ink)] active:translate-x-0.5 active:translate-y-0.5"
            title="Close Drawer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Search */}
        <div className="p-3 border-b-2 border-ink bg-[var(--cream)]">
          <div className="relative">
            <Search className="w-4 h-4 text-[var(--muted)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search domain, brand, or verdict..."
              className="w-full pl-9 pr-3 py-2 bg-[var(--cream-light)] text-ink rounded-lg border-2 border-ink text-xs font-bold placeholder-[var(--muted)] shadow-[2px_2px_0_var(--ink)] focus:outline-none focus:ring-2 focus:ring-[var(--teal)]"
            />
          </div>
        </div>

        {/* List */}
        <div className="p-3 overflow-y-auto flex-1 space-y-3 bg-[var(--cream)]">
          {filtered.length === 0 ? (
            <div className="text-center py-12 text-xs font-bold text-[var(--muted)] bg-[var(--cream-light)] rounded-xl border-2 border-dashed border-ink p-6">
              {query ? 'No matching investigations found.' : 'No investigations recorded yet in database.'}
            </div>
          ) : (
            filtered.map((inv) => {
              const isMal = inv.overall_verdict === 'MALICIOUS';
              const isSusp = inv.overall_verdict === 'SUSPICIOUS';
              const isInsuff = inv.overall_verdict === 'INSUFFICIENT_EVIDENCE';

              const verdictBadgeBg = isMal
                ? 'var(--red)'
                : isSusp
                ? 'var(--amber)'
                : isInsuff
                ? 'var(--brick)'
                : 'var(--green)';

              const verdictTextColor = isSusp ? 'var(--ink)' : 'var(--cream)';

              return (
                <div
                  key={inv.id}
                  onClick={() => {
                    onSelectInvestigation(inv.id);
                    onClose();
                  }}
                  className="kpi-card p-3 cursor-pointer hover:bg-[var(--cream-dark)] transition-all duration-150 space-y-2 group shadow-[2px_2px_0_var(--ink)] hover:shadow-[3px_3px_0_var(--ink)] active:translate-x-0.5 active:translate-y-0.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      style={{
                        backgroundColor: verdictBadgeBg,
                        color: verdictTextColor,
                        borderColor: 'var(--ink)'
                      }}
                      className="text-[10px] font-black px-2 py-0.5 rounded-full uppercase border shadow-[1px_1px_0_var(--ink)]"
                    >
                      {inv.overall_verdict || 'ANALYZED'} • {inv.risk_score}/100
                    </span>
                    <span className="text-[11px] font-bold text-[var(--muted)] font-mono">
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

                  <div className="font-mono text-xs font-black text-ink truncate group-hover:text-[var(--teal)] transition-colors">
                    {inv.target_url || inv.domain}
                  </div>

                  <div className="flex items-center justify-between text-[11px] font-bold text-[var(--muted)] pt-1.5 border-t border-[var(--ink)]/20">
                    {inv.targeted_brand ? (
                      <span className="text-[var(--brick)]">
                        Brand: <strong className="text-ink">{inv.targeted_brand}</strong>
                      </span>
                    ) : (
                      <span className="text-[var(--muted)]">Web Infrastructure</span>
                    )}
                    <span className="flex items-center gap-1 text-[var(--teal)] font-extrabold group-hover:translate-x-1 transition-transform">
                      <span>Inspect Report</span>
                      <ArrowRight className="w-3.5 h-3.5" />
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
