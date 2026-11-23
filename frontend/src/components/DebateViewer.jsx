import React from 'react';
import { Scale, ShieldAlert, ShieldCheck, Gavel, Sparkles, Quote, CheckCircle2, AlertOctagon, HelpCircle } from 'lucide-react';

export default function DebateViewer({ debateTurns, consensusVerdict }) {
  if (!debateTurns || debateTurns.length === 0) return null;

  return (
    <div className="bg-surface border border-borderSubtle rounded-2xl p-6 shadow-subtle relative overflow-hidden">
      {/* Background ambient gradient */}
      <div className="absolute top-0 left-1/3 w-80 h-40 bg-purple-500/5 rounded-full blur-3xl pointer-events-none"></div>

      {/* Header */}
      <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6 pb-4 border-b border-borderSubtle">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-purple-500/10 border border-purple-500/30 text-purple-400 flex items-center justify-center shadow-glow-purple">
            <Scale className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-base font-display font-bold text-white tracking-tight">
                Adversarial Debate & Verification Tribunal
              </h3>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-purple-500/15 border border-purple-500/40 text-purple-300 font-bold uppercase tracking-wider flex items-center gap-1">
                <Sparkles className="w-2.5 h-2.5" />
                Novel Contribution 1
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Dual adversarial sub-agents cross-examine evidence before the Chief Arbiter rules, mitigating SOC alert fatigue and false positives.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <span className="text-[11px] font-mono text-slate-400 bg-surface2 px-2.5 py-1 rounded-lg border border-borderSubtle flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-purple-400"></span>
            3 Tribunal Rounds
          </span>
        </div>
      </div>

      {/* 3 Advocate Columns */}
      <div className="relative z-10 grid grid-cols-1 lg:grid-cols-3 gap-4">
        {debateTurns.map((turn, idx) => {
          const isProsecutor = turn.speaker === 'Prosecutor' || turn.role?.toLowerCase().includes('malicious');
          const isDefender = turn.speaker === 'Defender' || turn.role?.toLowerCase().includes('benign');
          const isArbiter = turn.speaker === 'Chief Arbiter' || turn.role?.toLowerCase().includes('arbiter') || (!isProsecutor && !isDefender);

          const theme = isProsecutor
            ? {
                border: 'border-rose-500/30 hover:border-rose-500/50',
                bg: 'bg-rose-500/[0.04]',
                badge: 'bg-rose-500/20 text-rose-300 border-rose-500/40',
                iconBg: 'bg-rose-500/20 text-rose-400 border-rose-500/40',
                icon: ShieldAlert,
                label: 'PROSECUTOR (MALICIOUS ADVOCATE)',
                meterBg: 'bg-rose-500',
              }
            : isDefender
            ? {
                border: 'border-sky-500/30 hover:border-sky-500/50',
                bg: 'bg-sky-500/[0.04]',
                badge: 'bg-sky-500/20 text-sky-300 border-sky-500/40',
                iconBg: 'bg-sky-500/20 text-sky-400 border-sky-500/40',
                icon: ShieldCheck,
                label: 'DEFENDER (BENIGN ADVOCATE)',
                meterBg: 'bg-sky-500',
              }
            : {
                border: 'border-amber-500/40 hover:border-amber-500/60 shadow-glow-amber',
                bg: 'bg-amber-500/[0.06]',
                badge: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
                iconBg: 'bg-amber-500/20 text-amber-400 border-amber-500/40',
                icon: Gavel,
                label: 'CHIEF ARBITER (CONSENSUS RULING)',
                meterBg: 'bg-amber-400',
              };

          const Icon = theme.icon;
          const confPercent = Math.round((turn.confidence || 0.85) * 100);

          return (
            <div
              key={idx}
              className={`rounded-2xl border ${theme.border} ${theme.bg} p-5 flex flex-col justify-between transition-all duration-200 relative group`}
            >
              <div>
                {/* Speaker Header */}
                <div className="flex items-center justify-between gap-2 mb-3.5 pb-2.5 border-b border-borderSubtle">
                  <div className="flex items-center gap-2.5">
                    <div className={`p-1.5 rounded-lg border ${theme.iconBg}`}>
                      <Icon className="w-4 h-4" />
                    </div>
                    <div>
                      <span className="font-display font-bold text-white text-sm block">
                        {turn.speaker}
                      </span>
                      <span className="text-[9px] font-mono text-slate-400 uppercase tracking-wider block">
                        {turn.role || (isArbiter ? 'Consensus Judge' : 'Sub-agent')}
                      </span>
                    </div>
                  </div>

                  <span className={`text-[10px] font-mono px-2 py-0.5 rounded-md font-semibold border ${theme.badge}`}>
                    {confPercent}% Conf
                  </span>
                </div>

                {/* Argument text with quote accent */}
                <div className="relative mb-4">
                  <Quote className="w-5 h-5 text-slate-600/40 absolute -top-1.5 -left-1 pointer-events-none" />
                  <p className="text-xs text-slate-200 leading-relaxed font-sans pl-4 italic">
                    "{turn.argument}"
                  </p>
                </div>
              </div>

              {/* Cited Evidence & Confidence Bar */}
              <div className="space-y-3 pt-3 border-t border-borderSubtle">
                {turn.cited_evidence && turn.cited_evidence.length > 0 && (
                  <div>
                    <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400 font-semibold block mb-1.5">
                      Cited Hard Evidence:
                    </span>
                    <div className="flex flex-wrap gap-1">
                      {turn.cited_evidence.map((ev, i) => (
                        <span
                          key={i}
                          className="text-[10px] px-2 py-0.5 rounded-md bg-background/80 border border-borderSubtle text-slate-300 font-mono"
                        >
                          {ev}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {/* Confidence Bar */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[10px] font-mono text-slate-400">
                    <span>Advocate Conviction</span>
                    <span className="font-bold text-slate-200">{confPercent}%</span>
                  </div>
                  <div className="w-full h-1.5 bg-background rounded-full overflow-hidden border border-borderSubtle">
                    <div
                      className={`h-full ${theme.meterBg} transition-all duration-500`}
                      style={{ width: `${confPercent}%` }}
                    ></div>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Consensus Summary Banner */}
      {consensusVerdict && (
        <div className="mt-4 p-4 rounded-xl bg-surface2/90 border border-amber-500/30 flex items-start gap-3">
          <Gavel className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <span className="text-xs font-mono uppercase tracking-wider text-amber-300 font-bold block">
              Chief Arbiter Certified Resolution:
            </span>
            <p className="text-xs text-slate-300 leading-relaxed font-sans">
              {consensusVerdict}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
