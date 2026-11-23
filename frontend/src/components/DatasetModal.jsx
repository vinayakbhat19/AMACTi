import React, { useState, useEffect } from 'react';
import { X, Play, ShieldAlert, ShieldCheck, Tag } from 'lucide-react';
import { getBenchmarkDataset } from '../api/client';

export default function DatasetModal({ isOpen, onClose, onSelectUrl }) {
  if (!isOpen) return null;

  const [dataset, setDataset] = useState([]);
  const [filter, setFilter] = useState('ALL');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getBenchmarkDataset()
      .then((data) => setDataset(data))
      .catch((err) => console.error(err))
      .finally(() => setLoading(false));
  }, []);

  const categories = ['ALL', 'UPI', 'BANKING', 'GOVT', 'BENIGN'];

  const filtered = dataset.filter((item) => {
    if (filter === 'ALL') return true;
    if (filter === 'BENIGN') return item.label === 'BENIGN';
    return item.category === filter;
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-fadeIn">
      <div className="bg-surface border border-borderSubtle rounded-2xl w-full max-w-4xl overflow-hidden shadow-2xl flex flex-col max-h-[85vh]">
        {/* Header */}
        <div className="p-4 border-b border-borderSubtle flex items-center justify-between">
          <div>
            <div className="flex items-center gap-2">
              <span className="font-display font-bold text-white text-base">
                India-CTI Benchmark Dataset (v1.0)
              </span>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-blue-500/10 text-blue-400 border border-blue-500/30">
                {dataset.length} Verified Samples
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Curated ground-truth corpus of UPI payment scams, KYC frauds, and benign institutional benchmarks.
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-surfaceHover transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Filter Tabs */}
        <div className="px-4 py-2 border-b border-borderSubtle bg-surface2/50 flex gap-1.5 overflow-x-auto">
          {categories.map((cat) => (
            <button
              key={cat}
              onClick={() => setFilter(cat)}
              className={`px-3 py-1 rounded-md text-xs font-mono font-medium transition ${
                filter === cat
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-400 hover:text-white hover:bg-surfaceHover'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        {/* Sample List */}
        <div className="p-4 overflow-y-auto flex-1 space-y-2.5">
          {loading ? (
            <div className="text-center py-10 text-xs font-mono text-slate-400">Loading benchmark samples...</div>
          ) : (
            filtered.map((item, idx) => {
              const isMal = item.label === 'MALICIOUS';
              return (
                <div
                  key={idx}
                  className="p-3 bg-background rounded-xl border border-borderSubtle flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:border-blue-500/40 transition"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span
                        className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded uppercase border ${
                          isMal
                            ? 'bg-rose-500/10 border-rose-500/30 text-rose-400'
                            : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
                        }`}
                      >
                        {item.label}
                      </span>
                      <span className="text-[10px] font-mono text-slate-400 bg-surface px-2 py-0.5 rounded border border-borderSubtle">
                        {item.category} • {item.targeted_entity}
                      </span>
                    </div>

                    <div className="font-mono text-xs text-white truncate max-w-lg">
                      {item.url}
                    </div>

                    <p className="text-[11px] text-slate-400">
                      {item.description}
                    </p>
                  </div>

                  <button
                    onClick={() => {
                      onSelectUrl(item.url);
                      onClose();
                    }}
                    className="self-start sm:self-center px-3 py-1.5 rounded-lg bg-surfaceHover hover:bg-blue-600 border border-borderSubtle hover:border-blue-500 text-xs font-mono text-slate-200 hover:text-white transition flex items-center gap-1.5 shrink-0"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>Run Test</span>
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
