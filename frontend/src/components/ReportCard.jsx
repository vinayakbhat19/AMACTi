import React, { useState } from 'react';
import { Shield, AlertTriangle, CheckCircle, XCircle, ExternalLink, Download } from 'lucide-react';

function RiskBadge({ score }) {
  const level = score >= 8 ? 'CRITICAL' : score >= 6 ? 'HIGH' : score >= 4 ? 'MEDIUM' : score >= 2 ? 'LOW' : 'SAFE';
  const color = score >= 8 ? '#ef4444' : score >= 6 ? '#f97316' : score >= 4 ? '#f59e0b' : score >= 2 ? '#22c55e' : '#06b6d4';
  return (
    <div style={{
      display: 'inline-flex', alignItems: 'center', gap: 8,
      background: `${color}15`, border: `1px solid ${color}50`,
      borderRadius: 8, padding: '6px 14px',
    }}>
      <span style={{ width: 8, height: 8, borderRadius: '50%', background: color, display: 'inline-block', boxShadow: `0 0 8px ${color}` }} />
      <span style={{ fontFamily: 'monospace', fontSize: 11, color, fontWeight: 700, letterSpacing: '0.1em' }}>{level}</span>
    </div>
  );
}

function ScoreGauge({ score }) {
  const pct = (score / 10) * 100;
  const color = score >= 8 ? '#ef4444' : score >= 6 ? '#f97316' : score >= 4 ? '#f59e0b' : '#22c55e';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}>
      <svg width="140" height="80" viewBox="0 0 140 80">
        {/* Track arc */}
        <path d="M 10 75 A 60 60 0 0 1 130 75" fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="10" strokeLinecap="round" />
        {/* Score arc */}
        <path
          d="M 10 75 A 60 60 0 0 1 130 75"
          fill="none"
          stroke={color}
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={`${(pct / 100) * 188} 188`}
          style={{ filter: `drop-shadow(0 0 6px ${color})`, transition: 'stroke-dasharray 1s ease' }}
        />
        {/* Score number */}
        <text x="70" y="68" textAnchor="middle" fontFamily="monospace" fontSize="28" fontWeight="700" fill={color}>
          {score?.toFixed(1) || '—'}
        </text>
        <text x="70" y="78" textAnchor="middle" fontFamily="monospace" fontSize="8" fill="#475569">/ 10</text>
      </svg>
      <RiskBadge score={score || 0} />
    </div>
  );
}

function AgentResultCard({ name, emoji, color, findings, status }) {
  const [expanded, setExpanded] = useState(false);
  return (
    <div style={{
      background: 'rgba(15,23,42,0.6)', border: '1px solid rgba(255,255,255,0.06)',
      borderLeft: `3px solid ${color}`, borderRadius: 10, overflow: 'hidden',
    }}>
      <button
        onClick={() => setExpanded(!expanded)}
        style={{
          width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          padding: '12px 16px', background: 'transparent', border: 'none', cursor: 'pointer',
          color: '#e2e8f0',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span style={{ fontSize: 18 }}>{emoji}</span>
          <span style={{ fontFamily: 'monospace', fontSize: 11, color, fontWeight: 700, letterSpacing: '0.08em' }}>{name}</span>
          <span style={{
            fontFamily: 'monospace', fontSize: 9,
            color: status === 'flagged' ? '#ef4444' : status === 'clean' ? '#22c55e' : '#f59e0b',
            background: status === 'flagged' ? 'rgba(239,68,68,0.1)' : status === 'clean' ? 'rgba(34,197,94,0.1)' : 'rgba(245,158,11,0.1)',
            border: `1px solid ${status === 'flagged' ? 'rgba(239,68,68,0.3)' : status === 'clean' ? 'rgba(34,197,94,0.3)' : 'rgba(245,158,11,0.3)'}`,
            borderRadius: 4, padding: '1px 6px',
          }}>
            {status === 'flagged' ? '⚠ FLAGGED' : status === 'clean' ? '✓ CLEAN' : '~ PARTIAL'}
          </span>
        </div>
        <span style={{ color: '#475569', fontSize: 12 }}>{expanded ? '▲' : '▼'}</span>
      </button>
      {expanded && findings && (
        <div style={{ padding: '0 16px 14px', borderTop: '1px solid rgba(255,255,255,0.05)' }}>
          {typeof findings === 'string' ? (
            <p style={{ fontFamily: 'monospace', fontSize: 11, color: '#94a3b8', lineHeight: 1.7, marginTop: 10 }}>{findings}</p>
          ) : (
            <ul style={{ marginTop: 10, paddingLeft: 16 }}>
              {(Array.isArray(findings) ? findings : Object.entries(findings).map(([k, v]) => `${k}: ${v}`)).map((f, i) => (
                <li key={i} style={{ fontFamily: 'monospace', fontSize: 11, color: '#94a3b8', lineHeight: 1.8, listStyleType: '•' }}>
                  {f}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

const AGENT_DISPLAY = [
  { id: 'recon', name: 'RECON', emoji: '🔭', color: '#06b6d4' },
  { id: 'content', name: 'SCAN', emoji: '📄', color: '#8b5cf6' },
  { id: 'ssl', name: 'CERTZ', emoji: '🔐', color: '#10b981' },
  { id: 'phish', name: 'LURE', emoji: '🎣', color: '#ef4444' },
  { id: 'mal', name: 'VENOM', emoji: '🦠', color: '#f97316' },
  { id: 'rep', name: 'TRUST', emoji: '🏷️', color: '#3b82f6' },
  { id: 'geo', name: 'TRACE', emoji: '🌐', color: '#ec4899' },
  { id: 'report', name: 'SCRIBE', emoji: '📊', color: '#a78bfa' },
];

export default function ReportCard({ report }) {
  if (!report) return null;

  const score = report.risk_score ?? report.overall_risk_score ?? 0;
  const url = report.url || report.target_url || '';
  const summary = report.summary || report.executive_summary || 'Analysis complete.';
  const recommendations = report.recommendations || [];
  const iocs = report.iocs || report.indicators || [];
  const agentResults = report.agent_results || report.agents || {};
  const timestamp = report.timestamp ? new Date(report.timestamp).toLocaleString() : new Date().toLocaleString();

  return (
    <section style={{ padding: '80px 0' }} id="report">
      {/* Section header */}
      <div style={{ textAlign: 'center', marginBottom: 48 }}>
        <div style={{ fontFamily: 'monospace', fontSize: 10, color: '#06b6d4', letterSpacing: '0.2em', marginBottom: 8 }}>
          ● THREAT INTELLIGENCE REPORT
        </div>
        <h2 style={{ fontSize: 'clamp(22px, 3.5vw, 36px)', fontWeight: 700, color: '#e2e8f0', letterSpacing: '-0.01em' }}>
          Investigation Report Card
        </h2>
      </div>

      <div style={{ maxWidth: 900, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 20 }}>
        {/* Hero card — score + summary */}
        <div style={{
          background: 'linear-gradient(135deg, rgba(2,6,23,0.95), rgba(14,165,233,0.05))',
          border: '1px solid rgba(6,182,212,0.3)',
          borderRadius: 20, padding: '32px 36px',
          display: 'grid', gridTemplateColumns: '1fr auto',
          gap: 32, alignItems: 'center',
          boxShadow: '0 0 40px rgba(6,182,212,0.08)',
          position: 'relative', overflow: 'hidden',
        }}>
          {/* Top shimmer */}
          <div style={{
            position: 'absolute', top: 0, left: 0, right: 0, height: 2,
            background: 'linear-gradient(90deg, transparent, #06b6d4, #8b5cf6, transparent)',
          }} />

          <div>
            <div style={{ fontFamily: 'monospace', fontSize: 10, color: '#475569', marginBottom: 10, letterSpacing: '0.1em' }}>
              TARGET URL
            </div>
            <div style={{
              fontFamily: 'monospace', fontSize: 13, color: '#7dd3fc',
              wordBreak: 'break-all', marginBottom: 20,
              background: 'rgba(14,165,233,0.06)', border: '1px solid rgba(14,165,233,0.15)',
              borderRadius: 8, padding: '8px 12px',
            }}>
              {url}
            </div>

            <div style={{ fontFamily: 'monospace', fontSize: 10, color: '#475569', marginBottom: 8, letterSpacing: '0.1em' }}>
              EXECUTIVE SUMMARY
            </div>
            <p style={{ color: '#94a3b8', fontSize: 14, lineHeight: 1.75, marginBottom: 20 }}>
              {summary}
            </p>

            <div style={{ fontFamily: 'monospace', fontSize: 9, color: '#334155', letterSpacing: '0.1em' }}>
              ANALYZED · {timestamp} · AMACTI 9-AGENT TRIBUNAL
            </div>
          </div>

          <ScoreGauge score={score} />
        </div>

        {/* Two-col: recommendations + IoCs */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20 }}>
          {/* Recommendations */}
          <div style={{
            background: 'rgba(2,6,23,0.8)', border: '1px solid rgba(255,255,255,0.08)',
            borderRadius: 16, padding: '24px',
          }}>
            <div style={{ fontFamily: 'monospace', fontSize: 10, color: '#06b6d4', letterSpacing: '0.12em', marginBottom: 16 }}>
              ⚡ RECOMMENDATIONS
            </div>
            {recommendations.length > 0 ? recommendations.map((r, i) => (
              <div key={i} style={{ display: 'flex', gap: 10, marginBottom: 12, alignItems: 'flex-start' }}>
                <span style={{ color: '#f59e0b', flexShrink: 0, marginTop: 2, fontSize: 12 }}>→</span>
                <span style={{ fontFamily: 'monospace', fontSize: 11, color: '#94a3b8', lineHeight: 1.6 }}>
                  {typeof r === 'string' ? r : r.action || r.text || JSON.stringify(r)}
                </span>
              </div>
            )) : (
              <div style={{ fontFamily: 'monospace', fontSize: 11, color: '#334155' }}>No specific recommendations.</div>
            )}
          </div>

          {/* IoCs */}
          <div style={{
            background: 'rgba(2,6,23,0.8)', border: '1px solid rgba(255,255,255,0.08)',
            borderRadius: 16, padding: '24px',
          }}>
            <div style={{ fontFamily: 'monospace', fontSize: 10, color: '#ef4444', letterSpacing: '0.12em', marginBottom: 16 }}>
              ☠ INDICATORS OF COMPROMISE
            </div>
            {iocs.length > 0 ? iocs.map((ioc, i) => (
              <div key={i} style={{
                fontFamily: 'monospace', fontSize: 10, color: '#fca5a5',
                background: 'rgba(239,68,68,0.06)', border: '1px solid rgba(239,68,68,0.15)',
                borderRadius: 6, padding: '5px 10px', marginBottom: 6,
                wordBreak: 'break-all',
              }}>
                {typeof ioc === 'string' ? ioc : ioc.value || ioc.indicator || JSON.stringify(ioc)}
              </div>
            )) : (
              <div style={{ fontFamily: 'monospace', fontSize: 11, color: '#334155' }}>No IoCs detected.</div>
            )}
          </div>
        </div>

        {/* Per-agent breakdown */}
        <div style={{
          background: 'rgba(2,6,23,0.8)', border: '1px solid rgba(255,255,255,0.08)',
          borderRadius: 16, padding: '24px',
        }}>
          <div style={{ fontFamily: 'monospace', fontSize: 10, color: '#8b5cf6', letterSpacing: '0.12em', marginBottom: 16 }}>
            🤖 AGENT FINDINGS BREAKDOWN
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {AGENT_DISPLAY.map(agent => {
              const result = agentResults[agent.id] || agentResults[agent.name.toLowerCase()];
              const findings = result?.findings || result?.details || result?.result || (typeof result === 'string' ? result : null);
              const status = result?.status || (result?.flagged ? 'flagged' : result?.clean ? 'clean' : 'partial');
              return (
                <AgentResultCard
                  key={agent.id}
                  name={agent.name}
                  emoji={agent.emoji}
                  color={agent.color}
                  findings={findings || 'Analysis data not available.'}
                  status={status || 'partial'}
                />
              );
            })}
          </div>
        </div>

        {/* Footer actions */}
        <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end' }}>
          <button style={{
            display: 'flex', alignItems: 'center', gap: 8, padding: '10px 20px',
            background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.1)',
            borderRadius: 10, color: '#94a3b8', fontFamily: 'monospace', fontSize: 11,
            cursor: 'pointer', letterSpacing: '0.08em',
          }}
            onClick={() => {
              const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' });
              const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
              a.download = 'amacti-report.json'; a.click();
            }}
          >
            <Download size={13} /> EXPORT JSON
          </button>
        </div>
      </div>
    </section>
  );
}
