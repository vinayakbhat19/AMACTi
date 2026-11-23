import React, { useState, useEffect, useRef } from 'react';
import { Shield, AlertTriangle, CheckCircle2, Terminal, Play, Sparkles, User, Monitor, Coffee, Award, FileText, ArrowRight, CornerRightDown } from 'lucide-react';
import confetti from 'canvas-confetti';

// 9 Agents: 1 Manager + 8 Workers
const ROSTER = [
  {
    id: 'manager',
    name: 'Manager Orchestrator',
    code: '👨‍✈️ Chief',
    role: 'Incident Commander & Task Assigner',
    isManager: true,
    deskX: 50, // Percentage of floor width
    deskY: 28, // Percentage of floor height
    color: '#10B981',
    avatar: '👨‍✈️'
  },
  {
    id: 'agent_1',
    name: 'Worker 1: Lexi',
    code: '🔍 Lexi',
    role: 'Shannon Entropy & URL Forensics',
    deskX: 14,
    deskY: 62,
    color: '#38BDF8',
    avatar: '🔍'
  },
  {
    id: 'agent_2',
    name: 'Worker 2: Dom',
    code: '🌐 Dom',
    role: 'WHOIS & Typosquatting Analysis',
    deskX: 25,
    deskY: 82,
    color: '#38BDF8',
    avatar: '🌐'
  },
  {
    id: 'agent_3',
    name: 'Worker 3: Rita',
    code: '⭐ Rita',
    role: 'Threat Feeds & VirusTotal Vault',
    deskX: 38,
    deskY: 62,
    color: '#38BDF8',
    avatar: '⭐'
  },
  {
    id: 'agent_4',
    name: 'Worker 4: Dexter',
    code: '🛰️ Dexter',
    role: 'DNS Switchboard & Fast-Flux TTL',
    deskX: 50,
    deskY: 82,
    color: '#38BDF8',
    avatar: '🛰️'
  },
  {
    id: 'agent_5',
    name: 'Worker 5: Hunter',
    code: '🎯 Hunter',
    role: 'MITRE ATT&CK Matrix Profiler',
    deskX: 62,
    deskY: 62,
    color: '#38BDF8',
    avatar: '🎯'
  },
  {
    id: 'agent_6',
    name: 'Worker 6: Pete',
    code: '👁️ Pete',
    role: 'Playwright Visual DOM & Logo Mimicry',
    deskX: 74,
    deskY: 82,
    color: '#A855F7',
    avatar: '👁️'
  },
  {
    id: 'agent_7',
    name: 'Worker 7: Memoria',
    code: '🧠 Memoria',
    role: 'Neo4j Threat Graph Memory Core',
    deskX: 86,
    deskY: 62,
    color: '#A855F7',
    avatar: '🧠'
  },
  {
    id: 'agent_8',
    name: 'Worker 8: Justina',
    code: '⚖️ Justina',
    role: 'Adversarial Debate Tribunal Chamber',
    deskX: 86,
    deskY: 34,
    color: '#F59E0B',
    avatar: '⚖️'
  }
];

// Target standing positions around the Manager's desk during the briefing
const MEETING_POSITIONS = {
  agent_1: { x: 38, y: 32 },
  agent_2: { x: 42, y: 38 },
  agent_3: { x: 46, y: 41 },
  agent_4: { x: 50, y: 43 },
  agent_5: { x: 54, y: 41 },
  agent_6: { x: 58, y: 38 },
  agent_7: { x: 62, y: 32 },
  agent_8: { x: 64, y: 26 }
};

export default function AnimatedOfficeBox({ isLoading, progress, currentStep, report, onScrollToReport }) {
  // Phases: 'IDLE' | 'CALL_TO_MANAGER' | 'AT_MANAGER' | 'RETURNING_TO_DESK' | 'WORK_PIPELINE' | 'REPORT_READY'
  const [phase, setPhase] = useState('IDLE');
  const [activeWorkerIdx, setActiveWorkerIdx] = useState(-1);
  const [managerSpeech, setManagerSpeech] = useState("Team, stay alert! Ready for incoming target links.");
  const [workerSpeech, setWorkerSpeech] = useState({});
  const [dossierPos, setDossierPos] = useState(null); // { fromX, fromY, toX, toY, active: bool }
  const [confettiFired, setConfettiFired] = useState(false);

  // Monitor loading and progress lifecycle
  useEffect(() => {
    if (isLoading) {
      setConfettiFired(false);

      if (progress <= 15) {
        // Step 1: Manager calls all 8 agents!
        setPhase('CALL_TO_MANAGER');
        setManagerSpeech("🚨 ATTENTION ALL 8 AGENTS! Stop what you're doing and REPORT TO MY DESK NOW!");
      } else if (progress > 15 && progress <= 28) {
        // Step 2: All 8 agents assemble around Manager's desk
        setPhase('AT_MANAGER');
        setManagerSpeech("Team! We have a live target link to analyze. Disperse to your desks, execute your tools, and pass your dossiers downstream!");
      } else if (progress > 28 && progress <= 38) {
        // Step 3: Agents return to their workstations
        setPhase('RETURNING_TO_DESK');
        setManagerSpeech("Dispersing! Worker 1 (Lexi), you kick off the chain of custody!");
      } else if (progress > 38 && progress < 100) {
        // Step 4: Sequential work and dossier handoff
        setPhase('WORK_PIPELINE');

        // Map progress (40-99%) to active worker index (0 to 7)
        const pipelineProgress = (progress - 40) / 60; // 0.0 to 1.0
        const currentWorkerIndex = Math.min(7, Math.max(0, Math.floor(pipelineProgress * 8)));
        setActiveWorkerIdx(currentWorkerIndex);

        const currentWorker = ROSTER[currentWorkerIndex + 1];
        setManagerSpeech(`Worker ${currentWorkerIndex + 1} (${currentWorker.code}) is executing tools and transferring telemetry...`);

        // Update worker speech bubble
        const speeches = {
          0: "Lexical & Entropy: Analyzing Shannon bits, token depths, and suspicious TLD...",
          1: "Domain Intel: Evaluating WHOIS registration age & Damerau-Levenshtein typosquatting...",
          2: "Reputation Feeds: Querying VirusTotal, AbuseIPDB, and Google Safe Browsing...",
          3: "DNS Switchboard: Checking MX presence, TTL evasion, and bulletproof ASN...",
          4: "MITRE ATT&CK: Mapping attack techniques T1566.002, T1583.001 to threat actors...",
          5: "Playwright Vision: Capturing live Chromium screen & inspecting credential input fields...",
          6: "Episodic Memory: Querying Neo4j threat graph for historical campaign overlaps...",
          7: "Debate Tribunal: Prosecutor vs Defender cross-examining live telemetry!"
        };
        setWorkerSpeech({ [currentWorker.id]: speeches[currentWorkerIndex] });

        // Calculate dossier handoff coordinates
        const fromWorker = ROSTER[currentWorkerIndex + 1];
        const toWorker = currentWorkerIndex < 7 ? ROSTER[currentWorkerIndex + 2] : ROSTER[0]; // last worker passes to manager
        setDossierPos({
          fromX: fromWorker.deskX,
          fromY: fromWorker.deskY,
          toX: toWorker.deskX,
          toY: toWorker.deskY,
          active: true
        });
      }
    } else if (report) {
      // Step 5: Final completion! All workers passed dossiers to manager
      setPhase('REPORT_READY');
      setActiveWorkerIdx(-1);
      setDossierPos(null);
      setManagerSpeech(`🎯 MISSION ACCOMPLISHED! Verdict: ${report.overall_verdict} (${report.risk_score}/100 [${report.risk_tier}]). Report Card is ready below!`);

      if (!confettiFired) {
        confetti({
          particleCount: 75,
          spread: 70,
          origin: { y: 0.6 }
        });
        setConfettiFired(true);
      }
    } else {
      setPhase('IDLE');
      setActiveWorkerIdx(-1);
      setDossierPos(null);
      setManagerSpeech("Office on standby. Paste any URL above and click Analyze to summon all 8 agents!");
    }
  }, [isLoading, progress, report]);

  // Compute current coordinates for each agent based on phase
  const getAgentPosition = (agent) => {
    if (agent.isManager) {
      return { x: agent.deskX, y: agent.deskY };
    }

    if (phase === 'CALL_TO_MANAGER') {
      // Halfway running towards manager
      const meeting = MEETING_POSITIONS[agent.id] || { x: 50, y: 35 };
      return {
        x: (agent.deskX + meeting.x) / 2,
        y: (agent.deskY + meeting.y) / 2,
        running: true
      };
    }

    if (phase === 'AT_MANAGER') {
      // Standing around manager's desk in meeting huddle
      const meeting = MEETING_POSITIONS[agent.id] || { x: 50, y: 35 };
      return { x: meeting.x, y: meeting.y, inMeeting: true };
    }

    if (phase === 'RETURNING_TO_DESK') {
      // Halfway running back to desk
      const meeting = MEETING_POSITIONS[agent.id] || { x: 50, y: 35 };
      return {
        x: (meeting.x + agent.deskX) / 2,
        y: (meeting.y + agent.deskY) / 2,
        running: true
      };
    }

    // Default: Sitting at desk
    return { x: agent.deskX, y: agent.deskY };
  };

  return (
    <div className="relative w-full max-w-5xl mx-auto my-6">
      {/* Outer Office Box Frame */}
      <div className="relative bg-gradient-to-b from-[#0B1120] via-surface to-[#0B1120] border-2 border-sky-500/40 rounded-3xl p-4 sm:p-6 shadow-2xl overflow-hidden backdrop-blur-2xl">
        {/* Overhead Alarm Siren Bar */}
        <div className="flex items-center justify-between pb-3 mb-4 border-b border-borderSubtle">
          <div className="flex items-center gap-2.5">
            <div className={`p-2 rounded-xl border flex items-center justify-center transition-all duration-300 ${
              phase !== 'IDLE' && phase !== 'REPORT_READY'
                ? 'bg-rose-500/20 border-rose-500 text-rose-400 animate-pulse shadow-glow-rose'
                : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
            }`}>
              <span className="text-base sm:text-lg">🚨</span>
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-display font-bold text-white text-sm sm:text-base tracking-tight">
                  Autonomous Multi-Agent SOC Office Box (9 Agents)
                </span>
                <span className={`text-[10px] font-mono px-2 py-0.5 rounded-full font-bold uppercase border ${
                  phase === 'IDLE'
                    ? 'bg-slate-800 text-slate-300 border-slate-700'
                    : phase === 'REPORT_READY'
                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                    : 'bg-amber-500/20 text-amber-300 border-amber-500/40 animate-pulse'
                }`}>
                  {phase === 'IDLE' && '● STANDBY'}
                  {phase === 'CALL_TO_MANAGER' && '🏃 SUMMONING AGENTS'}
                  {phase === 'AT_MANAGER' && '📢 MANAGER BRIEFING'}
                  {phase === 'RETURNING_TO_DESK' && '🏃 RUNNING TO DESKS'}
                  {phase === 'WORK_PIPELINE' && `⚡ WORKER ${activeWorkerIdx + 1}/8 ACTIVE`}
                  {phase === 'REPORT_READY' && '🎉 MASTER DOSSIER READY'}
                </span>
              </div>
              <p className="text-xs text-slate-400 font-mono">
                1 Incident Commander Manager + 8 Forensic Specialists • Sequential Custody Pipeline
              </p>
            </div>
          </div>

          {report && (
            <button
              onClick={onScrollToReport}
              className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-400 hover:to-teal-500 text-white font-mono text-xs font-bold flex items-center gap-1.5 shadow-glow-emerald transition-all active:scale-95 animate-bounce"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Jump to Report Card</span>
              <CornerRightDown className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Manager Command Broadcast Box */}
        <div className="mb-4 bg-surface2/90 border border-sky-500/30 rounded-2xl p-3 sm:p-4 flex items-center gap-3 shadow-lg">
          <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-700 flex items-center justify-center text-2xl shrink-0 shadow-md border border-emerald-400/50">
            👨‍✈️
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-xs font-mono font-bold text-emerald-400 uppercase tracking-wider">
                Manager Orchestrator (Chief Incident Commander)
              </span>
              <span className="text-[10px] text-slate-500 font-mono">Live Intercom</span>
            </div>
            <p className="text-xs sm:text-sm text-slate-100 font-display font-medium mt-0.5 truncate sm:whitespace-normal">
              "{managerSpeech}"
            </p>
          </div>
        </div>

        {/* The 2.5D Animated Office Floorplan */}
        <div className="relative w-full h-[460px] sm:h-[500px] bg-[#070C18] rounded-2xl border border-white/10 overflow-hidden shadow-inner select-none">
          {/* Floor Tile Pattern */}
          <div className="absolute inset-0 bg-[radial-gradient(#1E293B_1px,transparent_1px)] [background-size:24px_24px] opacity-40 pointer-events-none"></div>

          {/* Office Corridors & Carpet Markings */}
          <div className="absolute top-[48%] left-4 right-4 h-12 bg-sky-500/5 border-y border-sky-500/20 rounded pointer-events-none"></div>
          <div className="absolute top-4 bottom-4 left-[46%] w-16 bg-sky-500/5 border-x border-sky-500/20 rounded pointer-events-none"></div>

          {/* Central War Room / Manager Briefing Zone Ring */}
          <div className="absolute top-[20%] left-[36%] w-[28%] h-[32%] rounded-full border-2 border-dashed border-emerald-500/30 bg-emerald-500/5 pointer-events-none flex items-center justify-center">
            <span className="text-[9px] font-mono font-semibold text-emerald-400/50 uppercase tracking-widest -mt-16">
              Command Briefing Hub
            </span>
          </div>

          {/* Physical Water Cooler & Server Racks for Atmosphere */}
          <div className="absolute top-4 left-4 p-2 rounded-lg bg-surface border border-borderSubtle text-[10px] font-mono text-slate-400 flex items-center gap-1.5 shadow">
            <span>🥤 Water Cooler</span>
          </div>
          <div className="absolute top-4 right-4 p-2 rounded-lg bg-surface border border-borderSubtle text-[10px] font-mono text-slate-400 flex items-center gap-1.5 shadow">
            <span>🖥️ FastMCP Racks</span>
          </div>

          {/* Flying Evidence Dossier / Briefcase Packet (Animated Handoff) */}
          {dossierPos && dossierPos.active && (
            <div
              className="absolute z-30 transition-all duration-700 ease-in-out pointer-events-none"
              style={{
                left: `${(dossierPos.fromX + dossierPos.toX) / 2}%`,
                top: `${(dossierPos.fromY + dossierPos.toY) / 2}%`,
                transform: 'translate(-50%, -50%)'
              }}
            >
              <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-gradient-to-r from-amber-400 to-yellow-500 text-black text-[10px] font-mono font-bold shadow-glow-amber animate-bounce border border-white">
                <span>📁 DOSSIER HANDOFF</span>
                <span className="animate-ping">✨</span>
              </div>
            </div>
          )}

          {/* Render the 9 Animated Agents */}
          {ROSTER.map((agent, idx) => {
            const pos = getAgentPosition(agent);
            const isManager = agent.isManager;
            const isWorkerActive = !isManager && activeWorkerIdx === (idx - 1);
            const isWorkerDone = !isManager && activeWorkerIdx > (idx - 1);

            return (
              <div
                key={agent.id}
                className="absolute z-20 transition-all duration-700 ease-in-out -translate-x-1/2 -translate-y-1/2 flex flex-col items-center"
                style={{
                  left: `${pos.x}%`,
                  top: `${pos.y}%`
                }}
              >
                {/* Active Worker Speech Bubble */}
                {workerSpeech[agent.id] && isWorkerActive && (
                  <div className="absolute -top-12 z-40 bg-surface/95 border border-sky-400 px-3 py-1 rounded-xl text-[10px] font-mono text-sky-200 shadow-glow-cyan whitespace-nowrap animate-pulse">
                    {workerSpeech[agent.id]}
                  </div>
                )}

                {/* Desk Base Structure (when at their workstation) */}
                {!pos.inMeeting && !pos.running && (
                  <div className="absolute -bottom-2 w-14 sm:w-16 h-8 bg-surface2/90 border border-borderSubtle rounded-lg -z-10 shadow-sm flex items-center justify-center">
                    <span className="text-[8px] font-mono text-slate-500">{agent.code.split(' ')[1]}</span>
                  </div>
                )}

                {/* Agent Animated Character Avatar */}
                <div className="relative group cursor-pointer">
                  {/* Active Aura Pulse */}
                  {isWorkerActive && (
                    <div className="absolute -inset-2 rounded-full bg-sky-400/40 animate-ping"></div>
                  )}

                  {/* Character Token */}
                  <div className={`relative w-10 h-10 sm:w-12 sm:h-12 rounded-2xl flex items-center justify-center text-xl sm:text-2xl shadow-md border-2 transition-all duration-300 ${
                    isManager
                      ? 'bg-gradient-to-tr from-emerald-600 to-teal-400 border-white shadow-glow-emerald scale-110'
                      : isWorkerActive
                      ? 'bg-gradient-to-tr from-sky-600 to-blue-500 border-amber-300 shadow-glow-cyan animate-bounce'
                      : isWorkerDone
                      ? 'bg-surface2 border-emerald-400/60 text-white'
                      : 'bg-surface border-surfaceBorder text-slate-300'
                  }`}>
                    <span>{agent.avatar}</span>

                    {/* Status Badge */}
                    {isWorkerDone && (
                      <div className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-emerald-500 text-white text-[9px] flex items-center justify-center font-bold">
                        ✓
                      </div>
                    )}
                  </div>
                </div>

                {/* Character Name Label */}
                <div className="mt-1 px-1.5 py-0.5 rounded bg-black/80 border border-borderSubtle text-[9px] font-mono text-slate-200 whitespace-nowrap text-center">
                  <span className="font-bold text-white">{agent.code}</span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Pipeline Execution Flow Legend */}
        <div className="mt-4 pt-3 border-t border-borderSubtle flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs font-mono">
          <div className="flex items-center gap-2 overflow-x-auto text-[11px] text-slate-400">
            <span className="text-white font-bold">Chain of Custody:</span>
            <span className={activeWorkerIdx >= 0 ? "text-sky-400 font-bold" : ""}>1. Lexi</span> ➔
            <span className={activeWorkerIdx >= 1 ? "text-sky-400 font-bold" : ""}>2. Dom</span> ➔
            <span className={activeWorkerIdx >= 2 ? "text-sky-400 font-bold" : ""}>3. Rita</span> ➔
            <span className={activeWorkerIdx >= 3 ? "text-sky-400 font-bold" : ""}>4. Dexter</span> ➔
            <span className={activeWorkerIdx >= 4 ? "text-sky-400 font-bold" : ""}>5. Hunter</span> ➔
            <span className={activeWorkerIdx >= 5 ? "text-sky-400 font-bold" : ""}>6. Pete</span> ➔
            <span className={activeWorkerIdx >= 6 ? "text-sky-400 font-bold" : ""}>7. Memoria</span> ➔
            <span className={activeWorkerIdx >= 7 ? "text-sky-400 font-bold" : ""}>8. Justina</span> ➔
            <span className={report ? "text-emerald-400 font-bold" : ""}>👨‍✈️ Manager Orchestrator</span>
          </div>

          <div className="text-[11px] text-slate-400">
            Progress: <span className="text-sky-300 font-bold">{progress}%</span>
          </div>
        </div>
      </div>
    </div>
  );
}
