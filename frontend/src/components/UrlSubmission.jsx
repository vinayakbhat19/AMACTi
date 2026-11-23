import React, { useState } from 'react';
import { Search, Globe, ShieldAlert, Sparkles, ArrowRight, ShieldCheck, Zap, CornerDownLeft, AlertCircle } from 'lucide-react';

const PRESETS = [
  {
    label: 'Paytm KYC Fraud',
    url: 'http://paytm-kyc-verify-update.top/login.php',
    tag: 'UPI / Wallet Scam',
    type: 'threat',
    tld: '.top'
  },
  {
    label: 'SBI YONO Phishing',
    url: 'http://sbi-reward-points-claim.xyz/sbi/verify',
    tag: 'Banking Clone',
    type: 'threat',
    tld: '.xyz'
  },
  {
    label: 'Income Tax Refund Scam',
    url: 'http://incometax-gov-refund-claim.online/portal',
    tag: 'Govt Portal Spoof',
    type: 'threat',
    tld: '.online'
  },
  {
    label: 'Official SBI Portal',
    url: 'https://onlinesbi.sbi',
    tag: 'Legitimate Bank',
    type: 'benign',
    tld: '.sbi'
  },
  {
    label: 'GitHub Official',
    url: 'https://github.com',
    tag: 'Enterprise Portal',
    type: 'benign',
    tld: '.com'
  }
];

export default function UrlSubmission({ onInvestigate, isLoading }) {
  const [url, setUrl] = useState('');
  const [validationError, setValidationError] = useState('');

  const validateUrl = (value) => {
    if (!value.trim()) return false;
    try {
      const parsed = new URL(value.includes('://') ? value : `http://${value}`);
      return Boolean(parsed.hostname);
    } catch {
      return false;
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const cleanUrl = url.trim();
    if (!cleanUrl || isLoading) return;

    if (!validateUrl(cleanUrl)) {
      setValidationError('Please enter a valid URL or hostname (e.g., https://example.com/login)');
      return;
    }

    setValidationError('');
    onInvestigate(cleanUrl);
  };

  const handleSelectPreset = (presetUrl) => {
    setUrl(presetUrl);
    setValidationError('');
    onInvestigate(presetUrl);
  };

  return (
    <div className="relative overflow-hidden rounded-2xl border border-borderSubtle bg-gradient-to-b from-surface via-surface to-surface2 p-5 sm:p-7 shadow-subtle transition-all duration-200">
      {/* Background glow accent */}
      <div className="absolute top-0 right-1/4 -mt-16 w-80 h-32 bg-sky-500/10 rounded-full blur-3xl pointer-events-none"></div>

      <div className="relative z-10 space-y-5">
        {/* Title row */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-display font-bold text-white tracking-tight">
                Target URL Investigation Console
              </h2>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 font-semibold uppercase tracking-wider">
                Arbitrary URL Ingestion Active
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-1">
              Paste <span className="text-sky-300 font-medium">any arbitrary internet link, domain, or IP</span>. The 9-agent pipeline executes real-time Playwright capture, live lexical entropy, MCP reconnaissance, and Gemini tribunal debate on zero-shot unseen targets.
            </p>
          </div>

          <div className="flex items-center gap-2 text-[11px] font-mono text-slate-400">
            <span className="flex items-center gap-1 text-slate-300">
              <Zap className="w-3.5 h-3.5 text-amber-400" />
              <span>4-Wave Execution</span>
            </span>
          </div>
        </div>

        {/* Input Bar Form */}
        <form onSubmit={handleSubmit} className="space-y-2">
          <div className="relative flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <div className="relative flex-1 group">
              <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400 group-focus-within:text-sky-400 transition-colors">
                <Globe className="w-4 h-4" />
              </div>

              <input
                type="text"
                value={url}
                onChange={(e) => {
                  setUrl(e.target.value);
                  if (validationError) setValidationError('');
                }}
                disabled={isLoading}
                placeholder="Paste ANY link to inspect (e.g. https://domain.com/login, http://scam.xyz/claim, https://github.com)..."
                className="w-full pl-10 pr-24 py-3 bg-background/90 text-slate-100 placeholder-slate-500 text-sm font-mono rounded-xl border border-surfaceBorder focus:border-sky-500/60 focus:ring-2 focus:ring-sky-500/20 focus:outline-none transition disabled:opacity-50"
              />

              {url && (
                <button
                  type="button"
                  onClick={() => setUrl('')}
                  className="absolute inset-y-0 right-3 my-auto text-xs font-mono text-slate-500 hover:text-slate-300 px-2 py-0.5 rounded hover:bg-surface2 transition"
                >
                  Clear
                </button>
              )}
            </div>

            <button
              type="submit"
              disabled={isLoading || !url.trim()}
              className="px-6 py-3 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-400 hover:to-blue-500 text-white font-medium text-sm flex items-center justify-center gap-2 shadow-glow-cyan transition-all disabled:opacity-50 disabled:pointer-events-none active:scale-[0.98]"
            >
              {isLoading ? (
                <>
                  <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"></span>
                  <span>Investigating...</span>
                </>
              ) : (
                <>
                  <Search className="w-4 h-4" />
                  <span>Execute Analysis</span>
                  <CornerDownLeft className="w-3.5 h-3.5 opacity-60 hidden sm:inline" />
                </>
              )}
            </button>
          </div>

          {validationError && (
            <p className="text-xs font-mono text-rose-400 flex items-center gap-1.5 pt-1">
              <AlertCircle className="w-3.5 h-3.5" />
              {validationError}
            </p>
          )}
        </form>

        {/* Quick Benchmark Presets */}
        <div className="pt-2 border-t border-borderSubtle">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-2.5">
            <span className="text-[11px] font-mono uppercase tracking-wider text-slate-400 font-semibold flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-purple-400" />
              India-CTI Verified Benchmarks & Phishing Clones:
            </span>
            <span className="text-[10px] font-mono text-slate-500">
              Click any sample for instant end-to-end audit
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {PRESETS.map((preset) => {
              const isThreat = preset.type === 'threat';
              return (
                <button
                  key={preset.label}
                  type="button"
                  disabled={isLoading}
                  onClick={() => handleSelectPreset(preset.url)}
                  className={`group px-3 py-1.5 rounded-lg text-xs font-mono border transition-all flex items-center gap-2 active:scale-95 ${
                    isThreat
                      ? 'bg-rose-500/5 hover:bg-rose-500/15 border-rose-500/30 text-rose-300 hover:text-white hover:border-rose-500/60'
                      : 'bg-emerald-500/5 hover:bg-emerald-500/15 border-emerald-500/30 text-emerald-300 hover:text-white hover:border-emerald-500/60'
                  }`}
                >
                  <span className={`w-1.5 h-1.5 rounded-full ${isThreat ? 'bg-rose-400' : 'bg-emerald-400'} group-hover:scale-125 transition-transform`}></span>
                  <span className="font-medium text-slate-200 group-hover:text-white">{preset.label}</span>
                  <span className={`text-[10px] px-1 rounded ${isThreat ? 'bg-rose-500/20 text-rose-300' : 'bg-emerald-500/20 text-emerald-300'}`}>
                    {preset.tld}
                  </span>
                  <ArrowRight className="w-3 h-3 opacity-0 group-hover:opacity-100 -ml-1 transition-opacity" />
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
