import React, { useState, useEffect } from 'react';
import { X, Play, ShieldAlert, ShieldCheck, Tag, Search, Sparkles } from 'lucide-react';
import { getBenchmarkDataset } from '../api/client';

export default function DatasetModal({ isOpen, onClose, onSelectUrl }) {
  if (!isOpen) return null;

  const [dataset, setDataset] = useState([]);
  const [filter, setFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getBenchmarkDataset()
      .then((data) => setDataset(data))
      .catch((err) => console.error(err))
      .finally(() => setLoading(false));
  }, []);

  const categories = [
    { id: 'ALL', label: 'All Samples' },
    { id: 'UPI', label: 'UPI Fraud' },
    { id: 'BANKING', label: 'Banking Clones' },
    { id: 'GOVT', label: 'Govt Portals' },
    { id: 'BENIGN', label: 'Benign Benchmarks' }
  ];

  const filtered = dataset.filter((item) => {
    const matchesCat =
      filter === 'ALL'
        ? true
        : filter === 'BENIGN'
        ? item.label === 'BENIGN'
        : item.category === filter;

    const matchesSearch =
      !search.trim() ||
      item.url?.toLowerCase().includes(search.toLowerCase()) ||
      item.targeted_entity?.toLowerCase().includes(search.toLowerCase()) ||
      item.description?.toLowerCase().includes(search.toLowerCase());

    return matchesCat && matchesSearch;
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fade-in">
      <div className="bg-surface/95 border border-borderSubtle rounded-2xl w-full max-w-4xl overflow-hidden shadow-2xl flex flex-col max-h-[85vh] backdrop-blur-xl">
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-borderSubtle flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-sky-500/10 border border-sky-500/30 text-sky-400">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-display font-bold text-white text-base tracking-tight">
                  India-CTI Benchmark Corpus (v1.0)
                </span>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-sky-500/10 text-sky-300 border border-sky-500/30 font-semibold">
                  {dataset.length} Verified Samples
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Curated ground-truth dataset of UPI payment scams, KYC frauds, and legitimate banking benchmarks.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-surface2 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Filter Bar & Search */}
        <div className="p-3 border-b border-borderSubtle bg-surface2/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 overflow-x-auto text-xs font-mono">
            {categories.map((cat) => (
              <button
                key={cat.id}
                onClick={() => setFilter(cat.id)}
                className={`px-3 py-1 rounded-lg border transition ${
                  filter === cat.id
                    ? 'bg-sky-500/20 border-sky-500/40 text-sky-200 font-bold'
                    : 'bg-background/60 border-borderSubtle text-slate-400 hover:text-white'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search sample..."
              className="w-full pl-9 pr-3 py-1 bg-background rounded-lg border border-surfaceBorder text-xs font-mono text-slate-200 placeholder-slate-500 focus:outline-none focus:border-sky-500/60"
            />
          </div>
        </div>

        {/* Sample List */}
        <div className="p-4 overflow-y-auto flex-1 space-y-3">
          {loading ? (
            <div className="text-center py-12 text-xs font-mono text-slate-400">Loading benchmark samples...</div>
          ) : filtered.length === 0 ? (
            <div className="text-center py-12 text-xs font-mono text-slate-500">No samples found matching criteria.</div>
          ) : (
            filtered.map((item, idx) => {
              const isMal = item.label === 'MALICIOUS';
              return (
                <div
                  key={idx}
                  className="p-4 bg-background/90 rounded-xl border border-surfaceBorder flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:border-sky-500/40 transition group"
                >
                  <div className="space-y-1.5 min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span
                        className={`text-[9px] font-mono font-bold px-2 py-0.5 rounded-md uppercase border ${
                          isMal
                            ? 'bg-rose-500/15 border-rose-500/30 text-rose-300'
                            : 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                        }`}
                      >
                        {item.label}
                      </span>
                      <span className="text-[10px] font-mono text-slate-400 bg-surface2 px-2 py-0.5 rounded-md border border-borderSubtle">
                        {item.category} • {item.targeted_entity}
                      </span>
                    </div>

                    <div className="font-mono text-xs text-white truncate group-hover:text-sky-400 transition-colors">
                      {item.url}
                    </div>

                    <p className="text-xs text-slate-400 font-sans leading-relaxed">
                      {item.description}
                    </p>
                  </div>

                  <button
                    onClick={() => {
                      onSelectUrl(item.url);
                      onClose();
                    }}
                    className="self-start sm:self-center px-4 py-2 rounded-xl bg-surface2 hover:bg-gradient-to-r hover:from-sky-500 hover:to-blue-600 border border-borderSubtle hover:border-sky-500 text-xs font-mono font-semibold text-slate-200 hover:text-white transition-all flex items-center gap-2 shrink-0 active:scale-95 shadow-sm"
                  >
                    <Play className="w-3.5 h-3.5 text-sky-400 group-hover:text-white" />
                    <span>Investigate</span>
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
