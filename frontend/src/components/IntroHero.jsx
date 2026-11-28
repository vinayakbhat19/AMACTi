import React, { useEffect, useRef, useState } from 'react';

// The little agent character — SVG-based animated robot
function AgentCharacter({ style }) {
  return (
    <svg width="80" height="90" viewBox="0 0 80 90" fill="none" style={style}>
      {/* Body glow */}
      <ellipse cx="40" cy="75" rx="22" ry="6" fill="rgba(6,182,212,0.25)" />
      {/* Legs */}
      <rect x="27" y="65" width="10" height="18" rx="5" fill="#0e7490" />
      <rect x="43" y="65" width="10" height="18" rx="5" fill="#0e7490" />
      {/* Feet */}
      <rect x="23" y="78" width="16" height="6" rx="3" fill="#164e63" />
      <rect x="41" y="78" width="16" height="6" rx="3" fill="#164e63" />
      {/* Body */}
      <rect x="18" y="34" width="44" height="36" rx="12" fill="url(#bodyGrad)" />
      <rect x="18" y="34" width="44" height="36" rx="12" stroke="#06b6d4" strokeWidth="1.5" strokeOpacity="0.5" />
      {/* Chest display */}
      <rect x="26" y="42" width="28" height="16" rx="4" fill="rgba(0,0,0,0.6)" />
      <rect x="26" y="42" width="28" height="16" rx="4" stroke="#06b6d4" strokeWidth="0.8" strokeOpacity="0.6" />
      <text x="40" y="53" textAnchor="middle" fontFamily="monospace" fontSize="8" fill="#22d3ee">AI</text>
      {/* Arms */}
      <rect x="4" y="38" width="16" height="8" rx="4" fill="#0e7490" />
      <rect x="60" y="38" width="16" height="8" rx="4" fill="#0e7490" />
      {/* Hands */}
      <circle cx="6" cy="42" r="5" fill="#164e63" />
      <circle cx="74" cy="42" r="5" fill="#164e63" />
      {/* Neck */}
      <rect x="34" y="27" width="12" height="10" rx="3" fill="#0e7490" />
      {/* Head */}
      <rect x="14" y="4" width="52" height="28" rx="12" fill="url(#headGrad)" />
      <rect x="14" y="4" width="52" height="28" rx="12" stroke="#06b6d4" strokeWidth="1.5" strokeOpacity="0.5" />
      {/* Eyes */}
      <circle cx="30" cy="17" r="6" fill="#000" />
      <circle cx="50" cy="17" r="6" fill="#000" />
      <circle cx="30" cy="17" r="4" fill="#06b6d4" />
      <circle cx="50" cy="17" r="4" fill="#06b6d4" />
      <circle cx="31" cy="16" r="1.5" fill="#fff" />
      <circle cx="51" cy="16" r="1.5" fill="#fff" />
      {/* Antenna */}
      <line x1="40" y1="4" x2="40" y2="-4" stroke="#06b6d4" strokeWidth="2" />
      <circle cx="40" cy="-5" r="3" fill="#22d3ee" />
      {/* Ear bolts */}
      <circle cx="14" cy="17" r="3" fill="#0e7490" />
      <circle cx="66" cy="17" r="3" fill="#0e7490" />
      {/* Gradient defs */}
      <defs>
        <linearGradient id="bodyGrad" x1="18" y1="34" x2="62" y2="70" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#0c4a6e" />
          <stop offset="100%" stopColor="#082f49" />
        </linearGradient>
        <linearGradient id="headGrad" x1="14" y1="4" x2="66" y2="32" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#0c4a6e" />
          <stop offset="100%" stopColor="#083344" />
        </linearGradient>
      </defs>
    </svg>
  );
}

// Booster rocket trail
function BoosterTrail({ visible }) {
  if (!visible) return null;
  return (
    <div style={{ position: 'absolute', left: -20, top: '50%', transform: 'translateY(-50%)' }}>
      {[...Array(5)].map((_, i) => (
        <div key={i} style={{
          position: 'absolute', left: i * -14, top: `${(i - 2) * 6}px`,
          width: 10 - i, height: 10 - i,
          borderRadius: '50%',
          background: `rgba(6,182,212,${0.6 - i * 0.1})`,
          filter: 'blur(2px)',
        }} />
      ))}
    </div>
  );
}

export default function IntroHero({ onInvestigate, isLoading }) {
  const charRef = useRef(null);
  const [phase, setPhase] = useState('flying'); // flying | landed | url-visible | ready
  const [url, setUrl] = useState('');
  const [charPos, setCharPos] = useState({ x: -120, opacity: 0 });
  const [showQuestion, setShowQuestion] = useState(false);
  const [showUrl, setShowUrl] = useState(false);
  const [bobOffset, setBobOffset] = useState(0);

  useEffect(() => {
    // Phase 1: Fly in from left
    const t1 = setTimeout(() => {
      setCharPos({ x: 0, opacity: 1 });
    }, 200);

    // Phase 2: Show question mark
    const t2 = setTimeout(() => {
      setPhase('landed');
      setShowQuestion(true);
    }, 1200);

    // Phase 3: Show URL bar
    const t3 = setTimeout(() => {
      setShowUrl(true);
      setPhase('url-visible');
    }, 2000);

    return () => [t1, t2, t3].forEach(clearTimeout);
  }, []);

  // Bob animation
  useEffect(() => {
    let frame;
    let start = Date.now();
    const animate = () => {
      setBobOffset(Math.sin((Date.now() - start) / 600) * 6);
      frame = requestAnimationFrame(animate);
    };
    frame = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(frame);
  }, []);

  const handleAnalyze = () => {
    if (!url.trim()) return;
    onInvestigate(url.trim());
  };

  return (
    <section style={{
      minHeight: '100vh', display: 'flex', flexDirection: 'column',
      alignItems: 'center', justifyContent: 'center',
      position: 'relative', overflow: 'hidden', paddingTop: 80,
    }}>
      {/* Bg grid */}
      <div style={{
        position: 'absolute', inset: 0, opacity: 0.07,
        backgroundImage: 'linear-gradient(rgba(6,182,212,0.4) 1px, transparent 1px), linear-gradient(90deg, rgba(6,182,212,0.4) 1px, transparent 1px)',
        backgroundSize: '48px 48px',
        pointerEvents: 'none',
      }} />

      {/* Radial glow */}
      <div style={{
        position: 'absolute', top: '40%', left: '50%', transform: 'translate(-50%,-50%)',
        width: 600, height: 600, borderRadius: '50%',
        background: 'radial-gradient(circle, rgba(6,182,212,0.08) 0%, transparent 70%)',
        pointerEvents: 'none',
      }} />

      {/* Character + scene */}
      <div style={{
        display: 'flex', flexDirection: 'column', alignItems: 'center',
        gap: 0, position: 'relative', zIndex: 2,
      }}>
        {/* Title */}
        <div style={{
          fontFamily: 'monospace', fontSize: 11, letterSpacing: '0.2em',
          color: '#06b6d4', marginBottom: 20, textTransform: 'uppercase',
          opacity: showUrl ? 1 : 0, transition: 'opacity 0.6s',
        }}>
          ● AUTONOMOUS MULTI-AGENT CYBER THREAT INTELLIGENCE
        </div>

        {/* Flying character */}
        <div
          ref={charRef}
          style={{
            transform: `translateX(${charPos.x}px) translateY(${bobOffset}px)`,
            opacity: charPos.opacity,
            transition: 'transform 0.9s cubic-bezier(0.34,1.56,0.64,1), opacity 0.4s',
            position: 'relative',
            display: 'flex', alignItems: 'center',
          }}
        >
          <BoosterTrail visible={phase === 'flying'} />
          {phase === 'flying' && (
            <div style={{
              position: 'absolute', right: -30, top: '20%',
              width: 48, height: 48,
              background: 'linear-gradient(135deg, #0ea5e9, #8b5cf6)',
              borderRadius: 12, transform: 'rotate(-20deg)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              boxShadow: '0 0 20px rgba(14,165,233,0.5)',
              animation: 'boosterFlame 0.3s ease infinite alternate',
            }}>
              <span style={{ fontSize: 20 }}>🚀</span>
            </div>
          )}
          <AgentCharacter />

          {/* Question mark bubble */}
          {showQuestion && (
            <div style={{
              position: 'absolute', top: -40, right: -60,
              background: 'rgba(6,182,212,0.15)', border: '2px solid #06b6d4',
              borderRadius: '50%', width: 48, height: 48,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: 24, fontWeight: 900, color: '#22d3ee',
              animation: 'popIn 0.4s cubic-bezier(0.34,1.56,0.64,1)',
              boxShadow: '0 0 20px rgba(6,182,212,0.3)',
            }}>
              ?
            </div>
          )}
        </div>

        {/* Speech bubble */}
        {showUrl && (
          <div style={{
            background: 'rgba(6,182,212,0.08)', border: '1px solid rgba(6,182,212,0.3)',
            borderRadius: 16, padding: '10px 20px', marginTop: -8,
            fontFamily: 'monospace', fontSize: 11, color: '#7dd3fc',
            animation: 'fadeSlideUp 0.5s ease',
            letterSpacing: '0.05em',
          }}>
            Drop a suspicious URL and I'll deploy 9 AI agents to investigate it. ↓
          </div>
        )}

        {/* Main headline */}
        {showUrl && (
          <div style={{ textAlign: 'center', marginTop: 32, animation: 'fadeSlideUp 0.6s 0.1s both' }}>
            <h1 style={{
              fontSize: 'clamp(28px, 5vw, 52px)', fontWeight: 800,
              background: 'linear-gradient(135deg, #e2e8f0 0%, #7dd3fc 50%, #a78bfa 100%)',
              WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent',
              letterSpacing: '-0.02em', lineHeight: 1.1, marginBottom: 12,
              fontFamily: 'system-ui, -apple-system, sans-serif',
            }}>
              Threat Intelligence,<br />Fully Automated.
            </h1>
            <p style={{ color: '#64748b', fontSize: 15, fontFamily: 'monospace', letterSpacing: '0.03em' }}>
              9 specialized AI agents · Real-time analysis · Instant report
            </p>
          </div>
        )}

        {/* URL Input */}
        {showUrl && (
          <div style={{
            marginTop: 36, width: '100%', maxWidth: 640,
            animation: 'fadeSlideUp 0.7s 0.2s both',
          }}>
            <div style={{
              display: 'flex', gap: 0,
              background: 'rgba(2,6,23,0.9)',
              border: '2px solid rgba(6,182,212,0.4)',
              borderRadius: 16, overflow: 'hidden',
              boxShadow: '0 0 32px rgba(6,182,212,0.15), inset 0 1px 0 rgba(255,255,255,0.05)',
              transition: 'border-color 0.2s, box-shadow 0.2s',
            }}
              onFocus={() => { }}
            >
              <div style={{ padding: '0 16px', display: 'flex', alignItems: 'center', borderRight: '1px solid rgba(6,182,212,0.2)' }}>
                <span style={{ fontFamily: 'monospace', fontSize: 11, color: '#475569', letterSpacing: '0.08em' }}>URL</span>
              </div>
              <input
                value={url}
                onChange={e => setUrl(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && handleAnalyze()}
                placeholder="https://suspicious-domain.com/malware.exe"
                disabled={isLoading}
                style={{
                  flex: 1, background: 'transparent', border: 'none', outline: 'none',
                  padding: '18px 16px', color: '#e2e8f0',
                  fontFamily: 'monospace', fontSize: 14, letterSpacing: '0.02em',
                }}
              />
              <button
                onClick={handleAnalyze}
                disabled={isLoading || !url.trim()}
                style={{
                  padding: '14px 28px',
                  background: isLoading || !url.trim()
                    ? 'rgba(6,182,212,0.1)'
                    : 'linear-gradient(135deg, #0ea5e9, #0284c7)',
                  border: 'none', cursor: isLoading || !url.trim() ? 'not-allowed' : 'pointer',
                  color: isLoading || !url.trim() ? '#475569' : '#fff',
                  fontFamily: 'monospace', fontWeight: 700, fontSize: 12,
                  letterSpacing: '0.1em', transition: 'all 0.2s',
                  borderLeft: '1px solid rgba(6,182,212,0.2)',
                  whiteSpace: 'nowrap',
                }}
              >
                {isLoading ? '◌ ANALYZING...' : '⚡ ANALYZE'}
              </button>
            </div>

            {/* Example links */}
            <div style={{ marginTop: 12, display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <span style={{ fontFamily: 'monospace', fontSize: 10, color: '#475569' }}>Try:</span>
              {['https://malware-test.com', 'http://phishing-example.net/login'].map(ex => (
                <button key={ex} onClick={() => setUrl(ex)} style={{
                  fontFamily: 'monospace', fontSize: 10, color: '#0ea5e9',
                  background: 'rgba(14,165,233,0.08)', border: '1px solid rgba(14,165,233,0.2)',
                  borderRadius: 6, padding: '3px 10px', cursor: 'pointer',
                  transition: 'all 0.15s',
                }}>
                  {ex.substring(0, 36)}{ex.length > 36 ? '…' : ''}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Scroll hint */}
      {showUrl && (
        <div style={{
          position: 'absolute', bottom: 32, left: '50%', transform: 'translateX(-50%)',
          display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8,
          animation: 'fadeSlideUp 1s 0.8s both',
        }}>
          <span style={{ fontFamily: 'monospace', fontSize: 10, color: '#475569', letterSpacing: '0.1em' }}>SCROLL TO SEE AGENTS</span>
          <div style={{ animation: 'bounce 1.5s ease infinite' }}>
            <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
              <path d="M5 7l5 5 5-5" stroke="#475569" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
          </div>
        </div>
      )}

      <style>{`
        @keyframes boosterFlame { from { transform: rotate(-20deg) scale(1); } to { transform: rotate(-20deg) scale(1.1); } }
        @keyframes popIn { from { transform: scale(0); opacity: 0; } to { transform: scale(1); opacity: 1; } }
        @keyframes fadeSlideUp { from { opacity: 0; transform: translateY(20px); } to { opacity: 1; transform: translateY(0); } }
        @keyframes bounce { 0%,100% { transform: translateY(0); } 50% { transform: translateY(6px); } }
      `}</style>
    </section>
  );
}
