import React, { useState } from 'react';
import { Search, Globe, ShieldAlert, Sparkles, ArrowRight } from 'lucide-react';

const PRESETS = [
  {
    label: 'Paytm UPI Phishing',
    url: 'http://paytm-kyc-verify-update.top/login.php',
    tag: 'UPI / Wallet Scam',
    type: 'threat'
  },
  {
    label: 'SBI YONO Scam',
    url: 'http://sbi-reward-points-claim.xyz/sbi/verify',
    tag: 'Banking Clone',
    type: 'threat'
  },
  {
    label: 'Income Tax Refund',
    url: 'http://incometax-gov-refund-claim.online/portal',
    tag: 'Govt Fraud',
    type: 'threat'
  },
  {
    label: 'Official SBI Portal',
    url: 'https://onlinesbi.sbi',
    tag: 'Authentic Bank',
    type: 'benign'
  },
  {
    label: 'GitHub Official',
    url: 'https://github.com',
    tag: 'Authentic Tech',
    type: 'benign'
  }
];

export default function UrlSubmission({ onInvestigate, isLoading }) {
  const [url, setUrl] = useState('');

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!url.trim() || isLoading) return;
    onInvestigate(url.trim());
  };

  const handleSelectPreset = (presetUrl) => {
    setUrl(presetUrl);
    onInvestigate(presetUrl);
  };

  return (
    <div className="bg-surface border border-borderSubtle rounded-2xl p-6 shadow-xl relative overflow-hidden">
      <div className="absolute top-0 right-0 w-96 h-96 bg-blue-500/5 rounded-full blur-3xl -z-10 pointer-events-none"></div>

      <div className="max-w-3xl mx-auto">
        <div className="text-center mb-6">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-500/10 border border-blue-500/20 text-blue-400 text-xs font-medium mb-3">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Autonomous 9-Agent Evidence Gathering & Adversarial Debate</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-display font-bold text-white tracking-tight">
            Investigate Suspicious URL or Domain
          </h1>
          <p className="text-sm text-slate-400 mt-2 max-w-xl mx-auto">
            Dispatches parallel reconnaissance agents, queries episodic threat graph memory, captures visual DOM signals, and convenes an adversarial LLM debate tribunal.
          </p>
        </div>

        {/* Input Form */}
        <form onSubmit={handleSubmit} className="relative flex items-center">
          <div className="absolute left-4 text-slate-400">
            <Globe className="w-5 h-5 text-blue-400" />
          </div>
          <input
            type="text"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="Enter URL to investigate (e.g. http://sbi-kyc-update-login.xyz/verify)..."
            disabled={isLoading}
            className="w-full bg-background/90 border border-borderSubtle hover:border-blue-500/50 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 rounded-xl pl-12 pr-36 py-4 text-sm text-white placeholder-slate-500 font-mono transition outline-none"
          />
          <button
            type="submit"
            disabled={isLoading || !url.trim()}
            className="absolute right-2 px-5 py-2.5 bg-blue-600 hover:bg-blue-500 disabled:bg-slate-700 text-white font-medium text-xs rounded-lg transition flex items-center gap-2 shadow-lg shadow-blue-600/20 disabled:cursor-not-allowed"
          >
            {isLoading ? (
              <>
                <span className="w-4 h-4 border-2 border-white/20 border-t-white rounded-full animate-spin"></span>
                <span>Analyzing...</span>
              </>
            ) : (
              <>
                <span>Investigate</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </form>

        {/* Quick Presets */}
        <div className="mt-4 flex flex-wrap items-center gap-2 pt-2">
          <span className="text-xs text-slate-400 font-mono">Quick Benchmarks:</span>
          {PRESETS.map((p, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => handleSelectPreset(p.url)}
              disabled={isLoading}
              className={`text-xs px-2.5 py-1 rounded-md border font-mono transition flex items-center gap-1.5 ${
                p.type === 'threat'
                  ? 'bg-rose-500/10 border-rose-500/30 text-rose-300 hover:bg-rose-500/20'
                  : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/20'
              }`}
            >
              <span>{p.label}</span>
              <span className="text-[10px] opacity-70">({p.tag})</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
