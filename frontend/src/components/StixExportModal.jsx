import React, { useState, useEffect, useRef } from 'react';
import { X, Copy, Download, Check, FileCode2 } from 'lucide-react';

export default function StixExportModal({ isOpen, onClose, stixBundle, investigationId }) {
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef(null);

  useEffect(() => {
    if (!isOpen) {
      setCopied(false);
    }
    return () => {
      if (copyTimerRef.current) {
        clearTimeout(copyTimerRef.current);
      }
    };
  }, [isOpen]);

  if (!isOpen || !stixBundle) return null;

  const jsonString = JSON.stringify(stixBundle, null, 2);

  const handleCopy = () => {
    navigator.clipboard?.writeText(jsonString);
    setCopied(true);
    if (copyTimerRef.current) {
      clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = setTimeout(() => setCopied(false), 2000);
  };

  const handleDownload = () => {
    const blob = new Blob([jsonString], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `amacti-stix2.1-${investigationId || 'bundle'}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fade-in">
      <div className="bg-surface/95 border border-borderSubtle rounded-2xl w-full max-w-3xl overflow-hidden shadow-2xl flex flex-col max-h-[85vh] backdrop-blur-xl">
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-borderSubtle flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-sky-500/10 border border-sky-500/30 text-sky-400">
              <FileCode2 className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-display font-bold text-white text-base tracking-tight">
                  STIX 2.1 Threat Intelligence Bundle
                </span>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-300 border border-emerald-500/30 font-semibold">
                  TAXII 2.1 Ready
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                OASIS Cyber Threat Intelligence (CTI) standardized JSON format for ingestion into Splunk, Elastic, Sentinel, and MISP.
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

        {/* JSON Viewer */}
        <div className="p-4 overflow-y-auto flex-1 bg-background font-mono text-xs text-sky-300 selection:bg-sky-500/30">
          <pre>{jsonString}</pre>
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-borderSubtle bg-surface2/60 flex items-center justify-between">
          <div className="text-xs font-mono text-slate-400">
            Total STIX Objects: <strong className="text-white">{stixBundle.objects?.length || 0}</strong>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handleCopy}
              className="px-3.5 py-2 rounded-xl border border-borderSubtle hover:bg-surface2 text-xs font-mono font-medium text-slate-200 transition flex items-center gap-1.5 active:scale-95"
            >
              {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
              <span>{copied ? 'Copied' : 'Copy JSON'}</span>
            </button>
            <button
              onClick={handleDownload}
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-400 hover:to-blue-500 text-xs font-mono font-bold text-white transition flex items-center gap-1.5 shadow-glow-cyan active:scale-95"
            >
              <Download className="w-4 h-4" />
              <span>Download Bundle</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
