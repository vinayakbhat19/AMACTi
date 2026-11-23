import React from 'react';
import { AlertTriangle, CheckCircle, ShieldAlert, Sparkles, Building2, CheckSquare } from 'lucide-react';

export default function RiskGauge({ report }) {
  if (!report) return null;

  const score = report.risk_score || 0;
  const verdict = report.overall_verdict || 'SUSPICIOUS';
  const tier = report.risk_tier || 'MEDIUM';
  const confidence = Math.round((report.confidence || 0.85) * 100);

  // SVG Gauge calculations
  const radius = 70;
  const stroke = 12;
  const normalizedRadius = radius - stroke * 0.5;
  const circumference = normalizedRadius * 2 * Math.PI;
  const strokeDashoffset = circumference - (score / 100) * circumference;

  const getColor = () => {
    if (score >= 85) return { stroke: '#EF4444', text: 'text-rose-500', bg: 'bg-rose-500/10 border-rose-500/30' };
    if (score >= 60) return { stroke: '#F97316', text: 'text-orange-500', bg: 'bg-orange-500/10 border-orange-500/30' };
    if (score >= 30) return { stroke: '#F59E0B', text: 'text-amber-500', bg: 'bg-amber-500/10 border-amber-500/30' };
    return { stroke: '#10B981', text: 'text-emerald-500', bg: 'bg-emerald-500/10 border-emerald-500/30' };
  };

  const theme = getColor();

  return (
    <div className="bg-surface border border-borderSubtle rounded-2xl p-6 shadow-xl mb-6">
      <div className="flex flex-col lg:flex-row items-center gap-8 justify-between">
        {/* Left: Gauge + Verdict */}
        <div className="flex flex-col sm:flex-row items-center gap-6">
          <div className="relative w-40 h-40 flex items-center justify-center">
            <svg height="160" width="160" className="transform -rotate-90">
              <circle
                stroke="#1B2340"
                fill="transparent"
                strokeWidth={stroke}
                r={normalizedRadius}
                cx="80"
                cy="80"
              />
              <circle
                stroke={theme.stroke}
                fill="transparent"
                strokeWidth={stroke}
                strokeDasharray={circumference + ' ' + circumference}
                style={{ strokeDashoffset, transition: 'stroke-dashoffset 1s ease-in-out' }}
                strokeLinecap="round"
                r={normalizedRadius}
                cx="80"
                cy="80"
              />
            </svg>
            <div className="absolute flex flex-col items-center justify-center text-center">
              <span className={`text-3xl font-display font-extrabold ${theme.text}`}>
                {score}
              </span>
              <span className="text-[10px] font-mono text-slate-400 uppercase tracking-wider">
                out of 100
              </span>
            </div>
          </div>

          <div className="text-center sm:text-left">
            <div className="flex items-center justify-center sm:justify-start gap-2 mb-2">
              <span className={`px-3 py-1 rounded-full text-xs font-mono font-bold tracking-wider uppercase border ${theme.bg} ${theme.text}`}>
                {verdict} • {tier}
              </span>
              <span className="text-xs font-mono text-slate-400 bg-background px-2.5 py-1 rounded-full border border-borderSubtle">
                {confidence}% Confidence
              </span>
            </div>

            <h2 className="text-xl font-display font-bold text-white tracking-tight">
              {report.domain}
            </h2>

            {report.targeted_brand && (
              <div className="mt-2 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-pink-500/10 border border-pink-500/30 text-pink-400 text-xs font-medium">
                <Building2 className="w-3.5 h-3.5" />
                <span>Detected Target: <strong>{report.targeted_brand}</strong></span>
              </div>
            )}
          </div>
        </div>

        {/* Right: Executive Summary & Recommendations */}
        <div className="flex-1 w-full border-t lg:border-t-0 lg:border-l border-borderSubtle pt-4 lg:pt-0 lg:pl-8">
          <h4 className="text-xs font-mono uppercase text-slate-400 font-semibold tracking-wider mb-2">
            Executive Summary
          </h4>
          <p className="text-sm text-slate-200 leading-relaxed mb-4">
            {report.summary}
          </p>

          <h4 className="text-xs font-mono uppercase text-slate-400 font-semibold tracking-wider mb-2">
            SOC Actionable Recommendations
          </h4>
          <ul className="space-y-1.5">
            {report.recommendations?.map((rec, i) => (
              <li key={i} className="text-xs text-slate-300 flex items-start gap-2">
                <CheckSquare className="w-3.5 h-3.5 text-blue-400 shrink-0 mt-0.5" />
                <span>{rec}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
