import React from 'react';
import { Scale, ShieldAlert, ShieldCheck, Gavel, Sparkles } from 'lucide-react';

export default function DebateViewer({ debateTurns, consensusVerdict }) {
  if (!debateTurns || debateTurns.length === 0) return null;

  return (
    <div className="bg-surface border border-pink-500/30 rounded-2xl p-6 shadow-xl mb-6 relative overflow-hidden">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <div className="p-2 rounded-lg bg-pink-500/20 text-pink-400 border border-pink-500/30">
            <Scale className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-base font-display font-bold text-white">
                Adversarial Debate & Verification Tribunal
              </h3>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-pink-500/10 border border-pink-500/40 text-pink-400 font-bold">
                ★ Core Novelty
              </span>
            </div>
            <p className="text-xs text-slate-400">
              Autonomous sub-agents argue prosecution vs defense to weed out false positives and substantiate verdicts.
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {debateTurns.map((turn, idx) => {
          const isProsecutor = turn.speaker === 'Prosecutor';
          const isDefender = turn.speaker === 'Defender';
          const isArbiter = turn.speaker === 'Chief Arbiter';

          const cardBorder = isProsecutor
            ? 'border-rose-500/40 bg-rose-500/5'
            : isDefender
            ? 'border-blue-500/40 bg-blue-500/5'
            : 'border-emerald-500/40 bg-emerald-500/5';

          const badgeBg = isProsecutor
            ? 'bg-rose-500/20 text-rose-300 border-rose-500/40'
            : isDefender
            ? 'bg-blue-500/20 text-blue-300 border-blue-500/40'
            : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40';

          const Icon = isProsecutor ? ShieldAlert : isDefender ? ShieldCheck : Gavel;

          return (
            <div
              key={idx}
              className={`rounded-xl border p-4 flex flex-col justify-between ${cardBorder}`}
            >
              <div>
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <Icon className="w-4 h-4 text-white" />
                    <span className="font-display font-bold text-white text-sm">
                      {turn.speaker}
                    </span>
                  </div>
                  <span className={`text-[10px] font-mono px-2 py-0.5 rounded-full border ${badgeBg}`}>
                    {turn.role}
                  </span>
                </div>

                <p className="text-xs text-slate-200 leading-relaxed italic mb-4">
                  "{turn.argument}"
                </p>
              </div>

              <div>
                {turn.cited_evidence && turn.cited_evidence.length > 0 && (
                  <div className="pt-2 border-t border-borderSubtle/60">
                    <span className="text-[10px] font-mono uppercase text-slate-400 block mb-1.5">
                      Cited Evidence:
                    </span>
                    <div className="flex flex-wrap gap-1">
                      {turn.cited_evidence.map((ev, i) => (
                        <span
                          key={i}
                          className="text-[10px] px-2 py-0.5 rounded bg-background/80 border border-borderSubtle text-slate-300 font-mono"
                        >
                          {ev}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
                <div className="mt-3 flex items-center justify-between text-[10px] font-mono text-slate-400">
                  <span>Advocate Confidence:</span>
                  <span className="font-bold text-white">{Math.round(turn.confidence * 100)}%</span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
