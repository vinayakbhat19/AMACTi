import React, { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import IsometricOfficeCanvas, { AGENT_DEFS } from './components/IsometricOfficeCanvas';
import ThreatReportView from './components/ThreatReportView';
import DebateViewer from './components/DebateViewer';
import MemoryGraphViewer from './components/MemoryGraphViewer';
import VisualPreview from './components/VisualPreview';
import ModelGatewayPanel from './components/ModelGatewayPanel';
import HistoryDrawer from './components/HistoryDrawer';
import StixExportModal from './components/StixExportModal';
import LiveStreamPanel from './components/LiveStreamPanel';
import InvestigationTraceView from './components/InvestigationTraceView';
import {
  getSystemStatus,
  getInvestigations,
  getInvestigationById,
  getInvestigationTrace,
  postInvestigate,
  streamInvestigate,
  getGatewayMetrics,
  getAuthToken,
  setAuthToken
} from './api/client';
import {
  createInitialStreamState,
  applyStreamEvent,
  cancelStreamState,
  markStreamDisconnected,
  markStreamTimedOut
} from './utils/streamReducer';
import { Shield, Play, Pause, SkipForward, RotateCcw, Activity, Server, FileText, Database, Cpu, Scale, Network, Eye, BarChart3 } from 'lucide-react';

const MGR_START = { x: 432, y: 368 };
const MGR_DESK = { x: 446, y: 356 };

export const IDLE_NARRATION = (
  <>
    Enter a URL above and click <strong>Analyze URL</strong>. AMACTI Manager will brief all 8 specialist agents, who gather at the central desk, perform sequential file handoffs, and return findings.
  </>
);

export function buildTargetBriefingNarration(target) {
  const truncatedTarget = `${target.substring(0, 50)}${target.length > 50 ? '…' : ''}`;
  return (
    <>
      AMACTI Manager received project dossier for: <strong>{truncatedTarget}</strong>. All agents gathering at middle desk for briefing and file handover.
    </>
  );
}

export function buildDecisionSynthesisNarration(verdictLabel, riskScore, rationale) {
  return (
    <>
      <strong>Decision Agent</strong> synthesized findings from all 8 specialist agents. <strong>Verdict: {verdictLabel}</strong> (Aggregated Score: {riskScore}/100). {rationale}
    </>
  );
}

export function normalizeReportVerdict(rawVerdict) {
  const raw = typeof rawVerdict === 'string' ? rawVerdict.trim().toLowerCase() : '';
  if (raw === 'malicious') return 'malicious';
  if (raw === 'suspicious') return 'suspicious';
  if (raw === 'insufficient_evidence' || raw === 'insufficient') return 'insufficient_evidence';
  if (raw === 'benign' || raw === 'safe') return 'safe';
  return 'insufficient_evidence';
}

export function createInvestigationRequestTracker() {
  let seq = 0;
  let activeController = null;

  return {
    begin() {
      if (activeController) {
        activeController.abort();
      }
      seq += 1;
      activeController = typeof AbortController !== 'undefined' ? new AbortController() : null;
      return {
        id: seq,
        signal: activeController ? activeController.signal : undefined
      };
    },
    invalidate() {
      if (activeController) {
        activeController.abort();
        activeController = null;
      }
      seq += 1;
      return seq;
    },
    isCurrent(id) {
      return id === seq;
    }
  };
}

function generateFindings(url, agentId) {
  const isOfficial = /google\.com|github\.com|wikipedia\.org|onlinesbi\.sbi|microsoft\.com|gov\.in|pages\.dev|vercel\.app|netlify\.app|github\.io/i.test(url);
  const isSuspicious = /paypal|amazon|secure.*login|verify.*pin|win.*free|claim.*prize|paytm.*kyc/i.test(url);
  const isMalicious = /\.tk|\.xyz|\.ml|shell\.php|wp-login|192\.168|admin.*php/i.test(url);
  const isIP = /\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}/.test(url);
  const level = isMalicious ? 'critical' : isSuspicious ? 'suspicious' : isOfficial ? 'clean' : 'unverified';

  const findings = {
    1: { // Domain Inspector
      clean: { score: 6, iocs: [], text: "Verified enterprise registrar · Clean WHOIS verification history" },
      unverified: { score: 65, iocs: ["unverified-domain"], text: "Host not in trusted directory · Probing live DNS A/AAAA records & registry age..." },
      suspicious: { score: 72, iocs: ["new-domain", "anon-whois"], text: "Domain registered recently · Anonymous WHOIS privacy guard · Suspicious TLD" },
      critical: { score: 92, iocs: ["ip-host", "new-domain"], text: `IP-based host (${isIP ? url : 'no PTR'}) · No legitimate domain record · High-risk` }
    },
    2: { // Network Scanner
      clean: { score: 5, iocs: [], text: "Ports 80/443 open · Verified Anycast CDN edge · No unexpected ports" },
      unverified: { score: 60, iocs: [], text: "Probing TCP ports 80/443 & connectivity socket state..." },
      suspicious: { score: 55, iocs: ["open-ports"], text: "Unusual ports open (8080, 8443) · Shared hosting on abuse-flagged IP range" },
      critical: { score: 88, iocs: ["open-ports", "suspicious-service"], text: "Port 22, 3306 exposed · Admin panel accessible · C2 beacon indicator" }
    },
    3: { // SSL Verifier
      clean: { score: 4, iocs: [], text: "Valid TLS 1.3 cert · Issued by trusted CA DigiCert · Active cipher suite" },
      unverified: { score: 55, iocs: [], text: "Validating SSL/TLS certificate chain & cipher handshake..." },
      suspicious: { score: 72, iocs: ["self-signed", "short-cert"], text: "90-day free cert · First issued same day as domain · Mismatched CN" },
      critical: { score: 95, iocs: ["no-tls", "cert-mismatch"], text: "No HTTPS · Certificate mismatch · Expired cert on credential login page" }
    },
    4: { // Phishing Detector
      clean: { score: 5, iocs: [], text: "No brand impersonation detected · Legitimate business content verified" },
      unverified: { score: 40, iocs: [], text: "Evaluating lexical structure & keyword entropy..." },
      suspicious: { score: 84, iocs: ["brand-spoof", "urgency"], text: "Mimics PayPal/Amazon/Bank branding · Urgency language ('verify now') · Input form" },
      critical: { score: 97, iocs: ["brand-spoof", "cred-harvest", "urgency"], text: "Exact brand clone · Credential harvesting form · Fake CAPTCHA overlay detected" }
    },
    5: { // Malware Analyzer
      clean: { score: 3, iocs: [], text: "No malicious scripts · No obfuscated JS · Clean DOM tree verified" },
      unverified: { score: 30, iocs: [], text: "Scanning script tags & payload execution signatures..." },
      suspicious: { score: 61, iocs: ["obfuscated-js"], text: "Heavily obfuscated JavaScript · Hidden iframe · Cookie stealer exfiltration pattern" },
      critical: { score: 94, iocs: ["drive-by", "exploit-kit", "obfuscated-js"], text: "Drive-by download triggered · Exploit kit signature match · Dropper payload detected" }
    },
    6: { // Reputation Checker
      clean: { score: 2, iocs: [], text: "Not on any blocklist · 0 VirusTotal engine flags · Clean reputation score" },
      unverified: { score: 35, iocs: [], text: "Querying threat reputation feeds & community reports..." },
      suspicious: { score: 76, iocs: ["blocklist-hit"], text: "Flagged on 4/90 VirusTotal engines · PhishTank community pending review" },
      critical: { score: 99, iocs: ["blocklist-hit", "vt-flag"], text: "Listed on 73/90 VT engines · PhishTank confirmed · Google Safe Browsing blocked" }
    },
    7: { // Redirect Tracer
      clean: { score: 4, iocs: [], text: "0 redirects · Direct URL · No cloaking or evasion techniques detected" },
      unverified: { score: 30, iocs: [], text: "Tracing HTTP status codes & redirect destination chain..." },
      suspicious: { score: 58, iocs: ["redirect-chain"], text: "4 redirect hops through 3 countries · Cloaking suspected · Geo-targeting headers" },
      critical: { score: 91, iocs: ["redirect-chain", "cloaking", "geo-target"], text: "7 redirect hops · Destination differs for crawlers vs user-agents · C2 callback" }
    },
    8: { // Report Compiler
      clean: { score: 5, iocs: [], text: "Compiled: Verified legitimate baseline. Threat score: LOW. No operational action required." },
      unverified: { score: 50, iocs: [], text: "Awaiting live Decision Agent multi-agent synthesis & dynamic weight aggregation..." },
      suspicious: { score: 70, iocs: [], text: "Compiled: URL exhibits multiple suspicious indicators. Threat score: MEDIUM. User caution advised." },
      critical: { score: 95, iocs: [], text: "Compiled: URL is confirmed MALICIOUS. Threat score: CRITICAL. Block immediately at firewall edge." }
    }
  };

  return findings[agentId]?.[level] || findings[agentId]?.unverified;
}

function getURLVerdict(url) {
  if (/\.tk|\.xyz|\.ml|shell\.php|wp-login|192\.168|admin.*php/i.test(url)) return 'malicious';
  if (/paypal|amazon|secure.*login|verify.*pin|win.*free|claim.*prize|paytm.*kyc|sbi.*reward/i.test(url)) return 'malicious';
  if (/google\.com|github\.com|wikipedia\.org|onlinesbi\.sbi|microsoft\.com|gov\.in/i.test(url)) return 'safe';
  // Unknown, unresolvable, or unverified targets must not default to safe
  return 'suspicious';
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function ease(t) {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

export default function App() {
  // Navigation & Views: 'office' | 'report' | 'trace' | 'debate' | 'memory' | 'visual' | 'gateway'
  const [view, setView] = useState(() => {
    if (typeof window === 'undefined') return 'office';
    const v = new URLSearchParams(window.location.search).get('view');
    return ['office', 'report', 'trace', 'debate', 'memory', 'visual', 'gateway'].includes(v) ? v : 'office';
  });
  const [camera, setCamera] = useState('iso');

  // Input & Simulation State
  const [urlInput, setUrlInput] = useState('https://secure-login.update-paypal.com/verify');
  const [activeUrl, setActiveUrl] = useState('');
  const [phase, setPhase] = useState('IDLE');
  const [activeIdx, setActiveIdx] = useState(0);
  const [progress, setProgress] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);

  // Findings & Scores
  const [completed, setCompleted] = useState(new Set());
  const [handoffs, setHandoffs] = useState(0);
  const [logs, setLogs] = useState([]);
  const [outputs, setOutputs] = useState({});
  const [allIoCs, setAllIoCs] = useState([]);
  const [threatScore, setThreatScore] = useState(0);
  const [verdict, setVerdict] = useState('safe');
  const [narration, setNarration] = useState(IDLE_NARRATION);
  const [stageStatusLabel, setStageStatusLabel] = useState('Awaiting URL');
  const [backendStatus, setBackendStatus] = useState('idle'); // 'idle' | 'pending' | 'complete' | 'failed'

  // Office Actors State
  const [manager, setManager] = useState({
    pos: { ...MGR_START },
    start: { ...MGR_START },
    target: { ...MGR_DESK },
    flying: false
  });
  const [agents, setAgents] = useState(
    AGENT_DEFS.map((d) => ({
      ...d,
      pos: { ...d.desk },
      start: { ...d.desk },
      target: { ...d.desk },
      moving: false,
      working: false,
      done: false,
      score: 0
    }))
  );
  const [file, setFile] = useState({ visible: false, pos: { x: 480, y: 282 } });

  // Modals & History
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [isStixModalOpen, setIsStixModalOpen] = useState(false);
  const [demoMode, setDemoMode] = useState(false);
  const [investigations, setInvestigations] = useState([]);
  const [currentReport, setCurrentReport] = useState(null);
  const reportRef = useRef(null);
  const requestTrackerRef = useRef(null);
  if (!requestTrackerRef.current) {
    requestTrackerRef.current = createInvestigationRequestTracker();
  }
  const wsAbortRef = useRef(null);
  const [streamState, setStreamState] = useState(() => createInitialStreamState(0));
  const streamStateRef = useRef(streamState);
  const [systemStatus, setSystemStatus] = useState(null);
  const [gatewayMetrics, setGatewayMetrics] = useState(null);
  const [authRequired, setAuthRequired] = useState(() => !getAuthToken());
  const [tokenInput, setTokenInput] = useState(() => getAuthToken());
  const [authErrorMsg, setAuthErrorMsg] = useState('');

  const fileInputRef = useRef(null);

  const handleFileUpload = (e) => {
    const uploadedFile = e.target.files?.[0];
    if (!uploadedFile) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const text = event.target?.result;
      if (typeof text === 'string') {
        const match = text.match(/https?:\/\/[^\s"',]+/i);
        const urlToUse = match ? match[0] : text.trim().split('\n')[0].trim();
        if (urlToUse) {
          setUrlInput(urlToUse);
          handleAnalyzeURL(urlToUse);
        }
      }
    };
    reader.readAsText(uploadedFile);
  };

  // Decoupled completion gates for backend agents vs 3D office animation
  const backendDoneRef = useRef(false);
  const animDoneRef = useRef(false);

  // Ref for animation loop
  const simRef = useRef({
    phase,
    activeIdx,
    progress,
    playing,
    speed,
    completed,
    manager,
    agents,
    file,
    url: activeUrl,
    verdict,
    threatScore,
    allIoCs,
    outputs
  });

  // Keep simRef in sync with mutable values
  useEffect(() => {
    simRef.current = {
      phase,
      activeIdx,
      progress,
      playing,
      speed,
      completed,
      manager,
      agents,
      file,
      url: activeUrl,
      verdict,
      threatScore,
      allIoCs,
      outputs
    };
  }, [phase, activeIdx, progress, playing, speed, completed, manager, agents, file, activeUrl, verdict, threatScore, allIoCs, outputs]);

  const refreshDashboardData = useCallback(() => {
    if (!getAuthToken()) {
      setAuthRequired(true);
      return () => {};
    }
    const tracker = requestTrackerRef.current;
    const { id: initReqId, signal: initSignal } = tracker.begin();
    getSystemStatus()
      .then((s) => {
        setSystemStatus(s);
        setAuthRequired(false);
        setAuthErrorMsg('');
      })
      .catch((err) => {
        if (err?.status === 401 || err?.status === 403) {
          setAuthToken('');
          setAuthRequired(true);
          setAuthErrorMsg('Invalid Bearer token — check AMACTI_ADMIN_TOKEN or AMACTI_API_TOKEN and try again.');
        }
      });
    getInvestigations(15).then((data) => {
      if (!tracker.isCurrent(initReqId)) return;
      setInvestigations(data || []);
      const urlInvId = typeof window !== 'undefined'
        ? new URLSearchParams(window.location.search).get('investigation')
        : null;
      const targetId = urlInvId || (data && data.length > 0 ? data[0].id : null);
      if (targetId && (!reportRef.current || urlInvId)) {
        getInvestigationById(targetId, { signal: initSignal }).then((fullRep) => {
          if (!tracker.isCurrent(initReqId)) return;
          if (fullRep) {
            reportRef.current = fullRep;
            setCurrentReport(fullRep);
            setBackendStatus('complete');
            setActiveUrl(fullRep.target_url);
            setUrlInput(fullRep.target_url);
            setVerdict(normalizeReportVerdict(fullRep.overall_verdict));
            if (typeof fullRep.risk_score === 'number') {
              setThreatScore(fullRep.risk_score);
            }
          }
        }).catch(() => { });
      }
    }).catch(() => { });
    getGatewayMetrics().then(setGatewayMetrics).catch(() => { });
    return () => {
      tracker.invalidate();
    };
  }, []);

  // Load initial backend status and history
  useEffect(() => {
    return refreshDashboardData();
  }, [refreshDashboardData]);

  // Sync URL query params so browser refresh restores exact selected investigation & view
  useEffect(() => {
    if (typeof window === 'undefined' || !window.history?.replaceState) return;
    const params = new URLSearchParams(window.location.search);
    const activeId = currentReport?.id || streamState.activeInvestigationId;
    if (activeId) {
      params.set('investigation', activeId);
    }
    if (view && view !== 'office') {
      params.set('view', view);
    } else {
      params.delete('view');
    }
    const nextSearch = params.toString() ? `?${params.toString()}` : window.location.pathname;
    const nextUrl = params.toString() ? `${window.location.pathname}?${params.toString()}` : window.location.pathname;
    if (window.location.pathname + window.location.search !== nextUrl) {
      window.history.replaceState(null, '', nextSearch);
    }
  }, [view, currentReport?.id, streamState.activeInvestigationId]);

  const addLog = useCallback((text, color = '#232024') => {
    const stamp = new Date().toLocaleTimeString([], { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' });
    setLogs((prev) => [{ stamp, text, color }, ...prev.slice(0, 80)]);
  }, []);

  // Simulation Steps
  const beginMeetingAssembly = useCallback(() => {
    simRef.current.phase = 'CALL_MEETING';
    simRef.current.progress = 0;
    setPhase('CALL_MEETING');
    setProgress(0);
    setManager((prev) => ({ ...prev, flying: false }));
    setFile({ visible: true, pos: { x: 480, y: 282 } });
    setStageStatusLabel('Briefing — All 8 Agents Assembling');
    setAgents((prev) =>
      prev.map((a) => ({
        ...a,
        start: { ...a.pos },
        target: { ...a.circle },
        moving: true,
        working: false
      }))
    );
    setNarration(
      <>
        <strong>AMACTI Manager</strong> gathers all 8 specialist agents at the central desk for the project briefing. Handing off dossier to <strong>Domain Inspector (WS-1)</strong>.
      </>
    );
    addLog('AMACTI Manager assembled all 8 agents at central desk; project dossier received.', 'var(--teal)');
  }, [addLog]);

  const beginAgentWork = useCallback((idx) => {
    simRef.current.activeIdx = idx;
    simRef.current.phase = 'AGENT_WORK';
    simRef.current.progress = 0;
    setActiveIdx(idx);
    setPhase('AGENT_WORK');
    setProgress(0);
    const cur = agents[idx] || AGENT_DEFS[idx];
    setStageStatusLabel(`${cur.name} Analyzing`);
    setAgents((prev) =>
      prev.map((a, i) => ({
        ...a,
        start: { ...a.pos },
        target: { ...a.desk },
        moving: true,
        working: i === idx
      }))
    );
    if (idx === 0) {
      setNarration(
        <>
          <strong>Domain Inspector (RECON)</strong> takes the file, returns to Desk 01, sits down, and begins analyzing.
        </>
      );
    } else {
      setNarration(
        <>
          <strong>{cur.name}</strong> sits at their workstation, types, and performs <strong>{cur.role}</strong> with the dossier.
        </>
      );
    }
    addLog(`${cur.name} started: ${cur.role}…`, 'var(--teal)');
  }, [agents, addLog]);

  const finishAllAndOpenDashboard = useCallback(() => {
    animDoneRef.current = true;
    simRef.current.phase = 'DASHBOARD_READY';
    simRef.current.playing = false;
    simRef.current.progress = 1;
    setPhase('DASHBOARD_READY');
    setPlaying(false);
    setProgress(1);
    setFile((prev) => ({ ...prev, visible: false }));
    const rep = reportRef.current || currentReport;
    if (rep) {
      const effVerdict = normalizeReportVerdict(rep.overall_verdict);
      const effScore = typeof rep.risk_score === 'number' ? rep.risk_score : threatScore;
      setVerdict(effVerdict);
      setThreatScore(effScore);
      const repPresence = rep.evidence_quality?.site_presence || rep.decision_matrix?.site_presence || null;
      const isMissingDomain = repPresence === 'DOMAIN_NOT_PRESENT' || (effVerdict === 'insufficient_evidence' && rep.decision_matrix?.dns_resolvable === false);
      const isPlaceholder = repPresence === 'PLACEHOLDER_COMING_SOON';
      const vLabel =
        effVerdict === 'malicious'
          ? '⛔ MALICIOUS'
          : effVerdict === 'suspicious'
          ? '⚠️ SUSPICIOUS'
          : isMissingDomain
          ? '🚫 URL NOT PRESENT (NXDOMAIN)'
          : effVerdict === 'insufficient_evidence'
          ? '❓ INSUFFICIENT EVIDENCE'
          : isPlaceholder
          ? '🚧 COMING SOON / PLACEHOLDER'
          : '✅ CLEAN';
      setStageStatusLabel(`Live Analysis Complete — ${vLabel}`);
      setNarration(
        <>
          <strong>AMACTI Manager</strong> completed the simulated office relay and received live verdict: <strong>{vLabel}</strong> (Score: {effScore}/100).
        </>
      );
      addLog(`Live analysis verified! Verdict: ${vLabel} · Threat Score: ${effScore}/100 · IoCs: ${allIoCs.length}`, 'var(--brick)');
    } else if (backendStatus === 'pending') {
      setStageStatusLabel('Office Animation Complete · Waiting for Live Backend Result');
      setNarration(
        <>
          <strong>Simulated UI Relay</strong> finished its visual sequence. Still waiting on live backend investigation result for this URL.
        </>
      );
      addLog('Simulated UI office relay finished; live backend investigation still running…', 'var(--teal)');
    } else {
      setStageStatusLabel('Office Animation Complete · Live Result Unavailable');
    }
  }, [currentReport, backendStatus, threatScore, allIoCs.length, addLog]);

  const beginReturnToOwnDesk = useCallback((idx) => {
    simRef.current.phase = 'RETURN_TO_DESK';
    simRef.current.progress = 0;
    setPhase('RETURN_TO_DESK');
    setProgress(0);
    const cur = agents[idx];
    const next = agents[idx + 1];
    setAgents((prev) =>
      prev.map((a, i) => (i === idx ? { ...a, start: { ...a.pos }, target: { ...a.desk }, moving: true } : a))
    );
    setStageStatusLabel(`${next?.name} Working · ${cur.name} Returning`);
    setNarration(
      <>
        Findings dossier passed to <strong>{next?.name}</strong>! <strong>{cur.name}</strong> returns to their workstation.
      </>
    );
  }, [agents]);

  const beginPassToRight = useCallback((idx) => {
    const cur = agents[idx];
    setAgents((prev) =>
      prev.map((a, i) => (i === idx ? { ...a, working: false, done: true } : a))
    );
    setCompleted((prev) => new Set([...prev, cur.id]));
    setHandoffs((h) => h + 1);
    addLog(`${cur.name} complete — Score: ${cur.score}/100 · ${outputs[cur.id]}`, 'var(--green)');

    if (idx < 7) {
      const next = agents[idx + 1];
      simRef.current.phase = 'PASS_TO_RIGHT';
      simRef.current.progress = 0;
      setPhase('PASS_TO_RIGHT');
      setProgress(0);
      setAgents((prev) =>
        prev.map((a, i) => (i === idx ? { ...a, start: { ...a.pos }, target: { ...next.desk }, moving: true } : a))
      );
      setStageStatusLabel(`${cur.name} → ${next.name} File Handover`);
      setNarration(
        <>
          <strong>{cur.name}</strong> completed analysis (score: {cur.score}/100), leaves workstation, walks to <strong>{next.name}</strong>&apos;s desk, and hands over the file.
        </>
      );
    } else {
      simRef.current.phase = 'RETURN_TO_MANAGER';
      simRef.current.progress = 0;
      setPhase('RETURN_TO_MANAGER');
      setProgress(0);
      setAgents((prev) =>
        prev.map((a, i) => (i === 7 ? { ...a, start: { ...a.pos }, target: { x: MGR_DESK.x + 22, y: MGR_DESK.y + 18 }, moving: true } : a))
      );
      setStageStatusLabel('Report Compiler → AMACTI Manager Handover');
      setNarration(
        <>
          <strong>Report Compiler (SCRIBE)</strong> synthesized all findings into the final threat dossier, walks to the central desk, and hands it over to <strong>AMACTI Manager</strong>.
        </>
      );
      addLog('Report Compiler handed final dossier to AMACTI Manager — displaying hologram results.', 'var(--navy)');
    }
  }, [agents, outputs, addLog]);

  const transitionsRef = useRef({
    beginMeetingAssembly,
    beginAgentWork,
    beginPassToRight,
    beginReturnToOwnDesk,
    finishAllAndOpenDashboard,
  });

  useEffect(() => {
    transitionsRef.current = {
      beginMeetingAssembly,
      beginAgentWork,
      beginPassToRight,
      beginReturnToOwnDesk,
      finishAllAndOpenDashboard,
    };
  }, [beginMeetingAssembly, beginAgentWork, beginPassToRight, beginReturnToOwnDesk, finishAllAndOpenDashboard]);

  // Main Simulation Step per frame (runs in a single stable rAF loop; never tears down on state updates)
  useEffect(() => {
    let animId = null;
    let lastTime = performance.now();

    const frame = (now) => {
      const dt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
      lastTime = now;

      const s = simRef.current;
      const tr = transitionsRef.current;
      if (s.playing && s.phase !== 'IDLE' && s.phase !== 'DASHBOARD_READY') {
        const spd = s.speed;

        if (s.phase === 'FLY_TO_DESK') {
          const nextProg = Math.min(1, s.progress + dt * 0.95 * spd);
          s.progress = nextProg;
          const e = ease(nextProg);
          setManager((m) => ({
            ...m,
            pos: {
              x: lerp(m.start.x, m.target.x, e),
              y: lerp(m.start.y, m.target.y, e)
            }
          }));
          setProgress(nextProg);
          if (nextProg >= 1) tr.beginMeetingAssembly();
        } else if (s.phase === 'CALL_MEETING') {
          const nextProg = Math.min(1, s.progress + dt * 0.95 * spd);
          s.progress = nextProg;
          const e = ease(nextProg);
          setAgents((prev) =>
            prev.map((a) => ({
              ...a,
              pos: {
                x: lerp(a.start.x, a.target.x, e),
                y: lerp(a.start.y, a.target.y, e)
              }
            }))
          );
          setProgress(nextProg);
          if (nextProg >= 1) {
            setAgents((prev) => prev.map((a) => ({ ...a, moving: false })));
            tr.beginAgentWork(0);
          }
        } else if (s.phase === 'AGENT_WORK') {
          const nextProg = Math.min(1, s.progress + dt * 0.7 * spd);
          s.progress = nextProg;
          const mp = Math.min(1, nextProg / 0.35);
          const e = ease(mp);
          setAgents((prev) =>
            prev.map((a) => ({
              ...a,
              pos: {
                x: lerp(a.start.x, a.target.x, e),
                y: lerp(a.start.y, a.target.y, e)
              },
              moving: mp < 1
            }))
          );
          const cur = s.agents[s.activeIdx];
          if (cur) setFile({ visible: true, pos: { x: cur.pos.x + 12, y: cur.pos.y - 14 } });
          setProgress(nextProg);
          if (nextProg >= 1) tr.beginPassToRight(s.activeIdx);
        } else if (s.phase === 'PASS_TO_RIGHT') {
          const nextProg = Math.min(1, s.progress + dt * 1.2 * spd);
          s.progress = nextProg;
          const e = ease(nextProg);
          const cur = s.agents[s.activeIdx];
          if (cur) {
            setAgents((prev) =>
              prev.map((a, i) =>
                i === s.activeIdx
                  ? { ...a, pos: { x: lerp(a.start.x, a.target.x, e), y: lerp(a.start.y, a.target.y, e) } }
                  : a
              )
            );
            setFile({ visible: true, pos: { x: cur.pos.x + 10, y: cur.pos.y - 12 } });
          }
          setProgress(nextProg);
          if (nextProg >= 1) {
            setAgents((prev) =>
              prev.map((a, i) => (i === s.activeIdx ? { ...a, moving: false } : a))
            );
            tr.beginReturnToOwnDesk(s.activeIdx);
          }
        } else if (s.phase === 'RETURN_TO_DESK') {
          const nextProg = Math.min(1, s.progress + dt * 1.2 * spd);
          s.progress = nextProg;
          const e = ease(nextProg);
          const cur = s.agents[s.activeIdx];
          const next = s.agents[s.activeIdx + 1];
          if (cur) {
            setAgents((prev) =>
              prev.map((a, i) =>
                i === s.activeIdx
                  ? { ...a, pos: { x: lerp(a.start.x, a.target.x, e), y: lerp(a.start.y, a.target.y, e) } }
                  : a
              )
            );
            if (next) setFile({ visible: true, pos: { x: next.pos.x + 10, y: next.pos.y - 12 } });
          }
          setProgress(nextProg);
          if (nextProg >= 1) {
            setAgents((prev) =>
              prev.map((a, i) => (i === s.activeIdx ? { ...a, moving: false } : a))
            );
            tr.beginAgentWork(s.activeIdx + 1);
          }
        } else if (s.phase === 'RETURN_TO_MANAGER') {
          const nextProg = Math.min(1, s.progress + dt * 1.15 * spd);
          s.progress = nextProg;
          const e = ease(nextProg);
          const a8 = s.agents[7];
          if (a8) {
            setAgents((prev) =>
              prev.map((a, i) =>
                i === 7
                  ? { ...a, pos: { x: lerp(a.start.x, a.target.x, e), y: lerp(a.start.y, a.target.y, e) } }
                  : a
              )
            );
            setFile({ visible: true, pos: { x: a8.pos.x - 10, y: a8.pos.y - 14 } });
          }
          setProgress(nextProg);
          if (nextProg >= 1) tr.finishAllAndOpenDashboard();
        }
      }

      animId = requestAnimationFrame(frame);
    };

    animId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(animId);
  }, []);

  const applyCompletedReport = (rep, { persistenceFailed = false, persistenceError = null } = {}) => {
    backendDoneRef.current = true;
    reportRef.current = rep;
    setCurrentReport(rep);
    setBackendStatus('complete');
    const animStillRunning = Boolean(!animDoneRef.current && simRef.current?.playing && simRef.current?.phase !== 'IDLE' && simRef.current?.phase !== 'DASHBOARD_READY');
    if (!animStillRunning) {
      setPhase('DASHBOARD_READY');
      setPlaying(false);
      setFile((prev) => ({ ...prev, visible: false }));
      setManager((m) => ({ ...m, pos: { ...MGR_DESK }, flying: false }));
    }

    if (!rep) return;

    const cleanV = normalizeReportVerdict(rep.overall_verdict);
    const repPresence = rep.evidence_quality?.site_presence || rep.decision_matrix?.site_presence || null;
    const isMissingDomain = repPresence === 'DOMAIN_NOT_PRESENT' || (cleanV === 'insufficient_evidence' && rep.decision_matrix?.dns_resolvable === false);
    const isPlaceholder = repPresence === 'PLACEHOLDER_COMING_SOON';
    const vLabel =
      cleanV === 'malicious'
        ? '⛔ MALICIOUS'
        : cleanV === 'suspicious'
        ? '⚠️ SUSPICIOUS'
        : isMissingDomain
        ? '🚫 URL NOT PRESENT (NXDOMAIN)'
        : cleanV === 'insufficient_evidence'
        ? '❓ INSUFFICIENT EVIDENCE'
        : isPlaceholder
        ? '🚧 COMING SOON / PLACEHOLDER'
        : '✅ CLEAN';
    if (!animStillRunning) {
      setVerdict(cleanV);
      if (typeof rep.risk_score === 'number') {
        setThreatScore(rep.risk_score);
      }
      setStageStatusLabel(
        persistenceFailed
          ? `Analysis Complete (Save Failed) — ${vLabel}`
          : `Live Analysis Complete — ${vLabel}`
      );
      if (rep.decision_matrix?.arbiter_rationale) {
        setNarration(
          buildDecisionSynthesisNarration(vLabel, rep.risk_score, rep.decision_matrix.arbiter_rationale)
        );
      }
    }

    const breakdown = rep.decision_matrix?.weights_breakdown || [];
    const updatedOutputs = {};
    const doneIds = new Set();

    setAgents((prev) =>
      prev.map((a) => {
        const item = breakdown.find(
          (b) => b.agent_id === a.id || b.agent_name.toLowerCase().includes(a.shortLabel.toLowerCase())
        );
        const finding = rep.agent_findings?.[String(a.id)] || rep.agent_findings?.[a.name];
        const score = item ? item.raw_score : (finding?.score ?? a.score);
        const text = finding?.summary || item?.evidence_summary;
        if (text) {
          updatedOutputs[a.id] = text;
        }
        doneIds.add(a.id);
        return animStillRunning
          ? { ...a, score }
          : {
              ...a,
              pos: { ...a.desk },
              target: { ...a.desk },
              moving: false,
              working: false,
              done: true,
              score
            };
      })
    );
    if (!animStillRunning) {
      setCompleted(doneIds);
    }
    setOutputs(updatedOutputs);

    const newIoCs = [];
    if (rep.decision_matrix?.dns_resolvable === false || rep.dom_data?.error_code) {
      newIoCs.push('unresolvable-domain', 'nxdomain-ghost', 'unreachable-host');
    }
    if (rep.targeted_brand) {
      newIoCs.push('brand-spoof', 'cred-harvest');
    }
    setAllIoCs([...new Set(newIoCs)]);

    if (rep.decision_matrix?.arbiter_rationale) {
      addLog(`Decision Agent: ${rep.decision_matrix.arbiter_rationale}`, 'var(--navy)');
    }
    if (persistenceFailed && persistenceError) {
      addLog(`Report save failed (verdict computed cleanly): ${persistenceError}`, 'var(--red)');
    }
  };

  // Start URL Analysis driven by real WebSocket backend events
  const handleAnalyzeURL = (overrideUrl, analyzeOptions = {}) => {
    const target = (typeof overrideUrl === 'string' ? overrideUrl : urlInput).trim() || 'https://example.com';
    const replayCaseId = analyzeOptions?.replayCaseId || null;
    if (!getAuthToken()) {
      setAuthRequired(true);
      setAuthErrorMsg('Sign in with your Bearer token before analyzing URLs.');
      setPlaying(false);
      setPhase('IDLE');
      setBackendStatus('idle');
      setStageStatusLabel('Authentication Required — Sign In Above');
      return;
    }
    if (analyzeOptions?.openTraceTab) {
      setView('trace');
    }
    wsAbortRef.current?.();
    wsAbortRef.current = null;

    backendDoneRef.current = false;
    animDoneRef.current = false;
    setActiveUrl(target);
    setBackendStatus('pending');
    setVerdict('insufficient_evidence');
    reportRef.current = null;
    setCurrentReport(null);
    simRef.current.phase = 'FLY_TO_DESK';
    simRef.current.progress = 0;
    simRef.current.activeIdx = 0;
    simRef.current.playing = true;
    setPhase('FLY_TO_DESK');
    setProgress(0);
    setPlaying(true);
    setCompleted(new Set());
    setHandoffs(0);
    setActiveIdx(0);
    setManager({
      pos: { ...MGR_START },
      start: { ...MGR_START },
      target: { ...MGR_DESK },
      flying: true
    });
    setOutputs({});
    setAllIoCs([]);
    setThreatScore(0);
    setAgents(
      AGENT_DEFS.map((d) => ({
        ...d,
        pos: { ...d.desk },
        start: { ...d.desk },
        target: { ...d.desk },
        moving: false,
        working: false,
        done: false,
        score: 0
      }))
    );
    setFile({ visible: false, pos: { x: 480, y: 282 } });

    setStageStatusLabel('Live Investigation Connecting...');
    setNarration(buildTargetBriefingNarration(target));
    addLog(`Started live backend WebSocket investigation for: ${target}`, 'var(--navy)');

    const { id: reqId, signal } = requestTrackerRef.current.begin();
    const initStream = createInitialStreamState(reqId);
    streamStateRef.current = initStream;
    setStreamState(initStream);

    const runRestFallback = () => {
      postInvestigate(target, [], { signal, demoMode: replayCaseId ? false : demoMode, replayCaseId })
        .then((rep) => {
          if (!requestTrackerRef.current.isCurrent(reqId)) return;
          applyCompletedReport(rep);
          getGatewayMetrics().then(setGatewayMetrics).catch(() => { });
          getInvestigations(15).then((data) => setInvestigations(data || [])).catch(() => { });
        })
        .catch((err) => {
          if (err?.name === 'AbortError' || !requestTrackerRef.current.isCurrent(reqId)) return;
          if (err?.status === 401 || err?.status === 403) {
            setAuthRequired(true);
            setAuthErrorMsg(err.message);
          }
          setBackendStatus('failed');
          setVerdict('insufficient_evidence');
          setThreatScore(0);
          setPlaying(false);
          setPhase('IDLE');
          setStageStatusLabel(err?.status === 401 ? 'Authentication Required — Enter API Token Below' : 'Live Investigation Failed — Telemetry Unavailable');
          addLog(`Live backend investigation failed (${err.message}); verdict unavailable.`, 'var(--brick)');
        });
    };

    const abortWs = streamInvestigate(target, {
      demoMode: replayCaseId ? false : demoMode,
      replayCaseId,
      signal,
      timeoutMs: 60000,
      onEvent: (msg) => {
        if (!requestTrackerRef.current.isCurrent(reqId) || streamStateRef.current.cancelled) return;
        const nextStream = applyStreamEvent(streamStateRef.current, msg, { currentRunSeq: reqId });
        if (nextStream === streamStateRef.current) return;
        streamStateRef.current = nextStream;
        setStreamState(nextStream);

        const evt = msg?.event || msg?.data || msg;
        if (msg?.type === 'COMPLETE' && msg.report) {
          wsAbortRef.current = null;
          applyCompletedReport(msg.report, {
            persistenceFailed: Boolean(msg.persistence_failed),
            persistenceError: msg.persistence_error || nextStream.persistenceError,
          });
          getGatewayMetrics().then(setGatewayMetrics).catch(() => { });
          getInvestigations(15).then((data) => setInvestigations(data || [])).catch(() => { });
          return;
        }

        if (msg?.type === 'ERROR') {
          wsAbortRef.current = null;
          setBackendStatus('failed');
          setPlaying(false);
          setStageStatusLabel('Live Investigation Error');
          addLog(msg.error || 'Investigation failed over WebSocket.', 'var(--red)');
          return;
        }

        if (evt?.event_type === 'persistence_failed') {
          addLog(`[seq #${evt.seq}] Report persistence failed: ${nextStream.persistenceError}`, 'var(--red)');
          return;
        }

        if (evt?.seq && evt?.message) {
          const logColor =
            evt.event_type === 'tool_failed'
              ? 'var(--brick)'
              : evt.event_type === 'score_updated' || evt.event_type === 'report_completed'
              ? 'var(--navy)'
              : 'var(--teal)';
          addLog(`[seq #${evt.seq}] ${evt.message}`, logColor);
        }

        if (evt?.event_type === 'investigation_started') {
          setStageStatusLabel('Backend Orchestrator Started — Running Sensors');
        } else if (evt?.event_type === 'agent_started' || evt?.event_type === 'tool_started') {
          setStageStatusLabel(`${evt.agent_name || evt.agent_id || 'Agents'} Active`);
        }

        if (evt?.event_type === 'score_updated') {
          if (nextStream.isProvisionalScore) {
            setStageStatusLabel('Agents & Office Relay In Progress…');
          }
        }

        // Synchronize live scores & outputs from stream state without interrupting 3D character movement
        const nextOutputs = {};
        setAgents((prev) =>
          prev.map((a) => {
            const wsMeta = nextStream.workstationScores[a.id];
            const activeAgentGroup = Object.values(nextStream.agentGroups).find((g) => g.workstationIds.includes(a.id));
            if (activeAgentGroup?.evidence?.summary) {
              nextOutputs[a.id] = activeAgentGroup.evidence.summary;
            }
            return {
              ...a,
              score: typeof wsMeta?.score === 'number' ? wsMeta.score : a.score,
            };
          })
        );
        if (Object.keys(nextOutputs).length > 0) {
          setOutputs((prev) => ({ ...prev, ...nextOutputs }));
        }
      },
      onDisconnect: (reason) => {
        wsAbortRef.current = null;
        if (!requestTrackerRef.current.isCurrent(reqId) || streamStateRef.current.cancelled) return;
        const next = markStreamDisconnected(streamStateRef.current, reason);
        streamStateRef.current = next;
        setStreamState(next);
        setBackendStatus('failed');
        setPlaying(false);
        setStageStatusLabel('Stream Disconnected Before Completion');
        addLog(reason, 'var(--brick)');
      },
      onTimeout: (reason) => {
        wsAbortRef.current = null;
        if (!requestTrackerRef.current.isCurrent(reqId) || streamStateRef.current.cancelled) return;
        const next = markStreamTimedOut(streamStateRef.current, reason);
        streamStateRef.current = next;
        setStreamState(next);
        setBackendStatus('failed');
        setPlaying(false);
        setStageStatusLabel('Live Investigation Timed Out');
        addLog(reason, 'var(--red)');
      },
      onError: () => {
        wsAbortRef.current = null;
        if (!requestTrackerRef.current.isCurrent(reqId) || streamStateRef.current.cancelled) return;
        if (streamStateRef.current.lastSeq === 0) {
          addLog('WebSocket unavailable before start — falling back to REST /api/investigate.', 'var(--muted)');
          runRestFallback();
        } else {
          const next = markStreamDisconnected(streamStateRef.current, 'WebSocket connection dropped mid-investigation.');
          streamStateRef.current = next;
          setStreamState(next);
          setBackendStatus('failed');
          setPlaying(false);
        }
      },
    });

    if (abortWs) {
      wsAbortRef.current = abortWs;
    } else {
      runRestFallback();
    }
  };

  const handleCancelInvestigation = () => {
    requestTrackerRef.current.invalidate();
    wsAbortRef.current?.();
    wsAbortRef.current = null;
    const cancelled = cancelStreamState(streamStateRef.current);
    streamStateRef.current = cancelled;
    setStreamState(cancelled);
    setBackendStatus('cancelled');
    setPlaying(false);
    setPhase('IDLE');
    setAgents((prev) => prev.map((a) => ({ ...a, moving: false, working: false })));
    setStageStatusLabel('Cancelled by Analyst');
    addLog('Active investigation cancelled; stream halted without overwriting UI.', 'var(--brick)');
  };

  const handleReset = () => {
    requestTrackerRef.current.invalidate();
    wsAbortRef.current?.();
    wsAbortRef.current = null;
    const freshStream = createInitialStreamState(0);
    streamStateRef.current = freshStream;
    setStreamState(freshStream);
    reportRef.current = null;
    setCurrentReport(null);
    setBackendStatus('idle');
    setVerdict('safe');
    setPhase('IDLE');
    setActiveIdx(0);
    setProgress(0);
    setPlaying(false);
    setCompleted(new Set());
    setHandoffs(0);
    setOutputs({});
    setAllIoCs([]);
    setThreatScore(0);
    setActiveUrl('');
    setManager({ pos: { ...MGR_START }, start: { ...MGR_START }, target: { ...MGR_DESK }, flying: false });
    setAgents(
      AGENT_DEFS.map((d) => ({
        ...d,
        pos: { ...d.desk },
        start: { ...d.desk },
        target: { ...d.desk },
        moving: false,
        working: false,
        done: false,
        score: 0
      }))
    );
    setFile({ visible: false, pos: { x: 480, y: 282 } });
    setStageStatusLabel('Awaiting URL');
    setLogs([]);
    setNarration(IDLE_NARRATION);
  };

  const handleStepNext = () => {
    setPlaying(false);
    if (phase === 'IDLE') {
      handleAnalyzeURL(urlInput);
    } else if (phase === 'FLY_TO_DESK') {
      setManager((m) => ({ ...m, pos: { ...MGR_DESK } }));
      beginMeetingAssembly();
    } else if (phase === 'CALL_MEETING') {
      setAgents((prev) => prev.map((a) => ({ ...a, pos: { ...a.circle } })));
      beginAgentWork(0);
    } else if (phase === 'AGENT_WORK') {
      setAgents((prev) => prev.map((a) => ({ ...a, pos: { ...a.desk } })));
      beginPassToRight(activeIdx);
    } else if (phase === 'PASS_TO_RIGHT') {
      if (activeIdx < 7) {
        setAgents((prev) =>
          prev.map((a, i) => (i === activeIdx ? { ...a, pos: { ...prev[activeIdx + 1].desk } } : a))
        );
        beginReturnToOwnDesk(activeIdx);
      } else {
        setAgents((prev) =>
          prev.map((a, i) => (i === 7 ? { ...a, pos: { x: MGR_DESK.x + 22, y: MGR_DESK.y + 18 } } : a))
        );
        finishAllAndOpenDashboard();
      }
    } else if (phase === 'RETURN_TO_DESK') {
      setAgents((prev) =>
        prev.map((a, i) => (i === activeIdx ? { ...a, pos: { ...a.desk } } : a))
      );
      beginAgentWork(activeIdx + 1);
    } else if (phase === 'RETURN_TO_MANAGER') {
      finishAllAndOpenDashboard();
    }
  };

  const sampleURLs = [
    { label: 'PayPal Phish', url: 'https://secure-login.update-paypal.com/verify' },
    { label: 'Amazon Scam', url: 'https://claim-amazon-voucher.tk/win' },
    { label: 'Admin Shell', url: 'http://192.168.1.105/shell.php?cmd=whoami' },
    { label: 'Google Docs', url: 'https://docs.google.com/document/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms/edit' }
  ];

  return (
    <div className="app-shell pb-12">
      {/* Top Cohesive Cream Neo-Brutalist Header */}
      <header className="solid-header sticky top-0 z-40 text-ink">
        {/* Row 1: Brand (Left) & Solid Tactile Nav Tabs (Right) */}
        <div className="container-max py-2.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b-2 border-ink/20">
          {/* Brand */}
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[var(--teal)] text-[var(--cream-light)] flex items-center justify-center font-black text-lg border-2 border-ink shadow-[2px_2px_0_var(--ink)] shrink-0">
              A
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-black text-xl tracking-tight text-ink">AMACTI</span>
                <span className="text-[10px] font-black px-2.5 py-0.5 rounded-full bg-[var(--teal)]/15 text-[var(--teal-dark)] border border-[var(--teal)] flex items-center gap-1 shadow-[1px_1px_0_var(--ink)]">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 animate-pulse" />
                  SYSTEM ONLINE
                </span>
              </div>
              <span className="text-xs font-semibold text-[var(--muted)] hidden sm:inline">
                URL Threat Intelligence & Autonomous 3D Multi-Agent Relay
              </span>
            </div>
          </div>

          {/* Navigation Tabs on their own clean line with Solid Tactile styling */}
          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              type="button"
              onClick={() => setView('office')}
              className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 ${view === 'office'
                ? 'tactile-pill-active'
                : 'tactile-pill'
                }`}
            >
              🏢 3D Office Room
            </button>
            <button
              type="button"
              onClick={() => setView('report')}
              className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 ${view === 'report'
                ? 'tactile-pill-active'
                : 'tactile-pill'
                }`}
            >
              📊 Threat Report
              <span className="px-1.5 py-0.5 rounded-full bg-[var(--teal)] text-[var(--cream-light)] text-[10px] font-black border border-ink ml-1">
                {completed.size}/8
              </span>
            </button>
            <button
              type="button"
              onClick={() => setView('trace')}
              className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 ${view === 'trace'
                ? 'tactile-pill-active'
                : 'tactile-pill'
                }`}
              title="Observable Investigation Trace Waterfall, Guardrails, Handoffs & Replay Compare"
            >
              🔎 Investigation Trace
            </button>
            <button
              type="button"
              onClick={() => setView('debate')}
              className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 ${view === 'debate'
                ? 'tactile-pill-active'
                : 'tactile-pill'
                }`}
              title="Adversarial Debate View (Simulated Template / Optional LLM)"
            >
              ⚖️ Security Debate Court
            </button>
            <button
              type="button"
              onClick={() => setView('memory')}
              className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 ${view === 'memory'
                ? 'tactile-pill-active'
                : 'tactile-pill'
                }`}
              title="Episodic Threat Graph View (Neo4j Inactive Unless Configured)"
            >
              🧠 Episodic Memory
            </button>
            <button
              type="button"
              onClick={() => setView('visual')}
              className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 ${view === 'visual'
                ? 'tactile-pill-active'
                : 'tactile-pill'
                }`}
              title="Visual Capture & DOM Evidence Inspector"
            >
              👁️ Visual Webpage
            </button>
            <button
              type="button"
              onClick={() => setView('gateway')}
              className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 ${view === 'gateway'
                ? 'tactile-pill-active'
                : 'tactile-pill'
                }`}
              title="Model Gateway & Synthetic Regression Panel (Optional Enrichment)"
            >
              ⚡ Model Gateway
              <span className="w-2 h-2 rounded-full bg-emerald-600 animate-pulse ml-0.5" />
            </button>
            <button
              type="button"
              onClick={() => setIsHistoryOpen(true)}
              className="px-3 py-1.5 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 tactile-pill"
              title="Open Past Investigations History"
            >
              📁 History
              {investigations.length > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-[var(--teal)] text-[var(--cream-light)] text-[10px] font-black border border-ink ml-1">
                  {investigations.length}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Row 2: Dedicated Prominent Large URL Input Bar (Solid Tactile) */}
        <div className="container-max py-3 space-y-2">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleAnalyzeURL(urlInput);
            }}
            className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full"
          >
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleFileUpload}
              accept=".txt,.csv,.json,.log"
              className="hidden"
            />

            {/* Big, Wide, Easy-to-Type URL Input */}
            <div className="relative flex-1 min-w-0">
              <input
                type="text"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder="Enter or paste suspicious URL to investigate (e.g. https://secure-login.update-paypal.com/verify)..."
                className="tactile-url-input w-full h-[52px] py-3 px-5 text-sm sm:text-base font-mono font-bold rounded-xl focus:outline-none transition-all"
              />
              {urlInput && (
                <button
                  type="button"
                  onClick={() => setUrlInput('')}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full bg-black/10 text-ink hover:bg-black/20 flex items-center justify-center text-xs font-black transition-all"
                  title="Clear input"
                >
                  ✕
                </button>
              )}
            </div>

            {/* Action Buttons Aligned Cleanly — Large, Prominent & High-Contrast */}
            <div className="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="hero-action-btn h-[52px] px-5 bg-[var(--cream-dark)] hover:bg-[#DDD2B8] text-ink text-sm sm:text-base font-black flex items-center gap-2"
                title="Upload target URL from file, CSV, or text list"
              >
                <span className="text-base sm:text-lg">📁</span>
                <span>Upload File</span>
              </button>

              <button
                type="submit"
                className="hero-action-btn h-[52px] px-7 sm:px-8 bg-[var(--teal)] hover:bg-[var(--teal-dark)] text-[var(--cream-light)] text-sm sm:text-base font-black flex items-center gap-2.5 tracking-wide shadow-[3.5px_3.5px_0_var(--ink)]"
              >
                <span className="text-base sm:text-lg">🔍</span>
                <span>Analyze URL</span>
              </button>

              <button
                type="button"
                onClick={handleReset}
                className="hero-action-btn h-[52px] px-5 bg-[var(--cream-dark)] hover:bg-[#DDD2B8] text-ink text-sm sm:text-base font-black flex items-center gap-2"
                title="Reset current analysis"
              >
                <span className="text-base sm:text-lg">↺</span>
                <span>Reset</span>
              </button>

              {backendStatus === 'pending' && (
                <button
                  type="button"
                  onClick={handleCancelInvestigation}
                  className="hero-action-btn h-[52px] px-5 bg-[var(--red)] hover:opacity-90 text-white text-sm sm:text-base font-black flex items-center gap-2"
                  title="Cancel active investigation"
                >
                  <span>✕ Cancel</span>
                </button>
              )}
            </div>
          </form>

          {/* Quick Samples Row Aligned Cleanly Under Input */}
          <div className="flex items-center justify-between gap-2 flex-wrap text-xs pt-0.5">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-black text-[11px] text-[var(--muted)] uppercase tracking-wider">
                Synthetic Demo Examples:
              </span>
              {sampleURLs.map((s, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => {
                    setUrlInput(s.url);
                    handleAnalyzeURL(s.url);
                  }}
                  className="text-xs font-extrabold px-3 py-1 rounded-full bg-[var(--cream-dark)] hover:bg-[#DDD2B8] text-ink border border-ink/40 transition-all shadow-[1px_1px_0_var(--ink)] active:translate-x-0.5 active:translate-y-0.5"
                >
                  {s.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setDemoMode((m) => !m)}
              className={`text-[11px] font-black px-3 py-1 rounded-full border border-ink transition-all shadow-[1px_1px_0_var(--ink)] ${
                demoMode ? 'bg-[var(--amber)] text-ink' : 'bg-[var(--cream-light)] text-[var(--muted)]'
              }`}
              title="Toggle synthetic simulated fallback data for demos vs evidence-only live reports"
            >
              {demoMode ? 'Demo Mode: ON (Simulated)' : 'Demo Mode: OFF (Live Evidence)'}
            </button>
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="container-max pt-4 space-y-4 flex-1">
        {authRequired && (
          <div className="panel-card p-3.5 border-2 border-[var(--red)] bg-[#FFF8E6] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs text-ink">
              <strong className="uppercase text-[var(--red)] mr-1.5">
                Authentication Required:
              </strong>
              <span>
                {authErrorMsg || 'Paste your session Bearer token on the right and click Sign In to run URL investigations and Model Gateway controls.'}
              </span>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const cleaned = tokenInput.trim();
                setAuthToken(cleaned);
                setTokenInput('');
                if (cleaned) {
                  setAuthRequired(false);
                  setAuthErrorMsg('');
                  refreshDashboardData();
                }
              }}
              className="flex items-center gap-2 shrink-0"
            >
              <input
                type="password"
                value={tokenInput}
                onChange={(e) => setTokenInput(e.target.value)}
                placeholder="Paste AMACTI_ADMIN_TOKEN or API token..."
                className="w-64 px-3 py-1.5 bg-[var(--cream-light)] text-ink font-mono text-xs rounded-lg border-2 border-ink focus:outline-none"
              />
              <button type="submit" className="btn btn-primary text-xs py-1.5 px-3">
                Sign In
              </button>
            </form>
          </div>
        )}

        {/* Controls Bar */}
        <div className="panel-card p-3 flex flex-wrap items-center justify-between gap-3">
          {/* Left: Playback & Speed */}
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => {
                if (phase === 'IDLE') handleAnalyzeURL(urlInput);
                else setPlaying((p) => !p);
              }}
              className="btn btn-primary"
            >
              {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{playing ? 'Pause' : 'Play'}</span>
            </button>

            <button
              type="button"
              onClick={handleStepNext}
              className="btn btn-tab-inactive"
              title="Step to Next Simulation Stage"
            >
              <SkipForward className="w-3.5 h-3.5" />
              <span>Step</span>
            </button>

            <button
              type="button"
              onClick={() => handleAnalyzeURL(activeUrl || urlInput)}
              className="btn btn-tab-inactive"
              title="Replay Current Analysis"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Replay</span>
            </button>

            <div className="speed-group ml-1">
              {[1, 2, 3].map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setSpeed(s)}
                  className={`speed-btn ${speed === s ? 'active' : ''}`}
                >
                  {s}x
                </button>
              ))}
            </div>
          </div>

          {/* Right: Status Pills */}
          <div className="flex items-center gap-2 flex-wrap">
            <div className="status-pill">
              <span className="text-[var(--muted)] font-black">Stage:</span>
              <span style={{ color: '#232024' }} className="font-black text-ink">{stageStatusLabel}</span>
            </div>

            <div className="status-pill">
              <span className="text-[var(--muted)] font-black">Relay:</span>
              <span className="font-black text-[var(--teal)]">{completed.size} / 8</span>
            </div>

            <button
              type="button"
              onClick={() => setView('gateway')}
              className="btn btn-tab-inactive text-xs py-1 px-3 flex items-center gap-1.5 font-black border-2 border-ink shadow-[1px_1px_0_var(--ink)]"
              title="Click to inspect Model Gateway routing & evaluations"
            >
              <Cpu className="w-3.5 h-3.5 text-[var(--brick)]" />
              <span>Gateway: {(gatewayMetrics?.mode || gatewayMetrics?.current_mode || 'auto').toUpperCase()}</span>
            </button>
          </div>
        </div>

        {/* 8 Specialist Agents Strip */}
        <div className="panel-card p-3">
          <div className="text-[11px] font-black uppercase tracking-wider text-[var(--muted)] mb-2">
            8 Specialist Cyber Threat Intelligence Agents
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
            {agents.map((a, i) => {
              const isWorking = a.working || (phase === 'AGENT_WORK' && activeIdx === i);
              const isDone = completed.has(a.id);
              const isNext = phase === 'PASS_TO_RIGHT' && activeIdx === i - 1;

              let cardBg = 'var(--cream-light)';
              let borderCol = 'var(--ink)';
              let stateText = 'Waiting';
              let stateColor = 'var(--muted)';

              if (isWorking) {
                cardBg = 'var(--cream-dark)';
                borderCol = 'var(--teal)';
                stateText = 'Analyzing...';
                stateColor = 'var(--teal)';
              } else if (isDone) {
                cardBg = 'var(--cream-light)';
                borderCol = 'var(--green)';
                stateText = `Done (${a.score}/100)`;
                stateColor = 'var(--green)';
              } else if (isNext) {
                stateText = '→ Next in Relay';
                stateColor = 'var(--amber)';
              }

              return (
                <div
                  key={a.id}
                  style={{
                    backgroundColor: cardBg,
                    borderColor: borderCol,
                    borderWidth: '2px',
                    borderRadius: '10px',
                    boxShadow: '1px 1px 0 var(--ink)',
                    padding: '8px 10px',
                    position: 'relative'
                  }}
                  className="transition"
                >
                  <div className="flex items-center justify-between">
                    <span
                      style={{
                        width: '18px',
                        height: '18px',
                        borderRadius: '4px',
                        backgroundColor: a.hair,
                        color: 'var(--cream)',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: '10px',
                        fontWeight: 900
                      }}
                    >
                      {a.badge}
                    </span>
                    <span className="text-[10px] font-black text-[var(--muted)]">WS-{a.id}</span>
                  </div>

                  <div className="font-black text-xs text-ink mt-1">{a.name}</div>
                  <div className="text-[10px] font-bold text-[var(--muted)] truncate">{a.role}</div>

                  <div className="text-[10px] font-extrabold mt-1.5" style={{ color: stateColor }}>
                    {stateText}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Dynamic View Sections (Animated with Motion for React) */}
        <AnimatePresence mode="wait">
          {view === 'office' && (
            <motion.div
              key="office"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              transition={{ duration: 0.2 }}
              className="flex flex-col gap-4"
            >
              {/* Full-width 3D Canvas Office Room */}
              <IsometricOfficeCanvas
                url={activeUrl || urlInput}
                phase={phase}
                progress={progress}
                speed={speed}
                activeIdx={activeIdx}
                agents={agents}
                currentReport={currentReport}
                onOpenReport={() => setView('report')}
                completedCount={completed.size}
                threatScore={threatScore}
                verdict={verdict}
              />

              {/* Bottom 2-Col Strip: Current Action Narration & Event Feed */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                <div
                  className="lg:col-span-6 kpi-card flex flex-col justify-between transition-all"
                  style={{
                    borderLeft: `6px solid ${
                      verdict === 'malicious' ? 'var(--red)' : verdict === 'suspicious' ? 'var(--amber)' : 'var(--green)'
                    }`
                  }}
                >
                  {/* Top Bar: Simulated Animation Status vs Live Investigation Status */}
                  <div className="flex items-center justify-between pb-2 border-b border-ink/15 mb-2.5 flex-wrap gap-1.5">
                    <span className="text-[10px] font-black uppercase tracking-wider text-[var(--muted)] flex items-center gap-1.5">
                      <Activity className="w-3.5 h-3.5 text-[var(--teal)]" />
                      SIMULATED UI VS. LIVE STATUS
                    </span>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[9px] font-black px-2 py-0.5 rounded-full bg-[var(--cream-dark)] border border-ink text-ink font-mono">
                        SIM ANIMATION: {phase === 'IDLE' ? 'STANDBY' : phase === 'DASHBOARD_READY' ? 'DONE' : `${completed.size}/8`}
                      </span>
                      <span
                        className={`text-[9px] font-black px-2 py-0.5 rounded-full border border-ink font-mono ${
                          backendStatus === 'complete'
                            ? 'bg-[var(--teal)] text-[var(--cream)]'
                            : backendStatus === 'pending'
                            ? 'bg-[var(--amber)] text-ink animate-pulse'
                            : backendStatus === 'failed'
                            ? 'bg-[var(--red)] text-white'
                            : 'bg-[var(--cream)] text-[var(--muted)]'
                        }`}
                      >
                        LIVE API: {backendStatus.toUpperCase()}
                      </span>
                    </div>
                  </div>

                  {/* BIG PROMINENT VERDICT CALLOUT */}
                  {(() => {
                    const isAnimatingOffice = playing && phase !== 'IDLE' && phase !== 'DASHBOARD_READY';
                    const isWaitingOrAnimating = backendStatus === 'pending' || isAnimatingOffice;
                    const isIdleClean = backendStatus === 'idle' && !currentReport && !isAnimatingOffice;
                    return (
                  <div
                    className={`p-3 sm:p-3.5 rounded-xl border-2 border-ink shadow-[3px_3px_0_var(--ink)] mb-3 flex items-center justify-between gap-3 ${
                      isWaitingOrAnimating
                        ? 'bg-[#EEF5FA]'
                        : isIdleClean
                        ? 'bg-[#F0EFEA]'
                        : verdict === 'malicious'
                        ? 'bg-[#FFEBE8]'
                        : verdict === 'suspicious'
                        ? 'bg-[#FFF8E6]'
                        : verdict === 'insufficient_evidence' || backendStatus === 'failed'
                        ? 'bg-[#F0EFEA]'
                        : 'bg-[#EBF7F5]'
                    }`}
                  >
                    {/* Left: Verdict Badge & Target Info */}
                    <div className="flex flex-col gap-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className={`px-3 py-1.5 rounded-lg text-xs sm:text-sm font-black border-2 border-ink shadow-[2px_2px_0_var(--ink)] uppercase tracking-wide flex items-center gap-1.5 ${
                            isWaitingOrAnimating
                              ? 'bg-[var(--navy)] text-white'
                              : isIdleClean
                              ? 'bg-[var(--muted)] text-white'
                              : verdict === 'malicious'
                              ? 'bg-[var(--red)] text-white animate-pulse'
                              : verdict === 'suspicious'
                              ? 'bg-[var(--amber)] text-ink'
                              : verdict === 'insufficient_evidence' || backendStatus === 'failed'
                              ? 'bg-[var(--muted)] text-white'
                              : 'bg-[var(--green)] text-white'
                          }`}
                        >
                          {isWaitingOrAnimating ? (
                            <>
                              <span className="text-sm">⏳</span>
                              <span>INVESTIGATION &amp; RELAY RUNNING</span>
                            </>
                          ) : isIdleClean ? (
                            <>
                              <span className="text-sm">⏸️</span>
                              <span>READY TO ANALYZE</span>
                            </>
                          ) : verdict === 'malicious' ? (
                            <>
                              <span className="text-sm">⛔</span>
                              <span>SUSPECT: MALICIOUS</span>
                            </>
                          ) : verdict === 'suspicious' ? (
                            <>
                              <span className="text-sm">⚠️</span>
                              <span>SUSPECT: SUSPICIOUS</span>
                            </>
                          ) : verdict === 'insufficient_evidence' || backendStatus === 'failed' ? (
                            (currentReport?.evidence_quality?.site_presence === 'DOMAIN_NOT_PRESENT' ||
                              currentReport?.decision_matrix?.site_presence === 'DOMAIN_NOT_PRESENT' ||
                              currentReport?.decision_matrix?.dns_resolvable === false) ? (
                              <>
                                <span className="text-sm">🚫</span>
                                <span>URL / DOMAIN NOT PRESENT</span>
                              </>
                            ) : (
                              <>
                                <span className="text-sm">❓</span>
                                <span>INSUFFICIENT EVIDENCE</span>
                              </>
                            )
                          ) : (currentReport?.evidence_quality?.site_presence === 'PLACEHOLDER_COMING_SOON' ||
                            currentReport?.decision_matrix?.site_presence === 'PLACEHOLDER_COMING_SOON') ? (
                            <>
                              <span className="text-sm">🚧</span>
                              <span>COMING SOON / PLACEHOLDER (NOT LIVE)</span>
                            </>
                          ) : (
                            <>
                              <span className="text-sm">✅</span>
                              <span>NOT SUSPECT: CLEAN</span>
                            </>
                          )}
                        </span>

                        <span className="text-[10px] sm:text-[11px] font-extrabold text-ink uppercase tracking-tight px-2 py-0.5 rounded bg-[var(--cream)] border border-ink/30">
                          {isWaitingOrAnimating
                            ? 'Final Verdict After Animation'
                            : isIdleClean
                            ? 'Submit a URL Above'
                            : verdict === 'malicious'
                            ? 'High Threat Footprint'
                            : verdict === 'suspicious'
                            ? 'Elevated Risk Factors'
                            : verdict === 'insufficient_evidence' || backendStatus === 'failed'
                            ? ((currentReport?.evidence_quality?.site_presence === 'DOMAIN_NOT_PRESENT' ||
                                currentReport?.decision_matrix?.site_presence === 'DOMAIN_NOT_PRESENT' ||
                                currentReport?.decision_matrix?.dns_resolvable === false)
                                ? 'No DNS Record — Domain Does Not Exist'
                                : 'Required Signals Missing')
                            : (currentReport?.evidence_quality?.site_presence === 'PLACEHOLDER_COMING_SOON' ||
                                currentReport?.decision_matrix?.site_presence === 'PLACEHOLDER_COMING_SOON')
                            ? 'Under Construction / No Live Site'
                            : 'Verified Legitimate'}
                        </span>
                      </div>

                      <div className="text-[11px] font-mono text-[var(--muted)] truncate mt-0.5">
                        Target: <strong className="text-ink">{activeUrl || urlInput || 'https://secure-login.update-paypal.com/verify'}</strong>
                      </div>
                    </div>

                    {/* Right: Score Callout */}
                    <div className="flex flex-col items-end shrink-0 pl-3 sm:pl-4 border-l-2 border-ink/20">
                      <span className="text-[9px] font-black uppercase tracking-wider text-[var(--muted)]">
                        {isWaitingOrAnimating ? 'Pending' : isIdleClean ? 'Score' : 'Final Score'}
                      </span>
                      <div className="flex items-baseline gap-1">
                        <span
                          className={`text-3xl sm:text-4xl font-black tracking-tight ${
                            isWaitingOrAnimating || isIdleClean || backendStatus === 'failed'
                              ? 'text-[var(--muted)]'
                              : threatScore >= 70
                              ? 'text-[var(--red)]'
                              : threatScore >= 40
                              ? 'text-[var(--brick)]'
                              : 'text-[var(--green)]'
                          }`}
                        >
                          {isWaitingOrAnimating || isIdleClean || backendStatus === 'failed' ? '—' : threatScore}
                        </span>
                        <span className="text-xs font-black text-[var(--muted)]">/100</span>
                      </div>
                    </div>
                  </div>
                    );
                  })()}

                  {/* Narration Explanation Text */}
                  <div className="bg-[var(--cream)] p-2.5 rounded-lg border border-ink/20">
                    <p
                      style={{ color: '#232024' }}
                      className="m-0 text-xs sm:text-sm font-bold leading-relaxed text-ink"
                    >
                      {narration}
                    </p>
                  </div>
                </div>

                <div className="lg:col-span-6 panel-card p-3 flex flex-col max-h-[220px]">
                  <div className="flex items-center justify-between pb-2 border-b-2 border-ink/20 mb-2">
                    <span style={{ color: '#232024' }} className="font-black text-xs uppercase tracking-wider text-ink">
                      Analysis Event Log
                    </span>
                    <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-[var(--cream-dark)] border border-ink text-ink">
                      {logs.length} events
                    </span>
                  </div>

                  <div className="flex-1 overflow-y-auto space-y-1 pr-1 font-mono text-[11px]">
                    {logs.length === 0 ? (
                      <div style={{ color: '#5A5248' }} className="italic text-xs py-4 text-center font-bold">
                        No activity recorded yet. Click Analyze URL to begin.
                      </div>
                    ) : (
                      logs.map((l, idx) => (
                        <div key={idx} className="log-entry">
                          <span style={{ color: '#5A5248' }} className="text-[10px] font-black flex-shrink-0">
                            {l.stamp}
                          </span>
                          <span style={{ color: l.color }} className="font-bold leading-tight">
                            {l.text}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>

              {/* Real-time Backend Execution Stream (Grouped by Agent + Provisional/Final Score + Persistence Error) */}
              <LiveStreamPanel streamState={streamState} />
            </motion.div>
          )}

          {view === 'report' && (
            <motion.div
              key="report"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              transition={{ duration: 0.2 }}
            >
              <ThreatReportView
                url={activeUrl || urlInput}
                threatScore={threatScore}
                verdict={verdict}
                completedCount={completed.size}
                totalAgents={8}
                iocs={allIoCs}
                hologramStatus={phase === 'DASHBOARD_READY' ? 'Projecting Alert' : phase === 'IDLE' ? 'Standby' : 'Analyzing'}
                agents={agents}
                outputs={outputs}
                summaryText={
                  phase === 'DASHBOARD_READY' || completed.size >= 8
                    ? `AMACTI Autonomous Agent Relay concluded investigation of ${activeUrl || urlInput}. Threat Score is ${threatScore}/100 with ${allIoCs.length} active Indicators of Compromise flagged across ${completed.size} specialist agents. Forensic recommendation: ${threatScore >= 70
                      ? 'Immediate border gateway quarantine and incident response dispatch.'
                      : threatScore >= 40
                        ? 'Elevated monitoring and endpoint credential challenge.'
                        : 'Nominal baseline verified; low threat footprint.'
                    }`
                    : 'Analysis pending or in progress — run full relay to see synthesized executive summary.'
                }
                onReturnToOffice={() => setView('office')}
                onAnalyzeNew={() => {
                  setView('office');
                  handleReset();
                }}
                onExportStix={() => setIsStixModalOpen(true)}
                investigationData={currentReport}
                demoMode={Boolean(currentReport?.demo_mode || demoMode)}
                backendStatus={backendStatus}
                persistenceError={streamState.persistenceError}
              />
            </motion.div>
          )}

          {view === 'trace' && (
            <motion.div
              key="trace"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              transition={{ duration: 0.2 }}
            >
              <InvestigationTraceView
                investigationId={currentReport?.id || streamState.activeInvestigationId}
                currentReport={currentReport}
                streamState={streamState}
                isRunning={backendStatus === 'pending'}
                onRunReplayCase={(caseId, caseUrl) => {
                  if (caseUrl) setUrlInput(caseUrl);
                  handleAnalyzeURL(caseUrl || urlInput, { replayCaseId: caseId, openTraceTab: true });
                }}
                onSelectHistoricalInvestigation={async (id) => {
                  const { id: reqId, signal } = requestTrackerRef.current.begin();
                  try {
                    const full = await getInvestigationById(id, { signal });
                    if (!requestTrackerRef.current.isCurrent(reqId) || !full) return;
                    if (!full.trace) {
                      full.trace = await getInvestigationTrace(id, { signal }).catch(() => null);
                    }
                    reportRef.current = full;
                    setCurrentReport(full);
                    setBackendStatus('complete');
                    setActiveUrl(full.target_url);
                    setUrlInput(full.target_url);
                    setThreatScore(full.risk_score || 0);
                    setVerdict(normalizeReportVerdict(full.overall_verdict));
                  } catch (e) {
                    if (e?.name !== 'AbortError') console.error(e);
                  }
                }}
              />
            </motion.div>
          )}

          {view === 'debate' && (
            <motion.div
              key="debate"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              transition={{ duration: 0.2 }}
            >
              <DebateViewer
                debateTurns={currentReport?.debate_turns || []}
                consensusVerdict={currentReport?.debate_consensus || (verdict === 'malicious' ? 'CONFIRMED MALICIOUS PHISHING' : verdict === 'suspicious' ? 'SUSPICIOUS / GHOST DOMAIN' : 'CONFIRMED BENIGN')}
                targetUrl={activeUrl || urlInput}
                threatScore={threatScore}
                demoMode={Boolean(currentReport?.demo_mode || demoMode)}
                debateProvenance={currentReport?.provenance_summary?.debate_verification || null}
              />
            </motion.div>
          )}

          {view === 'memory' && (
            <motion.div
              key="memory"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              transition={{ duration: 0.2 }}
            >
              <MemoryGraphViewer
                threatGraph={currentReport?.threat_graph || null}
                targetUrl={activeUrl || urlInput}
                demoMode={Boolean(currentReport?.demo_mode || demoMode)}
              />
            </motion.div>
          )}

          {view === 'visual' && (
            <motion.div
              key="visual"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              transition={{ duration: 0.2 }}
            >
              <VisualPreview
                visualEvidence={currentReport?.agent_evidence?.['visual_analysis'] || currentReport?.agent_evidence?.['visual_inspection'] || null}
                targetUrl={activeUrl || urlInput}
                screenshotDataUri={currentReport?.screenshot_data_uri || null}
                domData={currentReport?.dom_data || null}
                browserStreamState={streamState.browserCapture}
                demoMode={Boolean(currentReport?.demo_mode)}
                isAnalyzing={playing && phase !== 'DASHBOARD_READY'}
              />
            </motion.div>
          )}

          {view === 'gateway' && (
            <motion.div
              key="gateway"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              transition={{ duration: 0.2 }}
            >
              <ModelGatewayPanel
                onSwitchMode={(newMode) => {
                  addLog(`Model Gateway switched to mode: ${newMode.toUpperCase()}`, 'var(--navy)');
                  getGatewayMetrics().then(setGatewayMetrics).catch(() => { });
                }}
                onAuthUpdated={refreshDashboardData}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* History Drawer Modal */}
      <HistoryDrawer
        isOpen={isHistoryOpen}
        onClose={() => setIsHistoryOpen(false)}
        investigations={investigations}
        onSelectInvestigation={async (id) => {
          const { id: reqId, signal } = requestTrackerRef.current.begin();
          try {
            const full = await getInvestigationById(id, { signal });
            if (!requestTrackerRef.current.isCurrent(reqId) || !full) return;
            reportRef.current = full;
            setCurrentReport(full);
            setBackendStatus('complete');
            setActiveUrl(full.target_url);
            setUrlInput(full.target_url);
            setThreatScore(full.risk_score || 0);
            setVerdict(normalizeReportVerdict(full.overall_verdict));
            setView('report');
            setIsHistoryOpen(false);
          } catch (e) {
            if (e?.name !== 'AbortError') console.error(e);
          }
        }}
      />

      {/* STIX 2.1 Export Modal */}
      <StixExportModal
        isOpen={isStixModalOpen}
        onClose={() => setIsStixModalOpen(false)}
        stixBundle={
          currentReport?.stix_bundle || {
            type: 'bundle',
            id: 'bundle--amacti-sample',
            spec_version: '2.1',
            objects: [
              {
                type: 'indicator',
                id: 'indicator--amacti-sample-1',
                created: new Date().toISOString(),
                modified: new Date().toISOString(),
                name: 'Malicious URL Indicator',
                pattern: `[url:value = '${activeUrl || urlInput}']`,
                pattern_type: 'stix',
                valid_from: new Date().toISOString()
              }
            ]
          }
        }
        investigationId={currentReport?.id || 'live-export'}
      />
    </div>
  );
}
