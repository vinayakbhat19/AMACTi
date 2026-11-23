import React, { useState, useEffect, useRef } from 'react';
import Navbar from './components/Navbar';
import UrlSubmission from './components/UrlSubmission';
import LiveInvestigation from './components/LiveInvestigation';
import OfficeAnimatedUI from './components/OfficeAnimatedUI';
import RiskGauge from './components/RiskGauge';
import DebateViewer from './components/DebateViewer';
import MemoryGraphViewer from './components/MemoryGraphViewer';
import VisualPreview from './components/VisualPreview';
import EvidenceCards from './components/EvidenceCards';
import MitreMatrix from './components/MitreMatrix';
import FeedbackPanel from './components/FeedbackPanel';
import StixExportModal from './components/StixExportModal';
import DatasetModal from './components/DatasetModal';
import HistoryDrawer from './components/HistoryDrawer';
import { getSystemStatus, getInvestigations, getInvestigationById, postInvestigate } from './api/client';
import { FileDown, RefreshCw, Layers, ShieldCheck, Sparkles, Copy, Check, ExternalLink, RotateCcw, Building2, Cpu, ArrowDown } from 'lucide-react';

export default function App() {
  const [systemStatus, setSystemStatus] = useState(null);
  const [investigations, setInvestigations] = useState([]);
  const [currentReport, setCurrentReport] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [currentStep, setCurrentStep] = useState('');
  const [agentLogs, setAgentLogs] = useState([]);
  const [activeTab, setActiveTab] = useState('ALL');
  const [copiedId, setCopiedId] = useState(false);
  const [targetUrl, setTargetUrl] = useState('');
  const [viewMode, setViewMode] = useState('OFFICE'); // 'OFFICE', 'TELEMETRY', 'REPORT'
  const reportRef = useRef(null);

  // Modals & Drawers
  const [isStixOpen, setIsStixOpen] = useState(false);
  const [isDatasetOpen, setIsDatasetOpen] = useState(false);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);

  // Load status and recent history on mount
  useEffect(() => {
    loadStatus();
    loadHistory(true);
  }, []);

  const loadStatus = async () => {
    try {
      const status = await getSystemStatus();
      setSystemStatus(status);
    } catch (err) {
      console.warn('Backend status unavailable:', err);
    }
  };

  const loadHistory = async (autoSelectFirst = false) => {
    try {
      const list = await getInvestigations(20);
      setInvestigations(list || []);
      if (autoSelectFirst && list && list.length > 0) {
        handleSelectHistoryItem(list[0].id);
      }
    } catch (err) {
      console.warn('History list unavailable:', err);
    }
  };

  const handleSelectHistoryItem = async (id) => {
    setIsLoading(true);
    try {
      const report = await getInvestigationById(id);
      setCurrentReport(report);
    } catch (err) {
      console.error('Failed to load past investigation:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const handleCopyId = () => {
    if (!currentReport?.id) return;
    navigator.clipboard.writeText(currentReport.id);
    setCopiedId(true);
    setTimeout(() => setCopiedId(false), 2000);
  };

  const runInvestigation = async (targetUrl) => {
    setTargetUrl(targetUrl);
    setIsLoading(true);
    setProgress(5);
    setCurrentStep('DISPATCHING_LANGGRAPH');
    setAgentLogs([`[INIT] Multi-agent orchestrator initialized for target: ${targetUrl}`]);

    let ws = null;
    let wsDone = false;

    try {
      const wsProtocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsHost = window.location.host;
      const wsUrl = `${wsProtocol}//${wsHost}/ws/investigate`;

      ws = new WebSocket(wsUrl);

      ws.onopen = () => {
        ws.send(JSON.stringify({ url: targetUrl }));
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          if (msg.type === 'PROGRESS') {
            const data = msg.data;
            setProgress(data.progress || 10);
            setCurrentStep(data.step || 'AGENT_EXECUTION');
            setAgentLogs((prev) => [...prev, `[${data.step}] ${data.agent}: ${data.message}`]);
          } else if (msg.type === 'COMPLETE') {
            wsDone = true;
            setCurrentReport(msg.report);
            setIsLoading(false);
            setProgress(100);
            loadHistory(false);
            loadStatus();
          } else if (msg.type === 'ERROR') {
            throw new Error(msg.error || 'Server investigation error');
          }
        } catch (e) {
          console.error('WS parse error:', e);
        }
      };

      ws.onerror = async () => {
        if (!wsDone) {
          console.warn('WebSocket stream interrupted, switching to HTTP REST endpoint...');
          const report = await postInvestigate(targetUrl);
          setCurrentReport(report);
          setIsLoading(false);
          setProgress(100);
          loadHistory(false);
          loadStatus();
        }
      };
    } catch (err) {
      console.warn('Falling back to REST endpoint:', err);
      try {
        const report = await postInvestigate(targetUrl);
        setCurrentReport(report);
        setIsLoading(false);
        setProgress(100);
        loadHistory(false);
        loadStatus();
      } catch (restErr) {
        alert('Investigation failed: ' + restErr.message);
        setIsLoading(false);
      }
    }
  };

  return (
    <div className="min-h-screen bg-background text-slate-100 flex flex-col font-sans cyber-grid-bg selection:bg-sky-500/30 selection:text-white">
      {/* Top Navbar */}
      <Navbar
        systemStatus={systemStatus}
        onOpenDataset={() => setIsDatasetOpen(true)}
        onOpenHistory={() => setIsHistoryOpen(true)}
        historyCount={investigations.length}
        onRefreshStatus={loadStatus}
      />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        {/* Top URL Input Console */}
        <UrlSubmission onInvestigate={runInvestigation} isLoading={isLoading} />

        {/* View Mode Switcher */}
        <div className="flex items-center justify-between pb-1">
          <div className="flex items-center gap-1.5 p-1 bg-surface2 rounded-xl border border-borderSubtle text-xs font-mono">
            <button
              onClick={() => setViewMode('OFFICE')}
              className={`px-3 py-1.5 rounded-lg transition flex items-center gap-1.5 ${
                viewMode === 'OFFICE'
                  ? 'bg-blue-600 text-white font-bold shadow'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Building2 className="w-3.5 h-3.5" />
              <span>Virtual SOC Office</span>
            </button>
            <button
              onClick={() => setViewMode('SPLIT')}
              className={`px-3 py-1.5 rounded-lg transition flex items-center gap-1.5 ${
                viewMode === 'SPLIT'
                  ? 'bg-blue-600 text-white font-bold shadow'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Office + Telemetry</span>
            </button>
            <button
              onClick={() => setViewMode('TELEMETRY')}
              className={`px-3 py-1.5 rounded-lg transition flex items-center gap-1.5 ${
                viewMode === 'TELEMETRY'
                  ? 'bg-blue-600 text-white font-bold shadow'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Cpu className="w-3.5 h-3.5" />
              <span>Telemetry Logs</span>
            </button>
          </div>

          {currentReport && (
            <button
              onClick={() => reportRef.current?.scrollIntoView({ behavior: 'smooth' })}
              className="text-xs font-mono text-blue-400 hover:text-blue-300 flex items-center gap-1 bg-surface px-2.5 py-1 rounded-lg border border-borderSubtle"
            >
              <span>Jump to Report</span>
              <ArrowDown className="w-3 h-3" />
            </button>
          )}
        </div>

        {/* Real-Time Virtual Office Floorplan */}
        {(viewMode === 'OFFICE' || viewMode === 'SPLIT') && (
          <OfficeAnimatedUI
            currentStep={currentStep}
            progress={progress}
            targetUrl={targetUrl}
            currentReport={currentReport}
            onOpenReport={() => reportRef.current?.scrollIntoView({ behavior: 'smooth' })}
          />
        )}

        {/* Live Multi-Agent Execution Telemetry Stream */}
        {((viewMode === 'TELEMETRY' || viewMode === 'SPLIT') || (isLoading && viewMode === 'TELEMETRY')) && (
          <LiveInvestigation
            progress={progress}
            currentStep={currentStep}
            agentLogs={agentLogs}
          />
        )}

        {/* Investigation Report Display */}
        {currentReport && (
          <div ref={reportRef} className="space-y-6 animate-fade-in pt-4">
            {/* Action & Filter Bar */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-borderSubtle">
              <div className="flex items-center gap-2">
                <span className="text-xs font-mono text-slate-400">Incident:</span>
                <span className="text-xs font-mono text-white font-bold bg-surface2 px-2.5 py-1 rounded-md border border-borderSubtle">
                  {currentReport.domain}
                </span>
                <button
                  onClick={handleCopyId}
                  className="text-[10px] font-mono text-slate-400 hover:text-white flex items-center gap-1 transition px-1.5 py-0.5 rounded hover:bg-surface2"
                  title="Copy Investigation ID"
                >
                  {copiedId ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                  <span>{currentReport.id?.substring(0, 8)}...</span>
                </button>
              </div>

              {/* Navigation View Filter Tabs & STIX Action */}
              <div className="flex items-center gap-2 flex-wrap">
                <div className="flex items-center gap-1 bg-surface2/80 p-1 rounded-xl border border-borderSubtle text-xs font-mono">
                  <button
                    onClick={() => setActiveTab('ALL')}
                    className={`px-3 py-1 rounded-lg transition ${
                      activeTab === 'ALL'
                        ? 'bg-sky-500/20 text-sky-300 font-bold border border-sky-500/30'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    All Modules
                  </button>
                  <button
                    onClick={() => setActiveTab('NOVEL')}
                    className={`px-3 py-1 rounded-lg transition flex items-center gap-1 ${
                      activeTab === 'NOVEL'
                        ? 'bg-purple-500/20 text-purple-300 font-bold border border-purple-500/30'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <Sparkles className="w-3 h-3" />
                    <span>★ Novel AI (3)</span>
                  </button>
                  <button
                    onClick={() => setActiveTab('TELEMETRY')}
                    className={`px-3 py-1 rounded-lg transition ${
                      activeTab === 'TELEMETRY'
                        ? 'bg-sky-500/20 text-sky-300 font-bold border border-sky-500/30'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    9-Agent Telemetry
                  </button>
                </div>

                <button
                  onClick={() => setIsStixOpen(true)}
                  className="px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-400 hover:to-blue-500 text-white font-mono text-xs font-semibold flex items-center gap-1.5 shadow-glow-cyan transition active:scale-95"
                >
                  <FileDown className="w-3.5 h-3.5" />
                  <span>STIX 2.1 Bundle</span>
                </button>

                <button
                  onClick={() => runInvestigation(currentReport.target_url || `https://${currentReport.domain}`)}
                  className="p-1.5 rounded-xl bg-surface2 hover:bg-surfaceHover border border-borderSubtle hover:border-sky-500/40 text-slate-300 hover:text-white transition active:scale-95"
                  title="Re-run Multi-Agent Investigation"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* View Tab 1: Executive Overview & Risk Scorecard (Always visible or in ALL) */}
            {(activeTab === 'ALL' || activeTab === 'OVERVIEW') && (
              <RiskGauge report={currentReport} />
            )}

            {/* View Tab 2: Novel Contributions (Debate, Visual, Graph) */}
            {(activeTab === 'ALL' || activeTab === 'NOVEL') && (
              <div className="space-y-6">
                {/* Novel Contribution 1: Adversarial Debate Tribunal */}
                <DebateViewer
                  debateTurns={currentReport.debate_turns}
                  consensusVerdict={currentReport.debate_consensus}
                />

                {/* Novel Contribution 2 & 3: Visual Preview & Episodic Graph */}
                <div className="grid grid-cols-1 gap-6">
                  <VisualPreview
                    visualEvidence={currentReport.agent_evidence?.visual_analysis}
                    domain={currentReport.domain}
                    screenshotDataUri={currentReport.screenshot_data_uri}
                  />
                  <MemoryGraphViewer threatGraph={currentReport.threat_graph} />
                </div>
              </div>
            )}

            {/* View Tab 3: 9-Agent Deep Forensic Evidence Telemetry */}
            {(activeTab === 'ALL' || activeTab === 'TELEMETRY') && (
              <div className="space-y-6">
                <EvidenceCards agentEvidence={currentReport.agent_evidence} />

                {/* MITRE ATT&CK Enterprise Matrix */}
                <MitreMatrix
                  techniques={currentReport.mitre_techniques}
                  tactics={currentReport.mitre_tactics}
                />
              </div>
            )}

            {/* SOC Analyst Feedback Station */}
            {(activeTab === 'ALL' || activeTab === 'FEEDBACK') && (
              <FeedbackPanel
                investigationId={currentReport.id}
                currentVerdict={currentReport.overall_verdict}
              />
            )}
          </div>
        )}

        {/* Empty State when no report selected */}
        {!currentReport && !isLoading && (
          <div className="p-8 sm:p-12 rounded-2xl bg-surface border border-borderSubtle text-center space-y-4 max-w-2xl mx-auto my-12 shadow-subtle">
            <div className="w-14 h-14 rounded-2xl bg-sky-500/10 border border-sky-500/30 text-sky-400 flex items-center justify-center mx-auto shadow-glow-cyan">
              <ShieldCheck className="w-7 h-7" />
            </div>
            <div className="space-y-1">
              <h3 className="text-lg font-display font-bold text-white tracking-tight">
                SOC Command Ready for Ingestion
              </h3>
              <p className="text-xs text-slate-400 leading-relaxed max-w-md mx-auto">
                Submit a target URL or choose from the verified India-CTI benchmark presets above to launch the 9-agent LangGraph pipeline with live adversarial debate.
              </p>
            </div>
            <div className="pt-2 flex justify-center gap-3">
              <button
                onClick={() => setIsDatasetOpen(true)}
                className="px-4 py-2 rounded-xl bg-surface2 hover:bg-surfaceHover border border-borderSubtle hover:border-sky-500/40 text-xs font-mono text-slate-200 transition"
              >
                Browse India-CTI Dataset
              </button>
              <button
                onClick={() => setIsHistoryOpen(true)}
                className="px-4 py-2 rounded-xl bg-surface2 hover:bg-surfaceHover border border-borderSubtle hover:border-sky-500/40 text-xs font-mono text-slate-200 transition"
              >
                Open Investigation History ({investigations.length})
              </button>
            </div>
          </div>
        )}
      </main>

      {/* Modals & Drawers */}
      <StixExportModal
        isOpen={isStixOpen}
        onClose={() => setIsStixOpen(false)}
        stixBundle={currentReport?.stix_bundle}
        investigationId={currentReport?.id}
      />

      <DatasetModal
        isOpen={isDatasetOpen}
        onClose={() => setIsDatasetOpen(false)}
        onSelectUrl={runInvestigation}
      />

      <HistoryDrawer
        isOpen={isHistoryOpen}
        onClose={() => setIsHistoryOpen(false)}
        investigations={investigations}
        onSelectInvestigation={handleSelectHistoryItem}
      />

      {/* Enterprise SOC Footer */}
      <footer className="border-t border-borderSubtle bg-surface/50 py-6 px-4 text-center text-xs text-slate-400 font-mono space-y-2">
        <div className="flex flex-wrap items-center justify-center gap-4 text-[11px] text-slate-400">
          <span>OASIS STIX 2.1 & TAXII 2.1</span>
          <span>•</span>
          <span>MITRE ATT&CK Enterprise Matrix</span>
          <span>•</span>
          <span>LangGraph 9-Agent Orchestration</span>
          <span>•</span>
          <span>Neo4j Episodic Graph Memory</span>
          <span>•</span>
          <span>India-CTI Benchmark v1.0</span>
        </div>
        <p className="text-[10px] text-slate-500">
          AMACTI — Autonomous Multi-Agent Cyber Threat Intelligence System • Final Year Major Project (AIML 2026-2027)
        </p>
      </footer>
    </div>
  );
}
