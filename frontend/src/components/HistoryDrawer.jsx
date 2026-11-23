import React from 'react';
import { X, Clock, ExternalLink, ArrowRight } from 'lucide-react';

export default function HistoryDrawer({ isOpen, onClose, investigations, onSelectInvestigation }) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-sm animate-fadeIn">
      <div className="bg-surface border-l border-borderSubtle w-full max-w-md h-full shadow-2xl flex flex-col">
        {/* Header */}
        <div className="p-4 border-b border-borderSubtle flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-emerald-400" />
            <span className="font-display font-bold text-white text-base">
              Investigation History
            </span>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-surfaceHover transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* List */}
        <div className="p-4 overflow-y-auto flex-1 space-y-2.5">
          {(!investigations || investigations.length === 0) ? (
            <div className="text-center py-10 text-xs font-mono text-slate-500">
              No investigations recorded yet. Submit a URL to begin.
            </div>
          ) : (
            investigations.map((inv) => {
              const isMal = inv.overall_verdict === 'MALICIOUS';
              return (
                <div
                  key={inv.id}
                  onClick={() => {
                    onSelectInvestigation(inv.id);
                    onClose();
                  }}
                  className="p-3 bg-background rounded-xl border border-borderSubtle hover:border-blue-500/50 cursor-pointer transition space-y-1.5 group"
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded uppercase border ${
                        isMal
                          ? 'bg-rose-500/10 border-rose-500/30 text-rose-400'
                          : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
                      }`}
                    >
                      {inv.overall_verdict} ({inv.risk_score}/100)
                    </span>
                    <span className="text-[10px] font-mono text-slate-500">
                      {new Date(inv.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>

                  <div className="font-mono text-xs text-white truncate font-medium group-hover:text-blue-400 transition">
                    {inv.domain}
                  </div>

                  {inv.targeted_brand && (
                    <div className="text-[10px] text-pink-400 font-mono">
                      Target: {inv.targeted_brand}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
