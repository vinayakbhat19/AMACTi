import React, { useState } from 'react';
import { X, Copy, Download, Check } from 'lucide-react';

export default function StixExportModal({ isOpen, onClose, stixBundle, investigationId }) {
  if (!isOpen || !stixBundle) return null;

  const [copied, setCopied] = useState(false);
  const jsonString = JSON.stringify(stixBundle, null, 2);

  const handleCopy = () => {
    navigator.clipboard.writeText(jsonString);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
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
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-fadeIn">
      <div className="bg-surface border border-borderSubtle rounded-2xl w-full max-w-3xl overflow-hidden shadow-2xl flex flex-col max-h-[85vh]">
        {/* Header */}
        <div className="p-4 border-b border-borderSubtle flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="font-display font-bold text-white text-base">
              STIX 2.1 Threat Intelligence Bundle
            </span>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-blue-500/10 text-blue-400 border border-blue-500/30">
              TAXII 2.1 Ready
            </span>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-surfaceHover transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* JSON Viewer */}
        <div className="p-4 overflow-y-auto flex-1 bg-background font-mono text-xs text-blue-300">
          <pre>{jsonString}</pre>
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-borderSubtle bg-surface flex items-center justify-between">
          <div className="text-xs font-mono text-slate-400">
            Objects: <strong className="text-white">{stixBundle.objects?.length || 0}</strong>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handleCopy}
              className="px-3 py-1.5 rounded-lg border border-borderSubtle hover:bg-surfaceHover text-xs font-medium text-slate-200 transition flex items-center gap-1.5"
            >
              {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
              <span>{copied ? 'Copied!' : 'Copy JSON'}</span>
            </button>
            <button
              onClick={handleDownload}
              className="px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-medium text-white transition flex items-center gap-1.5 shadow-lg shadow-blue-600/20"
            >
              <Download className="w-4 h-4" />
              <span>Download STIX 2.1</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
