import React from 'react';

const PROVENANCE_META = {
  Observed: {
    label: 'Observed',
    bg: '#1F7A6E',
    text: '#FDF9EE',
    title: 'Measured directly from submitted target, DNS/TLS probes, or live provider response'
  },
  Inferred: {
    label: 'Inferred',
    bg: '#2D5A88',
    text: '#FDF9EE',
    title: 'Derived via heuristic rules, brand matching, or model analysis'
  },
  Simulated: {
    label: 'Simulated',
    bg: '#C88A2C',
    text: '#232024',
    title: 'Synthetic demonstration or template-generated placeholder output'
  },
  Unavailable: {
    label: 'Unavailable',
    bg: '#6B6860',
    text: '#FDF9EE',
    title: 'Provider or sensor did not run or returned no telemetry'
  }
};

export function normalizeProvenance(value) {
  if (typeof value !== 'string') return 'Unavailable';
  const normalized = value.trim().toLowerCase();
  if (normalized === 'observed') return 'Observed';
  if (normalized === 'inferred') return 'Inferred';
  if (normalized === 'simulated') return 'Simulated';
  return 'Unavailable';
}

export function ProvenanceBadge({ provenance = 'Unavailable', className = '' }) {
  const key = normalizeProvenance(provenance);
  const meta = PROVENANCE_META[key] || PROVENANCE_META.Unavailable;

  return (
    <span
      title={meta.title}
      style={{ backgroundColor: meta.bg, color: meta.text }}
      className={`inline-flex items-center px-2 py-0.5 rounded-full border border-ink text-[9px] font-black uppercase tracking-wider shrink-0 ${className}`.trim()}
    >
      {meta.label}
    </span>
  );
}
