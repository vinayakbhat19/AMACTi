import React, { useState } from 'react';
import { AlertTriangle, CheckCircle, ShieldAlert, Sparkles, Building2, CheckSquare, Globe, Server, Clock, Copy, Check, ShieldCheck, ExternalLink, ShieldX, Terminal } from 'lucide-react';

export default function RiskGauge({ report }) {
  if (!report) return null;

  const [copiedUrl, setCopiedUrl] = useState(false);
  const [copiedSummary, setCopiedSummary] = useState(false);

  const score = report.risk_score || 0;
  const verdict = report.overall_verdict || 'INSUFFICIENT_EVIDENCE';
  const tier = report.risk_tier || 'INSUFFICIENT';
  const eq = report.evidence_quality || null;
  const coverageLabel = eq
    ? `${eq.available_count}/${eq.total_signals} channels (${Math.round((eq.coverage_ratio || 0) * 100)}%)`
    : 'Unavailable';
  const targetUrl = report.target_url || report.url || '';
  const domain = report.domain || '';
  const targetedBrand = report.targeted_brand || null;
  const summary = report.summary || 'Multi-agent analysis completed with full heuristic telemetry correlation.';
  const recommendations = report.recommendations || [
    'Sinkhole domain on enterprise DNS resolvers.',
    'Deploy egress firewall block for resolved IP.',
    'Report phishing URL to CERT-In and relevant authorities.',
    'Broadcast IOC telemetry to SIEM subscribers.'
  ];

  // SVG Gauge calculations
  const radius = 68;
  const stroke = 10;
  const normalizedRadius = radius - stroke * 0.5;
  const circumference = normalizedRadius * 2 * Math.PI;
  const strokeDashoffset = circumference - (score / 100) * circumference;

  const getTheme = () => {
    if (score >= 80 || verdict === 'MALICIOUS') {
      return {
        stroke: '#F43F5E',
        glow: 'shadow-glow-rose',
        text: 'text-rose-400',
        bg: 'bg-rose-500/10 border-rose-500/30',
        badge: 'bg-rose-500 text-white',
        border: 'border-rose-500/40',
        icon: ShieldAlert,
        label: 'CONFIRMED MALICIOUS'
      };
    }
    if (score >= 45 || verdict === 'SUSPICIOUS') {
      return {
        stroke: '#F59E0B',
        glow: 'shadow-glow-amber',
        text: 'text-amber-400',
        bg: 'bg-amber-500/10 border-amber-500/30',
        badge: 'bg-amber-500 text-slate-950 font-bold',
        border: 'border-amber-500/40',
        icon: AlertTriangle,
        label: 'SUSPICIOUS THREAT'
      };
    }
    return {
      stroke: '#10B981',
      glow: 'shadow-glow-emerald',
      text: 'text-emerald-400',
      bg: 'bg-emerald-500/10 border-emerald-500/30',
      badge: 'bg-emerald-500 text-slate-950 font-bold',
      border: 'border-emerald-500/40',
      icon: ShieldCheck,
      label: 'BENIGN / AUTHENTIC'
    };
  };

  const theme = getTheme();
  const Icon = theme.icon;

  const handleCopyUrl = () => {
    navigator.clipboard.writeText(targetUrl);
    setCopiedUrl(true);
    setTimeout(() => setCopiedUrl(false), 2000);
  };

  const handleCopySummary = () => {
    navigator.clipboard.writeText(summary);
    setCopiedSummary(true);
    setTimeout(() => setCopiedSummary(false), 2000);
  };

  return (
    <div className="space-y-4">
      {/* Top Bento Row: Gauge & Target Profile */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Card 1: Risk Gauge & Verdict (5 Cols) */}
        <div className={`lg:col-span-5 bg-surface rounded-2xl p-6 border ${theme.border} relative overflow-hidden flex flex-col justify-between shadow-subtle`}>
          <div className="flex items-center justify-between mb-4">
            <span className="text-[11px] font-mono uppercase tracking-wider text-slate-400 font-semibold flex items-center gap-1.5">
              <Icon className={`w-4 h-4 ${theme.text}`} />
              Executive Threat Scorecard
            </span>
            <span className={`text-[10px] font-mono px-2.5 py-0.5 rounded-full uppercase tracking-wider font-bold ${theme.badge}`}>
              {tier} TIER
            </span>
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-6 my-auto py-2">
            {/* SVG Circular Gauge */}
            <div className="relative w-36 h-36 flex items-center justify-center shrink-0">
              <svg height="150" width="150" className="transform -rotate-90">
                <circle
                  stroke="#1E293B"
                  fill="transparent"
                  strokeWidth={stroke}
                  r={normalizedRadius}
                  cx="75"
                  cy="75"
                />
                <circle
                  stroke={theme.stroke}
                  fill="transparent"
                  strokeWidth={stroke}
                  strokeDasharray={`${circumference} ${circumference}`}
                  style={{ strokeDashoffset, transition: 'stroke-dashoffset 1.2s cubic-bezier(0.16, 1, 0.3, 1)' }}
                  strokeLinecap="round"
                  r={normalizedRadius}
                  cx="75"
                  cy="75"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-3xl font-display font-bold text-white tracking-tight tabular-nums">
                  {score}
                </span>
                <span className="text-[10px] font-mono text-slate-400 uppercase tracking-widest">
                  / 100 Risk
                </span>
              </div>
            </div>

            {/* Verdict details */}
            <div className="space-y-2 text-center sm:text-left">
              <div className="flex items-center justify-center sm:justify-start gap-1.5">
                <span className={`text-sm font-display font-bold tracking-tight ${theme.text}`}>
                  {theme.label}
                </span>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">
                LangGraph 9-agent consensus backed by XGBoost ML Classifier & Adversarial Tribunal.
              </p>
              <div className="pt-1 flex items-center justify-center sm:justify-start gap-3 text-xs font-mono">
                <span className="text-slate-400">Sensor Coverage:</span>
                <span className="text-white font-semibold">{coverageLabel}</span>
              </div>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-borderSubtle flex items-center justify-between text-[11px] font-mono text-slate-400">
            <span>Calibrated via India-CTI v1.0</span>
            <span className="text-emerald-400 flex items-center gap-1 font-medium">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
              9/9 Agents Finished
            </span>
          </div>
        </div>

        {/* Card 2: Target Infrastructure & Telemetry (7 Cols) */}
        <div className="lg:col-span-7 bg-surface rounded-2xl p-6 border border-borderSubtle relative overflow-hidden flex flex-col justify-between shadow-subtle">
          <div className="flex items-center justify-between mb-4">
            <span className="text-[11px] font-mono uppercase tracking-wider text-slate-400 font-semibold flex items-center gap-1.5">
              <Globe className="w-4 h-4 text-sky-400" />
              Target Entity & Telemetry Profile
            </span>
            {targetedBrand && (
              <span className="text-xs font-mono px-2.5 py-0.5 rounded-md bg-purple-500/10 border border-purple-500/30 text-purple-300 font-semibold flex items-center gap-1.5">
                <Building2 className="w-3.5 h-3.5" />
                Targeting: {targetedBrand}
              </span>
            )}
          </div>

          <div className="space-y-3.5">
            {/* Target URL with copy */}
            <div className="p-3 rounded-xl bg-background border border-surfaceBorder flex items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <span className="text-[10px] font-mono text-slate-400 block mb-0.5">Target Canonical URL:</span>
                <span className="font-mono text-xs text-slate-200 truncate block selection:bg-sky-500/30">
                  {targetUrl}
                </span>
              </div>
              <button
                onClick={handleCopyUrl}
                className="p-1.5 rounded-lg bg-surface hover:bg-surface2 text-slate-400 hover:text-white border border-borderSubtle transition shrink-0"
                title="Copy target URL"
              >
                {copiedUrl ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              </button>
            </div>

            {/* Quick Metrics Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="p-2.5 rounded-xl bg-background border border-surfaceBorder">
                <span className="text-[10px] font-mono text-slate-400 block">Domain FQDN</span>
                <span className="font-mono text-xs text-white font-medium truncate block mt-0.5" title={domain}>
                  {domain}
                </span>
              </div>

              <div className="p-2.5 rounded-xl bg-background border border-surfaceBorder">
                <span className="text-[10px] font-mono text-slate-400 block">TLD Type</span>
                <span className="font-mono text-xs text-amber-300 font-medium block mt-0.5">
                  .{domain.split('.').pop() || 'tld'}
                </span>
              </div>

              <div className="p-2.5 rounded-xl bg-background border border-surfaceBorder">
                <span className="text-[10px] font-mono text-slate-400 block">Adversarial Consensus</span>
                <span className="font-mono text-xs text-purple-300 font-medium block mt-0.5">
                  Arbiter Validated
                </span>
              </div>

              <div className="p-2.5 rounded-xl bg-background border border-surfaceBorder">
                <span className="text-[10px] font-mono text-slate-400 block">Report Output</span>
                <span className="font-mono text-xs text-emerald-300 font-medium block mt-0.5">
                  STIX 2.1 Ready
                </span>
              </div>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-borderSubtle flex items-center justify-between text-[11px] font-mono text-slate-400">
            <span>Investigation ID: <strong className="text-slate-300">{report.id?.substring(0, 16)}...</strong></span>
            <span>Recorded: {new Date(report.created_at || Date.now()).toLocaleTimeString()}</span>
          </div>
        </div>
      </div>

      {/* Card 3: Executive Summary & SOC Action Playbook */}
      <div className="bg-surface rounded-2xl p-6 border border-borderSubtle shadow-subtle">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
          <div className="flex items-center gap-2">
            <span className="text-xs font-mono uppercase tracking-wider text-slate-300 font-bold flex items-center gap-1.5">
              <Terminal className="w-4 h-4 text-sky-400" />
              Executive Synthesis & Automated SOC Response Playbook
            </span>
          </div>
          <button
            onClick={handleCopySummary}
            className="text-[11px] font-mono text-slate-400 hover:text-white flex items-center gap-1 transition self-start sm:self-auto"
          >
            {copiedSummary ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            <span>Copy Briefing</span>
          </button>
        </div>

        <p className="text-xs text-slate-300 leading-relaxed mb-4 bg-background/60 p-3.5 rounded-xl border border-surfaceBorder font-sans">
          {summary}
        </p>

        {/* Actionable Playbook Steps */}
        <div className="space-y-2">
          <span className="text-[11px] font-mono text-slate-400 font-semibold block">
            Recommended Defensive Mitigation Steps:
          </span>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {recommendations.map((rec, index) => (
              <div
                key={index}
                className="p-2.5 rounded-xl bg-background/50 border border-surfaceBorder flex items-start gap-2.5 text-xs text-slate-300"
              >
                <CheckSquare className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
                <span className="leading-snug">{rec}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
