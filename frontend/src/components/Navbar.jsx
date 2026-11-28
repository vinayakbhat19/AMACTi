import React, { useState } from 'react';
import { Shield, Clock, Database, ChevronDown, Wifi, WifiOff, AlertTriangle } from 'lucide-react';

export default function Navbar({ systemStatus, onOpenHistory, onOpenDataset, historyCount, onOpenReport, hasReport, reportRiskScore }) {
  const [menuOpen, setMenuOpen] = useState(false);

  const statusColor = systemStatus?.status === 'healthy' ? '#22d3ee' : '#f59e0b';
  const statusLabel = systemStatus?.status === 'healthy' ? 'ALL SYSTEMS GO' : systemStatus?.status?.toUpperCase() || 'CONNECTING...';

  return (
    <nav style={{
      position: 'fixed', top: 0, left: 0, right: 0, zIndex: 100,
      background: 'rgba(2,6,23,0.85)',
      backdropFilter: 'blur(20px)',
      borderBottom: '1px solid rgba(6,182,212,0.15)',
      boxShadow: '0 2px 32px rgba(6,182,212,0.08)',
    }}>
      <div style={{ maxWidth: 1280, margin: '0 auto', padding: '0 24px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', height: 64 }}>
        {/* Logo */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div style={{
            width: 36, height: 36, borderRadius: 10,
            background: 'linear-gradient(135deg, #0ea5e9, #8b5cf6)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            boxShadow: '0 0 16px rgba(14,165,233,0.4)'
          }}>
            <Shield size={18} color="#fff" />
          </div>
          <div>
            <div style={{ fontFamily: 'monospace', fontWeight: 700, fontSize: 15, color: '#e2e8f0', letterSpacing: '0.08em' }}>AMACTI</div>
            <div style={{ fontFamily: 'monospace', fontSize: 9, color: '#64748b', letterSpacing: '0.12em' }}>AUTONOMOUS THREAT INTEL</div>
          </div>
        </div>

        {/* Center status pill */}
        <div style={{
          display: 'flex', alignItems: 'center', gap: 8,
          background: 'rgba(6,182,212,0.08)', border: '1px solid rgba(6,182,212,0.2)',
          borderRadius: 20, padding: '5px 14px',
        }}>
          <span style={{ width: 7, height: 7, borderRadius: '50%', background: statusColor, display: 'inline-block', animation: 'pulse-dot 2s ease infinite', boxShadow: `0 0 6px ${statusColor}` }} />
          <span style={{ fontFamily: 'monospace', fontSize: 10, color: statusColor, letterSpacing: '0.1em' }}>{statusLabel}</span>
        </div>

        {/* Nav items */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <NavBtn icon={<Clock size={14} />} label={`History ${historyCount > 0 ? `(${historyCount})` : ''}`} onClick={onOpenHistory} />
          <NavBtn icon={<Database size={14} />} label="Dataset" onClick={onOpenDataset} />
          {hasReport && (
            <button onClick={onOpenReport} style={{
              display: 'flex', alignItems: 'center', gap: 6, padding: '7px 14px',
              background: 'linear-gradient(135deg, rgba(239,68,68,0.15), rgba(239,68,68,0.08))',
              border: '1px solid rgba(239,68,68,0.4)', borderRadius: 8,
              color: '#fca5a5', fontFamily: 'monospace', fontSize: 11, cursor: 'pointer',
              letterSpacing: '0.06em',
            }}>
              <AlertTriangle size={13} />
              REPORT {reportRiskScore != null ? `· ${reportRiskScore}/10` : ''}
            </button>
          )}
        </div>
      </div>

      <style>{`
        @keyframes pulse-dot { 0%,100% { opacity:1; transform:scale(1); } 50% { opacity:0.6; transform:scale(0.8); } }
      `}</style>
    </nav>
  );
}

function NavBtn({ icon, label, onClick }) {
  const [hover, setHover] = useState(false);
  return (
    <button
      onClick={onClick}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      style={{
        display: 'flex', alignItems: 'center', gap: 6, padding: '7px 14px',
        background: hover ? 'rgba(6,182,212,0.12)' : 'rgba(255,255,255,0.03)',
        border: `1px solid ${hover ? 'rgba(6,182,212,0.3)' : 'rgba(255,255,255,0.08)'}`,
        borderRadius: 8, color: hover ? '#7dd3fc' : '#94a3b8',
        fontFamily: 'monospace', fontSize: 11, cursor: 'pointer', transition: 'all 0.2s',
        letterSpacing: '0.06em',
      }}
    >
      {icon}{label}
    </button>
  );
}
