import React, { useState, useEffect } from 'react';
import { X, Play, ShieldAlert, ShieldCheck, Tag, Search, Sparkles, ChevronLeft, ChevronRight, Filter } from 'lucide-react';
import { getBenchmarkDataset } from '../api/client';

export default function DatasetModal({ isOpen, onClose, onSelectUrl }) {
  if (!isOpen) return null;

  const [dataset, setDataset] = useState([]);
  const [filterDomain, setFilterDomain] = useState('ALL');
  const [filterSplit, setFilterSplit] = useState('ALL');
  const [filterLabel, setFilterLabel] = useState('ALL');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const pageSize = 20;

  useEffect(() => {
    getBenchmarkDataset()
      .then((data) => setDataset(data))
      .catch((err) => console.error(err))
      .finally(() => setLoading(false));
  }, []);

  const domains = [
    { id: 'ALL', label: 'All 5 Domains (2,500)' },
    { id: 'BANKING', label: 'Banking (500)' },
    { id: 'UPI', label: 'UPI Payments (500)' },
    { id: 'GOVT', label: 'Govt Services (500)' },
    { id: 'TELECOM', label: 'Telecom / SIM (500)' },
    { id: 'ECOMMERCE_LOGISTICS', label: 'E-Commerce / Parcel (500)' }
  ];

  const filtered = dataset.filter((item) => {
    const matchesDomain = filterDomain === 'ALL' || item.category === filterDomain;
    const matchesSplit = filterSplit === 'ALL' || item.split === filterSplit;
    const matchesLabel = filterLabel === 'ALL' || item.label === filterLabel;
    const matchesSearch =
      !search.trim() ||
      item.url?.toLowerCase().includes(search.toLowerCase()) ||
      item.targeted_entity?.toLowerCase().includes(search.toLowerCase()) ||
      item.description?.toLowerCase().includes(search.toLowerCase()) ||
      item.id?.toLowerCase().includes(search.toLowerCase());

    return matchesDomain && matchesSplit && matchesLabel && matchesSearch;
  });

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const pagedItems = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  const handleDomainChange = (id) => {
    setFilterDomain(id);
    setPage(1);
  };

  const handleSplitChange = (split) => {
    setFilterSplit(split);
    setPage(1);
  };

  const handleLabelChange = (lbl) => {
    setFilterLabel(lbl);
    setPage(1);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md animate-fade-in">
      <div className="bg-surface/95 border border-borderSubtle rounded-2xl w-full max-w-5xl overflow-hidden shadow-2xl flex flex-col max-h-[90vh] backdrop-blur-xl">
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-borderSubtle flex items-center justify-between bg-surface2/30">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-sky-500/10 border border-sky-500/30 text-sky-400">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-display font-bold text-white text-base tracking-tight">
                  India-CTI Benchmark Corpus (500 per Domain)
                </span>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-sky-500/15 text-sky-300 border border-sky-500/30 font-semibold">
                  {dataset.length} Verified Records (1,250 Train / 1,250 Test)
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                5 Indian cyber threat verticals: Banking, UPI, Govt, Telecom, E-Commerce. Exactly 250 train &amp; 250 test per domain.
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

        {/* Domain Filter Bar */}
        <div className="p-2.5 border-b border-borderSubtle bg-surface2/50 flex items-center gap-1.5 overflow-x-auto text-xs font-mono">
          {domains.map((dom) => (
            <button
              key={dom.id}
              onClick={() => handleDomainChange(dom.id)}
              className={`px-3 py-1.5 rounded-lg border whitespace-nowrap transition text-xs ${
                filterDomain === dom.id
                  ? 'bg-sky-500/20 border-sky-500/40 text-sky-200 font-bold shadow-sm'
                  : 'bg-background/60 border-borderSubtle text-slate-400 hover:text-white'
              }`}
            >
              {dom.label}
            </button>
          ))}
        </div>

        {/* Sub-Filters: Split, Label & Search */}
        <div className="p-3 border-b border-borderSubtle bg-background/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs font-mono">
          <div className="flex items-center gap-3 flex-wrap">
            {/* Split Toggle */}
            <div className="flex items-center gap-1 bg-surface2/70 p-0.5 rounded-lg border border-borderSubtle">
              <span className="text-[10px] text-slate-500 px-2 uppercase font-semibold">Split:</span>
              {['ALL', 'train', 'test'].map((s) => (
                <button
                  key={s}
                  onClick={() => handleSplitChange(s)}
                  className={`px-2 py-0.5 rounded uppercase text-[10px] transition font-bold ${
                    filterSplit === s
                      ? s === 'train'
                        ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                        : s === 'test'
                        ? 'bg-purple-500/20 text-purple-300 border border-purple-500/40'
                        : 'bg-sky-500/20 text-sky-300 border border-sky-500/40'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {s === 'ALL' ? 'All Splits' : s === 'train' ? 'Train (250/dom)' : 'Test (250/dom)'}
                </button>
              ))}
            </div>

            {/* Label Toggle */}
            <div className="flex items-center gap-1 bg-surface2/70 p-0.5 rounded-lg border border-borderSubtle">
              <span className="text-[10px] text-slate-500 px-2 uppercase font-semibold">Label:</span>
              {['ALL', 'MALICIOUS', 'BENIGN'].map((lbl) => (
                <button
                  key={lbl}
                  onClick={() => handleLabelChange(lbl)}
                  className={`px-2 py-0.5 rounded uppercase text-[10px] transition font-bold ${
                    filterLabel === lbl
                      ? lbl === 'MALICIOUS'
                        ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                        : lbl === 'BENIGN'
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                        : 'bg-sky-500/20 text-sky-300 border border-sky-500/40'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search entity, domain, keyword..."
              className="w-full pl-9 pr-3 py-1 bg-surface2/60 rounded-lg border border-surfaceBorder text-xs font-mono text-slate-200 placeholder-slate-500 focus:outline-none focus:border-sky-500/60"
            />
          </div>
        </div>

        {/* Sample List */}
        <div className="p-4 overflow-y-auto flex-1 space-y-2.5">
          {loading ? (
            <div className="text-center py-16 text-xs font-mono text-slate-400">Loading benchmark samples...</div>
          ) : filtered.length === 0 ? (
            <div className="text-center py-16 text-xs font-mono text-slate-500">No samples found matching criteria.</div>
          ) : (
            pagedItems.map((item, idx) => {
              const isMal = item.label === 'MALICIOUS';
              return (
                <div
                  key={item.id || idx}
                  className="p-3 sm:p-3.5 bg-background/90 rounded-xl border border-surfaceBorder flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:border-sky-500/40 transition group"
                >
                  <div className="space-y-1 min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className={`text-[9px] font-mono font-bold px-2 py-0.5 rounded-md uppercase border ${
                          isMal
                            ? 'bg-rose-500/15 border-rose-500/30 text-rose-300'
                            : 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                        }`}
                      >
                        {item.label}
                      </span>

                      <span
                        className={`text-[9px] font-mono font-bold px-2 py-0.5 rounded-md uppercase border ${
                          item.split === 'train'
                            ? 'bg-amber-500/10 border-amber-500/30 text-amber-300'
                            : 'bg-purple-500/10 border-purple-500/30 text-purple-300'
                        }`}
                      >
                        {item.split ? item.split.toUpperCase() : 'BENCHMARK'}
                      </span>

                      <span className="text-[10px] font-mono text-slate-400 bg-surface2 px-2 py-0.5 rounded-md border border-borderSubtle">
                        {item.category} • {item.targeted_entity}
                      </span>

                      {item.id && (
                        <span className="text-[9px] font-mono text-slate-500 ml-auto hidden sm:inline">
                          {item.id}
                        </span>
                      )}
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
                    className="self-start sm:self-center px-3.5 py-1.5 rounded-xl bg-surface2 hover:bg-gradient-to-r hover:from-sky-500 hover:to-blue-600 border border-borderSubtle hover:border-sky-500 text-xs font-mono font-semibold text-slate-200 hover:text-white transition-all flex items-center gap-2 shrink-0 active:scale-95 shadow-sm"
                  >
                    <Play className="w-3.5 h-3.5 text-sky-400 group-hover:text-white" />
                    <span>Investigate</span>
                  </button>
                </div>
              );
            })
          )}
        </div>

        {/* Footer & Pagination */}
        <div className="p-3 border-t border-borderSubtle bg-surface2/40 flex items-center justify-between text-xs font-mono">
          <div className="text-slate-400">
            Showing <span className="text-white font-bold">{filtered.length === 0 ? 0 : (currentPage - 1) * pageSize + 1}</span> to{' '}
            <span className="text-white font-bold">{Math.min(currentPage * pageSize, filtered.length)}</span> of{' '}
            <span className="text-sky-300 font-bold">{filtered.length}</span> matching samples
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={currentPage <= 1}
              className="p-1.5 rounded-lg border border-borderSubtle bg-background disabled:opacity-40 disabled:cursor-not-allowed hover:bg-surface2 text-slate-300"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="text-slate-300 px-2">
              Page {currentPage} of {totalPages}
            </span>
            <button
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={currentPage >= totalPages}
              className="p-1.5 rounded-lg border border-borderSubtle bg-background disabled:opacity-40 disabled:cursor-not-allowed hover:bg-surface2 text-slate-300"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
