import React from 'react';
import { Shield, ExternalLink, Tag } from 'lucide-react';

export default function MitreMatrix({ techniques, tactics }) {
  if (!techniques || techniques.length === 0) return null;

  return (
    <div className="bg-surface border border-borderSubtle rounded-2xl p-6 shadow-xl mb-6">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h3 className="text-base font-display font-bold text-white">
            MITRE ATT&CK Matrix Mapping
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Adversarial Tactics, Techniques, and Common Knowledge (TTPs) mapped to observed indicators.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
        {techniques.map((tech) => (
          <div
            key={tech.id}
            className="p-4 rounded-xl bg-background border border-borderSubtle hover:border-blue-500/40 transition flex flex-col justify-between"
          >
            <div>
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <span className="font-mono text-xs font-bold text-blue-400 bg-blue-500/10 border border-blue-500/30 px-2 py-0.5 rounded">
                  {tech.id}
                </span>
                <span className="text-[10px] font-mono text-slate-400 uppercase bg-surface px-2 py-0.5 rounded border border-borderSubtle">
                  {tech.tactic}
                </span>
              </div>

              <h4 className="font-display font-semibold text-white text-xs mt-2">
                {tech.name}
              </h4>

              <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
                {tech.description}
              </p>
            </div>

            <a
              href={`https://attack.mitre.org/techniques/${tech.id.replace('.', '/')}/`}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-3 pt-2 border-t border-borderSubtle/60 text-[10px] font-mono text-slate-500 hover:text-blue-400 flex items-center justify-between transition"
            >
              <span>View ATT&CK Spec</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        ))}
      </div>
    </div>
  );
}
