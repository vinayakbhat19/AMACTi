import React, { useState } from 'react';
import { Eye, ShieldAlert, KeyRound, AlertTriangle, MonitorCheck, LayoutTemplate, Sparkles, ExternalLink, Lock, CheckCircle2 } from 'lucide-react';

export default function VisualPreview({ visualEvidence, domain, screenshotDataUri }) {
  if (!visualEvidence) return null;

  const raw = visualEvidence.raw_metrics || {};
  const isSpoofed = !raw.domain_brand_match;
  const brand = raw.detected_brand || 'None Detected';
  const hasCredForm = raw.has_credential_form;
  const harvestingFields = raw.harvesting_fields || [];
  const urgencyDetected = raw.visual_urgency_detected;
  const visualScore = Math.round((visualEvidence.risk_score || 0) * 100);

  return (
    <div className="bg-surface border border-borderSubtle rounded-2xl p-6 shadow-subtle relative overflow-hidden">
      {/* Background ambient glow */}
      <div className="absolute top-0 right-1/4 w-80 h-40 bg-purple-500/5 rounded-full blur-3xl pointer-events-none"></div>

      {/* Header */}
      <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6 pb-4 border-b border-borderSubtle">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-purple-500/10 border border-purple-500/30 text-purple-400 flex items-center justify-center shadow-glow-purple">
            <Eye className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-base font-display font-bold text-white tracking-tight">
                Visual Brand Spoofing & DOM Form Inspection
              </h3>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-purple-500/15 border border-purple-500/40 text-purple-300 font-bold uppercase tracking-wider flex items-center gap-1">
                <Sparkles className="w-2.5 h-2.5" />
                Novel Contribution 2
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Headless Chromium browser captures live screen viewports and inspects HTML forms for credential harvesting and brand mimicry.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <span className="text-[11px] font-mono text-slate-300 bg-surface2 px-2.5 py-1 rounded-lg border border-borderSubtle">
            Visual Threat Contribution: <strong className="text-rose-400">{visualScore}/100</strong>
          </span>
        </div>
      </div>

      <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Simulated Web Viewport Browser Frame (7 Cols) */}
        <div className="lg:col-span-7 bg-background rounded-xl border border-surfaceBorder overflow-hidden flex flex-col shadow-inner">
          {/* Browser Chrome Header */}
          <div className="bg-surface2/90 px-4 py-2.5 border-b border-borderSubtle flex items-center justify-between text-xs font-mono text-slate-400">
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-rose-500/80"></span>
                <span className="w-2.5 h-2.5 rounded-full bg-amber-500/80"></span>
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500/80"></span>
              </div>
              <div className="flex items-center gap-1.5 ml-2 px-2.5 py-0.5 bg-background rounded-md border border-borderSubtle text-[11px] text-slate-300 max-w-xs truncate">
                <Lock className="w-3 h-3 text-slate-500 shrink-0" />
                <span className="truncate">{domain}</span>
              </div>
            </div>
            <span className="text-[10px] font-mono text-emerald-400 flex items-center gap-1 font-semibold">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
              HEADLESS CAPTURE
            </span>
          </div>

          {/* Viewport Screen Content */}
          <div className="p-4 flex-1 flex flex-col justify-center items-center bg-black/50 min-h-[260px]">
            {screenshotDataUri ? (
              <div className="w-full relative group">
                <img
                  src={screenshotDataUri}
                  alt={`Screen capture of ${domain}`}
                  className="w-full h-auto max-h-[340px] object-contain rounded-lg border border-borderSubtle shadow-xl mx-auto"
                />
                <div className="absolute bottom-2 right-2 px-2 py-0.5 rounded bg-black/80 text-[10px] font-mono text-slate-400 border border-white/10">
                  1280 × 800 Live Viewport
                </div>
              </div>
            ) : isSpoofed ? (
              /* Simulated DOM inspection when screenshot not stored */
              <div className="w-full max-w-sm space-y-3.5 my-auto">
                <div className="p-3 bg-surface2/90 border border-sky-500/30 rounded-xl flex items-center justify-between">
                  <span className="text-xs font-bold text-sky-300 font-display flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-sky-400"></span>
                    {brand} Secure Gateway (Spoofed Mock)
                  </span>
                  <span className="text-[9px] px-2 py-0.5 rounded bg-sky-600/20 text-sky-200 font-mono">
                    PORTAL CLONE
                  </span>
                </div>

                {urgencyDetected && (
                  <div className="p-2.5 bg-rose-500/10 border border-rose-500/30 rounded-xl text-xs text-rose-300 flex items-center gap-2 text-left">
                    <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                    <span className="leading-tight">Urgent Pressure: Account suspension notice in 24 hours.</span>
                  </div>
                )}

                <div className="space-y-2 text-left bg-surface/80 p-3 rounded-xl border border-surfaceBorder">
                  <span className="text-[10px] font-mono text-slate-400 uppercase tracking-wider block">
                    Detected Harvest Input Fields:
                  </span>
                  {harvestingFields.map((field, idx) => (
                    <div key={idx} className="space-y-1">
                      <span className="text-[10px] text-slate-300 font-mono flex items-center justify-between">
                        <span>{field}</span>
                        <span className="text-rose-400 text-[9px]">SENSITIVE TARGET</span>
                      </span>
                      <div className="h-7 w-full bg-background border border-borderSubtle rounded-lg px-2.5 text-[11px] text-slate-500 flex items-center font-mono">
                        ••••••••••••••••
                      </div>
                    </div>
                  ))}
                  <div className="h-8 w-full bg-sky-600/80 rounded-lg flex items-center justify-center text-xs font-semibold text-white mt-2">
                    Submit & Proceed
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-2 text-center p-6">
                <MonitorCheck className="w-12 h-12 text-emerald-400 mx-auto" />
                <h4 className="font-semibold text-white text-sm">Verified Corporate Identity</h4>
                <p className="text-xs text-slate-400 max-w-xs leading-relaxed">
                  Official styles, mutual SSL authority, and legitimate domain identity verified without deceptive impersonation.
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Right: Heuristic Metrics & Harvester Cards (5 Cols) */}
        <div className="lg:col-span-5 flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            {/* Targeted Entity Card */}
            <div className={`p-4 rounded-xl border ${isSpoofed ? 'bg-rose-500/10 border-rose-500/30' : 'bg-emerald-500/10 border-emerald-500/30'}`}>
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
                  Targeted Financial / Brand Entity
                </span>
                <span className={`text-[10px] font-mono px-2 py-0.5 rounded-full font-bold uppercase ${isSpoofed ? 'bg-rose-500/20 text-rose-300' : 'bg-emerald-500/20 text-emerald-300'}`}>
                  {isSpoofed ? 'BRAND SPOOFING DETECTED' : 'OFFICIAL ORIGIN'}
                </span>
              </div>
              <div className="text-lg font-display font-bold text-white">
                {brand}
              </div>
              {isSpoofed && (
                <p className="text-xs text-rose-300 mt-1 leading-relaxed">
                  Logo and trademark assets rendered on unauthorized domain <strong>{domain}</strong>.
                </p>
              )}
            </div>

            {/* Credential Harvesting Card */}
            {hasCredForm && (
              <div className="p-4 rounded-xl border bg-amber-500/10 border-amber-500/30">
                <div className="flex items-center gap-2 mb-2 text-amber-300">
                  <KeyRound className="w-4 h-4" />
                  <span className="text-xs font-display font-bold">Credential Harvesting Mechanism</span>
                </div>
                <p className="text-xs text-slate-300 mb-2 leading-relaxed">
                  HTML form targets high-value financial & banking authentication parameters:
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {harvestingFields.map((f, i) => (
                    <span key={i} className="text-[10px] px-2 py-0.5 rounded-md bg-background border border-amber-500/40 text-amber-200 font-mono">
                      {f}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Urgency Pressure Card */}
            {urgencyDetected && (
              <div className="p-3.5 rounded-xl border bg-purple-500/10 border-purple-500/30 flex items-start gap-2.5 text-xs text-purple-200">
                <AlertTriangle className="w-4 h-4 text-purple-400 shrink-0 mt-0.5" />
                <span className="leading-snug">
                  Coercive urgency tactics detected: Countdown timers or urgent KYC account-suspension threats.
                </span>
              </div>
            )}
          </div>

          <div className="text-[11px] font-mono text-slate-400 flex items-center justify-between pt-3 border-t border-borderSubtle">
            <span>Playwright DOM Extraction</span>
            <span className="text-emerald-400 flex items-center gap-1 font-medium">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Vision Verified
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
