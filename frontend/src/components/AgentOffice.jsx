import React, { useEffect, useRef, useState, useCallback } from 'react';

// ── Agent definitions ───────────────────────────────────────────────────────
const AGENTS = [
  { id: 'orchestrator', name: 'AMACTI Manager', role: 'Orchestrator', emoji: '👑', color: '#f59e0b', isManager: true,
    desc: 'Central coordinator. Dispatches tasks and assembles final report.' },
  { id: 'recon', name: 'RECON', role: 'Recon Agent', emoji: '🔭', color: '#06b6d4', isManager: false,
    desc: 'Performs DNS, WHOIS, IP reputation, and passive reconnaissance.' },
  { id: 'content', name: 'SCAN', role: 'Content Scanner', emoji: '📄', color: '#8b5cf6', isManager: false,
    desc: 'Scans page content for malicious scripts, iframes, and payloads.' },
  { id: 'ssl', name: 'CERTZ', role: 'SSL/TLS Analyst', emoji: '🔐', color: '#10b981', isManager: false,
    desc: 'Verifies certificates, checks expiry, and detects MITM indicators.' },
  { id: 'phish', name: 'LURE', role: 'Phishing Detector', emoji: '🎣', color: '#ef4444', isManager: false,
    desc: 'Uses ML and heuristics to detect phishing patterns and brand spoofing.' },
  { id: 'mal', name: 'VENOM', role: 'Malware Analyzer', emoji: '🦠', color: '#f97316', isManager: false,
    desc: 'Checks for known malware signatures and C2 communication patterns.' },
  { id: 'rep', name: 'TRUST', role: 'Reputation Engine', emoji: '🏷️', color: '#3b82f6', isManager: false,
    desc: 'Cross-references threat intel feeds, blocklists, and OSINT sources.' },
  { id: 'geo', name: 'TRACE', role: 'Geo Tracker', emoji: '🌐', color: '#ec4899', isManager: false,
    desc: 'Maps IP geolocation, CDN routing, and hosting infrastructure.' },
  { id: 'report', name: 'SCRIBE', role: 'Report Writer', emoji: '📊', color: '#a78bfa', isManager: false,
    desc: 'Collates findings and generates structured threat intelligence report.' },
];

// Desk positions in the office grid (excluding manager's center desk)
const WORKER_GRID = [
  { col: 0, row: 0 }, { col: 1, row: 0 }, { col: 2, row: 0 }, { col: 3, row: 0 },
  { col: 0, row: 1 }, { col: 1, row: 1 }, { col: 2, row: 1 }, { col: 3, row: 1 },
];

const workers = AGENTS.filter(a => !a.isManager);
const manager = AGENTS.find(a => a.isManager);

// ── Mini agent sprite ───────────────────────────────────────────────────────
function AgentSprite({ agent, state, size = 40 }) {
  const isActive = state === 'working' || state === 'walking' || state === 'reporting';
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2 }}>
      <div style={{
        width: size, height: size, borderRadius: 10,
        background: `linear-gradient(135deg, ${agent.color}22, ${agent.color}44)`,
        border: `2px solid ${isActive ? agent.color : agent.color + '44'}`,
        display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
        boxShadow: isActive ? `0 0 12px ${agent.color}44` : 'none',
        transition: 'all 0.3s',
        position: 'relative',
        animation: state === 'working' ? 'agentWork 0.6s ease infinite alternate' : 'none',
      }}>
        <span style={{ fontSize: size * 0.4 }}>{agent.emoji}</span>
        {state === 'working' && (
          <div style={{
            position: 'absolute', top: -6, right: -6, width: 12, height: 12,
            borderRadius: '50%', background: agent.color,
            animation: 'blink 0.8s ease infinite',
            boxShadow: `0 0 6px ${agent.color}`,
          }} />
        )}
        {state === 'done' && (
          <div style={{
            position: 'absolute', top: -6, right: -6,
            width: 14, height: 14, borderRadius: '50%', background: '#22c55e',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: 8, color: '#fff',
          }}>✓</div>
        )}
      </div>
      <div style={{ fontFamily: 'monospace', fontSize: 8, color: agent.color, letterSpacing: '0.08em' }}>
        {agent.name}
      </div>
    </div>
  );
}

// ── Desk component ──────────────────────────────────────────────────────────
function Desk({ agent, state, isManager }) {
  const deskColor = isManager ? '#f59e0b' : '#1e293b';
  const borderColor = isManager ? 'rgba(245,158,11,0.5)' : 'rgba(255,255,255,0.08)';

  return (
    <div style={{
      display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6,
      padding: isManager ? '16px 20px' : '10px 12px',
      background: isManager ? 'rgba(245,158,11,0.08)' : 'rgba(15,23,42,0.6)',
      border: `1px solid ${borderColor}`,
      borderRadius: isManager ? 16 : 12,
      minWidth: isManager ? 120 : 80,
      position: 'relative',
      transition: 'all 0.3s',
      boxShadow: isManager ? '0 0 24px rgba(245,158,11,0.15)' : 'none',
    }}>
      {/* Monitor */}
      <div style={{
        width: isManager ? 70 : 50, height: isManager ? 44 : 32,
        background: 'rgba(0,0,0,0.8)', border: `1px solid ${agent.color}44`,
        borderRadius: 4, display: 'flex', alignItems: 'center', justifyContent: 'center',
        position: 'relative', overflow: 'hidden',
      }}>
        {state === 'working' || state === 'reporting' ? (
          <div style={{
            fontFamily: 'monospace', fontSize: 7, color: agent.color,
            animation: 'typingAnim 0.3s steps(1) infinite',
          }}>{'>'}_</div>
        ) : state === 'done' ? (
          <div style={{ fontFamily: 'monospace', fontSize: 7, color: '#22c55e' }}>DONE ✓</div>
        ) : (
          <div style={{ fontFamily: 'monospace', fontSize: 7, color: '#1e293b' }}>■ ■ ■</div>
        )}
        {/* Screen scan line */}
        {(state === 'working' || state === 'reporting') && (
          <div style={{
            position: 'absolute', top: 0, left: 0, right: 0, height: 2,
            background: `linear-gradient(90deg, transparent, ${agent.color}, transparent)`,
            animation: 'scanLine 1.5s ease infinite',
          }} />
        )}
      </div>

      {/* Agent sprite */}
      <AgentSprite agent={agent} state={state} size={isManager ? 48 : 36} />

      {/* Desk surface */}
      <div style={{
        width: isManager ? 90 : 65, height: isManager ? 10 : 8,
        background: isManager ? 'rgba(245,158,11,0.15)' : 'rgba(30,41,59,0.8)',
        borderRadius: 4, border: `1px solid ${borderColor}`,
      }} />

      {/* Label */}
      <div style={{ fontFamily: 'monospace', fontSize: isManager ? 10 : 7, color: '#475569', letterSpacing: '0.08em' }}>
        {agent.role.toUpperCase().substring(0, 12)}
      </div>

      {/* Manager badge */}
      {isManager && (
        <div style={{
          position: 'absolute', top: -10, left: '50%', transform: 'translateX(-50%)',
          background: '#f59e0b', color: '#000', fontFamily: 'monospace',
          fontSize: 8, fontWeight: 700, padding: '2px 8px', borderRadius: 4,
          letterSpacing: '0.08em',
        }}>MANAGER</div>
      )}
    </div>
  );
}

// ── Walking agent animation overlay ────────────────────────────────────────
function WalkingAgent({ agent, fromPos, toPos, onDone, duration = 800 }) {
  const ref = useRef();
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.transform = `translate(${fromPos.x}px, ${fromPos.y}px)`;
    el.style.opacity = '1';
    requestAnimationFrame(() => {
      el.style.transition = `transform ${duration}ms cubic-bezier(0.34,1.1,0.64,1), opacity 0.3s`;
      el.style.transform = `translate(${toPos.x}px, ${toPos.y}px)`;
    });
    const t = setTimeout(onDone, duration + 100);
    return () => clearTimeout(t);
  }, []);
  return (
    <div ref={ref} style={{ position: 'absolute', top: 0, left: 0, zIndex: 10, pointerEvents: 'none' }}>
      <AgentSprite agent={agent} state="walking" size={36} />
    </div>
  );
}

// ── Main Office Component ───────────────────────────────────────────────────
export default function AgentOffice({ isLoading, progress, currentStep, report }) {
  // agent states: idle | summoned | working | done | reporting
  const [agentStates, setAgentStates] = useState(() =>
    Object.fromEntries(AGENTS.map(a => [a.id, 'idle']))
  );
  const [phase, setPhase] = useState('idle'); // idle | summoning | briefing | working | finishing | done
  const [activeAgent, setActiveAgent] = useState(null);
  const [logLines, setLogLines] = useState([]);
  const prevLoading = useRef(false);

  const addLog = useCallback((msg) => {
    setLogLines(prev => [...prev.slice(-20), msg]);
  }, []);

  // Drive the office animation based on isLoading / progress
  useEffect(() => {
    if (isLoading && !prevLoading.current) {
      // Start the sequence
      setPhase('summoning');
      setAgentStates(() => Object.fromEntries(AGENTS.map(a => [a.id, a.isManager ? 'working' : 'idle'])));
      addLog('[AMACTI Manager] Threat detected. Summoning all agents...');

      // Summon agents one by one
      workers.forEach((w, i) => {
        setTimeout(() => {
          setAgentStates(prev => ({ ...prev, [w.id]: 'summoned' }));
          addLog(`[AMACTI Manager → ${w.name}] Report to briefing station.`);
        }, 300 + i * 200);
      });

      // Briefing phase
      setTimeout(() => {
        setPhase('briefing');
        addLog('[AMACTI Manager] All agents present. Issuing mission briefing...');
      }, 300 + workers.length * 200 + 400);

      // Working phase — cycle through agents
      setTimeout(() => {
        setPhase('working');
        workers.forEach((w, i) => {
          setTimeout(() => {
            setAgentStates(prev => ({ ...prev, [w.id]: 'working' }));
            setActiveAgent(w.id);
            addLog(`[${w.name}] Starting ${w.role}...`);
            // After some work time, mark done and pass to next
            setTimeout(() => {
              setAgentStates(prev => ({ ...prev, [w.id]: 'done' }));
              addLog(`[${w.name}] ✓ Task complete. Passing to next agent.`);
            }, 2500 + Math.random() * 1000);
          }, i * 1800);
        });
      }, 300 + workers.length * 200 + 1200);
    }

    if (!isLoading && prevLoading.current) {
      // Analysis complete
      setPhase('done');
      setAgentStates(prev => ({
        ...prev,
        ...Object.fromEntries(workers.map(w => [w.id, 'done'])),
        orchestrator: 'reporting',
      }));
      addLog('[ALL AGENTS] ✓ Investigation complete.');
      addLog('[AMACTI Manager] Assembling final threat report...');
      addLog('[AMACTI Manager] Report ready. See below ↓');
    }

    prevLoading.current = isLoading;
  }, [isLoading]);

  // Update active agent based on progress
  useEffect(() => {
    if (!isLoading) return;
    const idx = Math.min(Math.floor((progress / 100) * workers.length), workers.length - 1);
    if (idx >= 0 && idx < workers.length) {
      setActiveAgent(workers[idx].id);
    }
  }, [progress, isLoading]);

  const phaseLabel = {
    idle: 'STANDBY — AWAITING TARGET',
    summoning: 'SUMMONING AGENTS...',
    briefing: 'MANAGER BRIEFING TEAM...',
    working: 'AGENTS ACTIVE — ANALYSIS IN PROGRESS',
    finishing: 'COMPILING RESULTS...',
    done: 'INVESTIGATION COMPLETE',
  }[phase];

  return (
    <section style={{ padding: '80px 0', position: 'relative' }}>
      {/* Section label */}
      <div style={{ textAlign: 'center', marginBottom: 40 }}>
        <div style={{ fontFamily: 'monospace', fontSize: 10, color: '#06b6d4', letterSpacing: '0.2em', marginBottom: 8 }}>
          ● AGENT OPERATIONS CENTER
        </div>
        <h2 style={{
          fontSize: 'clamp(22px, 3.5vw, 36px)', fontWeight: 700, color: '#e2e8f0',
          letterSpacing: '-0.01em', marginBottom: 8,
        }}>
          The 9-Agent Intelligence Office
        </h2>
        <div style={{
          display: 'inline-flex', alignItems: 'center', gap: 8,
          background: 'rgba(6,182,212,0.08)', border: '1px solid rgba(6,182,212,0.2)',
          borderRadius: 20, padding: '5px 16px',
        }}>
          <span style={{ width: 6, height: 6, borderRadius: '50%', background: phase !== 'idle' ? '#22c55e' : '#475569', display: 'inline-block' }} />
          <span style={{ fontFamily: 'monospace', fontSize: 10, color: phase !== 'idle' ? '#22c55e' : '#475569', letterSpacing: '0.1em' }}>
            {phaseLabel}
          </span>
        </div>
      </div>

      {/* The Office Box */}
      <div style={{
        maxWidth: 900, margin: '0 auto',
        background: 'rgba(2,6,23,0.95)',
        border: '2px solid rgba(6,182,212,0.2)',
        borderRadius: 24,
        overflow: 'hidden',
        boxShadow: '0 0 60px rgba(6,182,212,0.08), inset 0 1px 0 rgba(255,255,255,0.05)',
        position: 'relative',
      }}>
        {/* Office roof / header */}
        <div style={{
          background: 'linear-gradient(90deg, rgba(14,165,233,0.12), rgba(139,92,246,0.12))',
          borderBottom: '1px solid rgba(6,182,212,0.15)',
          padding: '12px 24px',
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        }}>
          <div style={{ display: 'flex', gap: 6 }}>
            {['#ef4444', '#f59e0b', '#22c55e'].map(c => (
              <div key={c} style={{ width: 10, height: 10, borderRadius: '50%', background: c, opacity: 0.7 }} />
            ))}
          </div>
          <span style={{ fontFamily: 'monospace', fontSize: 10, color: '#475569', letterSpacing: '0.1em' }}>
            AMACTI OPERATIONS ROOM v2.0
          </span>
          <div style={{ fontFamily: 'monospace', fontSize: 10, color: '#06b6d4' }}>
            {isLoading ? `${Math.round(progress)}%` : phase === 'done' ? '100%' : '—'}
          </div>
        </div>

        {/* Office floor */}
        <div style={{ padding: '32px 24px', position: 'relative' }}>
          {/* Ceiling lights */}
          <div style={{ display: 'flex', justifyContent: 'space-around', marginBottom: 20 }}>
            {[...Array(5)].map((_, i) => (
              <div key={i} style={{
                width: 60, height: 4, borderRadius: 2,
                background: phase !== 'idle'
                  ? 'linear-gradient(90deg, #0ea5e9, #8b5cf6)'
                  : 'rgba(255,255,255,0.05)',
                boxShadow: phase !== 'idle' ? '0 0 10px rgba(14,165,233,0.4)' : 'none',
                transition: 'all 0.5s',
              }} />
            ))}
          </div>

          {/* Manager desk - CENTER TOP */}
          <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 32 }}>
            <div style={{ position: 'relative' }}>
              <Desk agent={manager} state={agentStates['orchestrator']} isManager={true} />
              {/* Briefing arrows when summoning */}
              {phase === 'briefing' && (
                <div style={{
                  position: 'absolute', bottom: -20, left: '50%', transform: 'translateX(-50%)',
                  fontFamily: 'monospace', fontSize: 10, color: '#f59e0b',
                  animation: 'fadeSlideDown 0.5s ease infinite alternate',
                }}>
                  ↓ Briefing workers...
                </div>
              )}
            </div>
          </div>

          {/* Worker grid */}
          <div style={{
            display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)',
            gap: '16px 12px',
          }}>
            {workers.map((worker, i) => (
              <div key={worker.id} style={{
                display: 'flex', justifyContent: 'center',
                animation: agentStates[worker.id] === 'summoned'
                  ? `walkToManager 0.5s ease ${i * 0.1}s both`
                  : 'none',
              }}>
                <div style={{
                  transform: activeAgent === worker.id && phase === 'working'
                    ? 'scale(1.08)' : 'scale(1)',
                  transition: 'transform 0.3s',
                  outline: activeAgent === worker.id && phase === 'working'
                    ? `2px solid ${worker.color}` : '2px solid transparent',
                  borderRadius: 14,
                }}>
                  <Desk agent={worker} state={agentStates[worker.id]} isManager={false} />
                </div>
              </div>
            ))}
          </div>

          {/* Office floor decorations */}
          <div style={{
            position: 'absolute', bottom: 12, left: 0, right: 0,
            display: 'flex', justifyContent: 'space-between', padding: '0 24px',
          }}>
            <span style={{ fontFamily: 'monospace', fontSize: 8, color: '#1e293b' }}>EXIT →</span>
            <span style={{ fontFamily: 'monospace', fontSize: 8, color: '#1e293b' }}>AMACTI OPS FLOOR 1</span>
            <span style={{ fontFamily: 'monospace', fontSize: 8, color: '#1e293b' }}>← INTAKE</span>
          </div>
        </div>

        {/* Progress bar */}
        {(isLoading || phase === 'done') && (
          <div style={{ padding: '0 24px 20px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
              <span style={{ fontFamily: 'monospace', fontSize: 9, color: '#475569' }}>ANALYSIS PROGRESS</span>
              <span style={{ fontFamily: 'monospace', fontSize: 9, color: '#06b6d4' }}>{Math.round(progress)}%</span>
            </div>
            <div style={{ height: 4, background: 'rgba(255,255,255,0.05)', borderRadius: 2, overflow: 'hidden' }}>
              <div style={{
                height: '100%', width: `${progress}%`,
                background: 'linear-gradient(90deg, #0ea5e9, #8b5cf6)',
                borderRadius: 2, transition: 'width 0.5s ease',
                boxShadow: '0 0 8px rgba(14,165,233,0.5)',
              }} />
            </div>
          </div>
        )}
      </div>

      {/* Activity Log */}
      {logLines.length > 0 && (
        <div style={{
          maxWidth: 900, margin: '20px auto 0',
          background: 'rgba(0,0,0,0.6)',
          border: '1px solid rgba(6,182,212,0.1)',
          borderRadius: 12, padding: '16px 20px',
          maxHeight: 180, overflowY: 'auto',
        }}>
          <div style={{ fontFamily: 'monospace', fontSize: 10, color: '#475569', marginBottom: 10, letterSpacing: '0.1em' }}>
            ● AGENT COMMS LOG
          </div>
          {logLines.map((line, i) => (
            <div key={i} style={{
              fontFamily: 'monospace', fontSize: 11, color: '#64748b',
              lineHeight: 1.7,
              color: line.includes('✓') ? '#22c55e' : (line.includes('[NEXUS]') || line.includes('[AMACTI Manager]')) ? '#f59e0b' : '#64748b',
            }}>
              {line}
            </div>
          ))}
        </div>
      )}

      {/* Agent legend */}
      <div style={{ maxWidth: 900, margin: '24px auto 0', display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 10 }}>
        {AGENTS.map(a => (
          <div key={a.id} style={{
            display: 'flex', gap: 10, alignItems: 'flex-start',
            background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.05)',
            borderRadius: 10, padding: '10px 12px',
            borderLeft: `3px solid ${a.color}44`,
            transition: 'border-color 0.3s',
            borderLeftColor: activeAgent === a.id || agentStates[a.id] === 'working' ? a.color : `${a.color}44`,
          }}>
            <span style={{ fontSize: 16, flexShrink: 0 }}>{a.emoji}</span>
            <div>
              <div style={{ fontFamily: 'monospace', fontSize: 10, color: a.color, fontWeight: 700 }}>
                {a.name} · {a.role}
              </div>
              <div style={{ fontFamily: 'monospace', fontSize: 9, color: '#475569', marginTop: 2, lineHeight: 1.5 }}>
                {a.desc}
              </div>
            </div>
          </div>
        ))}
      </div>

      <style>{`
        @keyframes agentWork { from { transform: translateY(0); } to { transform: translateY(-3px); } }
        @keyframes blink { 0%,100% { opacity: 1; } 50% { opacity: 0; } }
        @keyframes typingAnim { 0%,100% { opacity: 1; } 50% { opacity: 0; } }
        @keyframes scanLine { 0% { top: 0; opacity: 0.8; } 100% { top: 100%; opacity: 0; } }
        @keyframes walkToManager {
          0% { transform: scale(1) translateY(0); }
          40% { transform: scale(0.9) translateY(-15px); }
          70% { transform: scale(0.9) translateY(-15px); }
          100% { transform: scale(1) translateY(0); }
        }
        @keyframes fadeSlideDown { from { opacity: 0.4; transform: translateX(-50%) translateY(-4px); } to { opacity: 1; transform: translateX(-50%) translateY(4px); } }
      `}</style>
    </section>
  );
}
