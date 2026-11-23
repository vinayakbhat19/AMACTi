import React from 'react';
import { Shield, ExternalLink, Tag, Crosshair, ArrowRight } from 'lucide-react';

export default function MitreMatrix({ techniques, tactics }) {
  if (!techniques || techniques.length === 0) return null;

  return (
    <div className="bg-surface border border-borderSubtle rounded-2xl p-6 shadow-subtle relative overflow-hidden">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6 pb-4 border-b border-borderSubtle">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-sky-500/10 border border-sky-500/30 text-sky-400 flex items-center justify-center shadow-glow-cyan">
            <Crosshair className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-base font-display font-bold text-white tracking-tight">
                MITRE ATT&CK Enterprise Matrix Mapping
              </h3>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-sky-500/10 border border-sky-500/30 text-sky-400 font-semibold uppercase">
                CTI Standard Alignment
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Adversarial Tactics, Techniques, and Common Knowledge (TTPs) mapped to observed indicators and threat actor tradecraft.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <span className="text-[11px] font-mono text-slate-400 bg-surface2 px-2.5 py-1 rounded-lg border border-borderSubtle">
            Techniques: <strong className="text-white">{techniques.length}</strong>
          </span>
        </div>
      </div>

      {/* Grid of Techniques */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
        {techniques.map((tech) => (
          <div
            key={tech.id}
            className="p-4 rounded-xl bg-background/90 border border-surfaceBorder hover:border-sky-500/40 transition-all flex flex-col justify-between group"
          >
            <div>
              <div className="flex items-center justify-between gap-2 mb-2">
                <span className="font-mono text-xs font-bold text-sky-400 bg-sky-500/10 border border-sky-500/30 px-2 py-0.5 rounded-md">
                  {tech.id}
                </span>
                <span className="text-[10px] font-mono text-slate-400 uppercase bg-surface2 px-2 py-0.5 rounded-md border border-borderSubtle">
                  {tech.tactic}
                </span>
              </div>

              <h4 className="font-display font-bold text-white text-xs mt-2 group-hover:text-sky-300 transition-colors">
                {tech.name}
              </h4>

              <p className="text-xs text-slate-300 mt-1.5 leading-relaxed font-sans">
                {tech.description}
              </p>
            </div>

            <a
              href={`https://attack.mitre.org/techniques/${tech.id.replace('.', '/')}/`}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-3.5 pt-2.5 border-t border-borderSubtle text-[10px] font-mono text-slate-400 hover:text-sky-400 flex items-center justify-between transition group-hover:border-borderSubtle/80"
            >
              <span>View MITRE ATT&CK Documentation</span>
              <ExternalLink className="w-3 h-3 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
            </a>
          </div>
        ))}
      </div>
    </div>
  );
}
