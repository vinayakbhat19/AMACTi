import React, { useState, useEffect } from 'react';
import { 
  Building2, Users, Bell, Monitor, FileText, ArrowRight, 
  Sparkles, ShieldCheck, ShieldAlert, Cpu, Eye, Network, CheckCircle, Flame
} from 'lucide-react';

const AGENTS = [
  {
    id: 'orchestrator',
    name: 'Chief Orches',
    role: 'Lead Supervisor',
    color: '#3B82F6', // Blue
    avatar: '👨‍✈️',
    homePos: { x: 50, y: 35 },
    meetingPos: { x: 50, y: 15 },
    deskLabel: 'Command Center'
  },
  {
    id: 'url_analysis',
    name: 'Lexi Lexical',
    role: 'URL Inspector',
    color: '#60A5FA', // Light blue
    avatar: '🔍',
    homePos: { x: 12, y: 55 },
    meetingPos: { x: 38, y: 12 },
    deskLabel: 'Lexical Desk'
  },
  {
    id: 'domain_intel',
    name: 'Dom Dominic',
    role: 'WHOIS Analyst',
    color: '#34D399', // Emerald
    avatar: '🌐',
    homePos: { x: 30, y: 55 },
    meetingPos: { x: 44, y: 12 },
    deskLabel: 'Registry Desk'
  },
  {
    id: 'reputation',
    name: 'Rita Rep',
    role: 'Threat Monitor',
    color: '#F59E0B', // Amber
    avatar: '⭐',
    homePos: { x: 70, y: 55 },
    meetingPos: { x: 56, y: 12 },
    deskLabel: 'VirusTotal Desk'
  },
  {
    id: 'dns_infra',
    name: 'Dexter DNS',
    role: 'Network Engineer',
    color: '#A78BFA', // Purple
    avatar: '🛰️',
    homePos: { x: 88, y: 55 },
    meetingPos: { x: 62, y: 12 },
    deskLabel: 'Server Racks'
  },
  {
    id: 'threat_intel',
    name: 'Hunter Mitch',
    role: 'MITRE Hunter',
    color: '#EC4899', // Pink
    avatar: '🎯',
    homePos: { x: 12, y: 82 },
    meetingPos: { x: 38, y: 20 },
    deskLabel: 'ATT&CK Board'
  },
  {
    id: 'visual_analysis',
    name: 'Pixel Pete',
    role: 'Visual Forensic',
    color: '#F472B6', // Rose
    avatar: '👁️',
    homePos: { x: 30, y: 82 },
    meetingPos: { x: 44, y: 20 },
    deskLabel: 'Vision & Screen Lab'
  },
  {
    id: 'episodic_memory',
    name: 'Memoria Neo',
    role: 'Graph Archivist',
    color: '#818CF8', // Indigo
    avatar: '🧠',
    homePos: { x: 70, y: 82 },
    meetingPos: { x: 56, y: 20 },
    deskLabel: 'Neo4j Vault'
  },
  {
    id: 'debate_verification',
    name: 'Judge Justina',
    role: 'Tribunal Arbiter',
    color: '#F87171', // Red
    avatar: '⚖️',
    homePos: { x: 88, y: 82 },
    meetingPos: { x: 62, y: 20 },
    deskLabel: 'Debate Chamber'
  }
];

export default function OfficeAnimatedUI({ 
  currentStep, 
  progress, 
  targetUrl, 
  currentReport,
  onOpenReport 
}) {
  // Office animation stages:
  // 0: IDLE
  // 1: CALL_TO_MEETING (Alarm ringing, walking to War Room)
  // 2: IN_MEETING (Briefing on URL at the conference table)
  // 3: WALKING_TO_DESKS (Dispersing with assignment)
  // 4: WORKING_AT_DESKS (Recon, DOM screenshot, DNS, Graph querying)
  // 5: FINAL_MEETING (Re-assembling in debate tribunal)
  // 6: COMPLETE (Orchestrator brings report forward)

  const [stage, setStage] = useState(0);
  const [speechBubble, setSpeechBubble] = useState({});
  const [activePacket, setActivePacket] = useState(null);

  useEffect(() => {
    if (!targetUrl || progress === 0) {
      setStage(0);
      setSpeechBubble({});
      return;
    }

    if (progress > 0 && progress < 20) {
      // Step 1: Orchestrator rings bell, everyone rushes to meeting room
      setStage(1);
      setSpeechBubble({
        orchestrator: `🚨 EMERGENCY! New URL detected: ${targetUrl.slice(0, 30)}... All agents report to the War Room!`,
        url_analysis: 'Coming Chief!',
        visual_analysis: 'Booting browser viewport...'
      });

      const timer = setTimeout(() => {
        setStage(2); // In meeting
        setSpeechBubble({
          orchestrator: `Here is the target. Take your briefs, run parallel reconnaissance, and cross-verify!`,
          domain_intel: 'Checking WHOIS and typosquatting.',
          dns_infra: 'Verifying MX and server racks.'
        });
      }, 2500);

      return () => clearTimeout(timer);
    } 
    else if (progress >= 20 && progress < 70) {
      // Step 3 & 4: Back to desks, working
      setStage(4);
      setSpeechBubble({
        orchestrator: 'Monitoring real-time telemetry...',
        visual_analysis: '📸 Screen captured! 1280x800 resolution.',
        url_analysis: 'Calculating Shannon entropy & TLD...',
        domain_intel: 'Evaluating registrar & domain age.',
        reputation: 'Querying VirusTotal & Abuse feeds...',
        episodic_memory: 'Cross-referencing past campaigns in Neo4j...'
      });

      // Animated packet moving between stations
      setActivePacket({ from: 'visual_analysis', to: 'episodic_memory' });
    } 
    else if (progress >= 70 && progress < 95) {
      // Step 5: Final Meeting / Adversarial Tribunal
      setStage(5);
      setSpeechBubble({
        orchestrator: 'Convene the Adversarial Tribunal in the War Room!',
        debate_verification: 'Prosecutor vs Defender arguments in session. Cross-examining hard IOCs...',
        episodic_memory: 'Memory match: Linked to Operation Fake-KYC.'
      });
      setActivePacket(null);
    } 
    else if (progress >= 95 || currentReport) {
      // Step 6: Complete
      setStage(6);
      setSpeechBubble({
        orchestrator: `Consensus reached! Verdict: ${currentReport?.overall_verdict || 'EVALUATED'} (${currentReport?.risk_score || 95}/100). Click to view report!`,
        debate_verification: 'Case closed.',
        url_analysis: 'Ready for next task.'
      });
      setActivePacket(null);
    }
  }, [progress, targetUrl, currentReport]);

  const getAgentPosition = (agent) => {
    switch (stage) {
      case 1:
      case 2:
      case 5:
        return agent.meetingPos;
      case 0:
      case 3:
      case 4:
      case 6:
      default:
        return agent.homePos;
    }
  };

  return (
    <div className="bg-surface border border-blue-500/30 rounded-2xl p-4 sm:p-6 shadow-2xl mb-6 relative overflow-hidden">
      {/* Top Bar with Status and View Report Shortcut */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-borderSubtle mb-4">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-xl bg-blue-500/20 text-blue-400 border border-blue-500/30 flex items-center justify-center">
            <Building2 className="w-5 h-5 animate-pulse" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="font-display font-bold text-white text-base">
                AMACTI Virtual SOC Cyber Defense Office
              </h3>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 font-semibold">
                ● Live Autonomous Floorplan
              </span>
            </div>
            <p className="text-xs text-slate-400">
              Watch real-time animated agent characters move from their desks to the War Room, execute tool calls, and debate verdicts.
            </p>
          </div>
        </div>

        {currentReport && (
          <button
            onClick={onOpenReport}
            className="px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white transition flex items-center gap-2 shadow-lg shadow-blue-600/30 self-start sm:self-center"
          >
            <FileText className="w-4 h-4" />
            <span>Open Report Dashboard</span>
          </button>
        )}
      </div>

      {/* Office Floor Canvas Container */}
      <div className="relative w-full h-[520px] bg-[#080C16] border border-borderSubtle rounded-2xl overflow-hidden shadow-inner select-none">
        {/* Floor Grid pattern */}
        <div 
          className="absolute inset-0 opacity-15 pointer-events-none"
          style={{
            backgroundImage: 'radial-gradient(circle at 1px 1px, #4A8FFF 1px, transparent 0)',
            backgroundSize: '24px 24px'
          }}
        ></div>

        {/* Ceiling Alert Siren (Active in stage 1) */}
        {stage === 1 && (
          <div className="absolute top-2 left-1/2 -translate-x-1/2 flex items-center gap-2 px-3 py-1 rounded-full bg-rose-500/20 border border-rose-500/50 text-rose-300 text-xs font-mono font-bold animate-bounce z-30">
            <Bell className="w-4 h-4 text-rose-400 animate-spin" />
            <span>ALL-HANDS EMERGENCY: NEW TARGET BRIEFING</span>
          </div>
        )}

        {/* 🏢 1. Central War Room / Conference Chamber (Top Center) */}
        <div className="absolute top-4 left-1/2 -translate-x-1/2 w-[340px] sm:w-[420px] h-[150px] bg-surface2/90 border-2 border-dashed border-blue-500/40 rounded-2xl p-3 flex flex-col items-center justify-between shadow-2xl z-10 backdrop-blur-sm">
          <div className="flex items-center justify-between w-full text-[10px] font-mono text-slate-400 px-2">
            <span className="flex items-center gap-1.5 text-blue-400 font-bold uppercase">
              <Users className="w-3.5 h-3.5" />
              Central War Room & Debate Chamber
            </span>
            <span className="text-slate-500">ZONE-01</span>
          </div>

          {/* Conference Table */}
          <div className="w-[85%] h-[54px] bg-[#10172A] border border-blue-500/50 rounded-xl flex items-center justify-center relative shadow-lg">
            {/* Screen Projector Displaying URL */}
            <div className="px-3 py-1 rounded bg-black/60 border border-blue-400/30 text-[10px] font-mono text-blue-300 truncate max-w-[90%] text-center">
              {targetUrl ? (
                <span className="flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-rose-500 animate-ping"></span>
                  Target: {targetUrl}
                </span>
              ) : (
                <span className="text-slate-500 italic">Standing by for target input...</span>
              )}
            </div>
          </div>

          <div className="text-[10px] font-mono text-slate-500">
            {stage === 2 || stage === 5 ? (
              <span className="text-emerald-400 animate-pulse font-semibold">
                ● ACTIVE SESSION: {stage === 2 ? 'Mission Briefing' : 'Adversarial Debate'}
              </span>
            ) : (
              'Conference Table • 9 Assigned Seats'
            )}
          </div>
        </div>

        {/* 🪑 2. Workstations & Cubicles around the office floor */}
        {AGENTS.map((agent) => {
          const isWorking = stage === 4;
          return (
            <div
              key={agent.id}
              className="absolute transform -translate-x-1/2 -translate-y-1/2 w-28 h-20 bg-surface/90 border border-borderSubtle hover:border-blue-500/40 rounded-xl p-2 flex flex-col justify-between shadow-md transition"
              style={{
                left: `${agent.homePos.x}%`,
                top: `${agent.homePos.y}%`
              }}
            >
              <div className="flex items-center justify-between text-[9px] font-mono text-slate-400">
                <span className="truncate font-semibold text-slate-300">{agent.deskLabel}</span>
                <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: agent.color }}></span>
              </div>

              {/* Desk Equipment Display */}
              <div className="flex items-center justify-center gap-1.5 my-1">
                <div className={`p-1 rounded bg-background border border-borderSubtle text-[11px] ${isWorking ? 'border-blue-500 text-blue-400 animate-bounce' : 'text-slate-500'}`}>
                  <Monitor className="w-3.5 h-3.5" />
                </div>
                {isWorking && (
                  <span className="text-[8px] font-mono text-emerald-400 font-bold animate-pulse">
                    RUNNING
                  </span>
                )}
              </div>

              <div className="text-[8px] font-mono text-slate-400 text-center truncate">
                {agent.role}
              </div>
            </div>
          );
        })}

        {/* 🚶 3. Animated Agent Characters */}
        {AGENTS.map((agent) => {
          const pos = getAgentPosition(agent);
          const speech = speechBubble[agent.id];
          const isAtDesk = stage === 0 || stage === 4 || stage === 6;

          return (
            <div
              key={`char-${agent.id}`}
              className="absolute z-20 transition-all duration-1000 ease-in-out flex flex-col items-center pointer-events-auto group cursor-pointer"
              style={{
                left: `${pos.x}%`,
                top: `${pos.y}%`,
                transform: 'translate(-50%, -50%)'
              }}
            >
              {/* Dynamic Speech Bubble */}
              {speech && (
                <div className="absolute -top-12 z-30 px-2.5 py-1 rounded-lg bg-black/90 border border-white/20 text-[10px] font-mono text-white whitespace-nowrap shadow-2xl animate-fadeIn">
                  {speech}
                  <div className="absolute top-full left-1/2 -translate-x-1/2 w-0 h-0 border-x-4 border-x-transparent border-t-4 border-t-black/90"></div>
                </div>
              )}

              {/* Character Avatar / Sprite */}
              <div 
                className="w-10 h-10 rounded-full flex items-center justify-center shadow-xl border-2 transition transform group-hover:scale-110"
                style={{
                  backgroundColor: `${agent.color}25`,
                  borderColor: agent.color
                }}
              >
                <span className="text-lg leading-none">{agent.avatar}</span>
              </div>

              {/* Character Name Tag */}
              <div className="mt-1 px-1.5 py-0.5 rounded bg-background/80 border border-borderSubtle text-[9px] font-mono text-slate-300 font-medium whitespace-nowrap shadow">
                {agent.name}
              </div>
            </div>
          );
        })}

        {/* 📬 4. Animated Handoff Packet */}
        {activePacket && (
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 px-2.5 py-1 rounded-full bg-blue-600/90 text-white font-mono text-[9px] flex items-center gap-1.5 shadow-xl animate-pulse z-25">
            <Sparkles className="w-3 h-3 text-amber-300" />
            <span>Evidence Dossier Handoff: Screen & DOM ➔ Neo4j Vault</span>
          </div>
        )}

        {/* Stage Notification Banner (Bottom Left) */}
        <div className="absolute bottom-3 left-3 bg-background/90 border border-borderSubtle rounded-xl px-3 py-1.5 text-xs font-mono text-slate-300 z-10 flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-blue-500 animate-ping"></span>
          <span>
            {stage === 0 && 'Office Idle: Ready for new suspicious URL submission.'}
            {stage === 1 && 'Siren Active: Agents walking to War Room for briefing.'}
            {stage === 2 && 'War Room Briefing: Orchestrator assigning reconnaissance tasks.'}
            {stage === 4 && 'Autonomous Execution: Agents running tools at their workstations.'}
            {stage === 5 && 'Adversarial Tribunal: Prosecutor and Defender debating verdict.'}
            {stage === 6 && 'Investigation Complete! Final threat dossier finalized.'}
          </span>
        </div>
      </div>
    </div>
  );
}
