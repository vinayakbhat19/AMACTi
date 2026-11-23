import React from 'react';
import { Eye, ShieldAlert, KeyRound, AlertTriangle, MonitorCheck, LayoutTemplate } from 'lucide-react';

export default function VisualPreview({ visualEvidence, domain, screenshotDataUri }) {
  if (!visualEvidence) return null;

  const raw = visualEvidence.raw_metrics || {};
  const isSpoofed = !raw.domain_brand_match;
  const brand = raw.detected_brand || 'None Detected';
  const hasCredForm = raw.has_credential_form;
  const harvestingFields = raw.harvesting_fields || [];
  const urgencyDetected = raw.visual_urgency_detected;

  return (
    <div className="bg-surface border border-pink-500/30 rounded-2xl p-6 shadow-xl mb-6">
      <div className="flex items-center gap-2 mb-4">
        <div className="p-2 rounded-lg bg-pink-500/20 text-pink-400 border border-pink-500/30">
          <Eye className="w-5 h-5" />
        </div>
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-base font-display font-bold text-white">
              Real-Time Visual Analysis & Screen Verification
            </h3>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-pink-500/10 border border-pink-500/40 text-pink-400 font-bold">
              ★ Playwright + GPT-4o Vision
            </span>
          </div>
          <p className="text-xs text-slate-400">
            Headless Chromium browser captures live screen viewports & DOM, analyzed via GPT-4o Vision for deceptive brand spoofing.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Left: Real-Time Web Viewport Preview */}
        <div className="bg-background rounded-xl border border-borderSubtle overflow-hidden flex flex-col">
          <div className="bg-surface2 px-4 py-2 border-b border-borderSubtle flex items-center justify-between text-xs font-mono text-slate-400">
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-rose-500/80"></span>
              <span className="w-2.5 h-2.5 rounded-full bg-amber-500/80"></span>
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500/80"></span>
            </div>
            <span className="truncate max-w-xs text-[11px] text-slate-300">{domain}</span>
            <span className="text-[10px] text-emerald-400 font-semibold">● LIVE SCREENSHOT</span>
          </div>

          <div className="p-3 flex-1 flex flex-col justify-center items-center bg-black/40 min-h-[240px]">
            {screenshotDataUri ? (
              <div className="w-full relative group">
                <img
                  src={screenshotDataUri}
                  alt={`Real-time screen capture of ${domain}`}
                  className="w-full h-auto max-h-[360px] object-contain rounded-lg border border-borderSubtle shadow-xl"
                />
                <div className="absolute bottom-2 right-2 px-2 py-0.5 rounded bg-black/80 text-[9px] font-mono text-slate-400 border border-white/10">
                  1280x800 Viewport
                </div>
              </div>
            ) : isSpoofed ? (
              <div className="w-full max-w-sm space-y-4">
                {/* Fake header simulation */}
                <div className="p-3 bg-blue-950/40 border border-blue-500/30 rounded-lg flex items-center justify-between">
                  <span className="text-xs font-bold text-blue-300 font-display">{brand}</span>
                  <span className="text-[10px] px-2 py-0.5 rounded bg-blue-600/30 text-blue-200 font-mono">PORTAL</span>
                </div>

                {urgencyDetected && (
                  <div className="p-2 bg-rose-500/10 border border-rose-500/30 rounded text-[11px] text-rose-300 flex items-center gap-1.5 text-left">
                    <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                    <span>Urgent: KYC verification required within 24 hours to prevent account block!</span>
                  </div>
                )}

                {/* Harvesting input fields */}
                <div className="space-y-2 text-left">
                  {harvestingFields.map((field, idx) => (
                    <div key={idx} className="space-y-1">
                      <span className="text-[10px] text-slate-400 font-mono">{field}</span>
                      <div className="h-7 w-full bg-surface border border-borderSubtle rounded px-2 text-[10px] text-slate-500 flex items-center">
                        ••••••••••••••••
                      </div>
                    </div>
                  ))}
                  <div className="h-8 w-full bg-blue-600/80 rounded flex items-center justify-center text-xs font-semibold text-white mt-2">
                    Submit & Verify
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                <MonitorCheck className="w-10 h-10 text-emerald-400 mx-auto" />
                <h4 className="font-semibold text-white text-sm">Verified Corporate Branding</h4>
                <p className="text-xs text-slate-400 max-w-xs">
                  Official styles, mutual SSL authority, and legitimate domain identity verified.
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Right: Detected Indicators Card */}
        <div className="space-y-4 flex flex-col justify-between">
          <div className="space-y-3">
            <div className={`p-4 rounded-xl border ${isSpoofed ? 'bg-rose-500/10 border-rose-500/30' : 'bg-emerald-500/10 border-emerald-500/30'}`}>
              <div className="flex items-center justify-between mb-1">
                <span className="text-xs font-mono uppercase text-slate-400">Targeted Entity</span>
                <span className={`text-[10px] font-mono px-2 py-0.5 rounded-full font-bold uppercase ${isSpoofed ? 'bg-rose-500/20 text-rose-300' : 'bg-emerald-500/20 text-emerald-300'}`}>
                  {isSpoofed ? 'BRAND SPOOFING DETECTED' : 'OFFICIAL ORIGIN'}
                </span>
              </div>
              <div className="text-base font-display font-bold text-white">
                {brand}
              </div>
              {isSpoofed && (
                <p className="text-xs text-rose-300 mt-1">
                  Logo and brand assets displayed on domain <strong>{domain}</strong> which is NOT authorized by {brand}.
                </p>
              )}
            </div>

            {hasCredForm && (
              <div className="p-4 rounded-xl border bg-amber-500/10 border-amber-500/30">
                <div className="flex items-center gap-2 mb-2 text-amber-300">
                  <KeyRound className="w-4 h-4" />
                  <span className="text-xs font-display font-bold">Credential Harvesting Mechanism</span>
                </div>
                <p className="text-xs text-slate-300 mb-2">
                  Form targets the following high-value financial authentication parameters:
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {harvestingFields.map((f, i) => (
                    <span key={i} className="text-[11px] px-2 py-0.5 rounded bg-background border border-amber-500/40 text-amber-200 font-mono">
                      {f}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="text-[11px] font-mono text-slate-400 flex items-center justify-between pt-2 border-t border-borderSubtle">
            <span>Visual Risk Contribution:</span>
            <span className="font-bold text-white text-xs">{Math.round(visualEvidence.risk_score * 100)}/100</span>
          </div>
        </div>
      </div>
    </div>
  );
}
