import React, { useState, useEffect } from 'react';
import Navbar from './components/Navbar';
import UrlSubmission from './components/UrlSubmission';
import LiveInvestigation from './components/LiveInvestigation';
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
import { FileDown, RefreshCw } from 'lucide-react';

export default function App() {
  const [systemStatus, setSystemStatus] = useState(null);
  const [investigations, setInvestigations] = useState([]);
  const [currentReport, setCurrentReport] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [currentStep, setCurrentStep] = useState('');
  const [agentLogs, setAgentLogs] = useState([]);

  // Modals & Drawers
  const [isStixOpen, setIsStixOpen] = useState(false);
  const [isDatasetOpen, setIsDatasetOpen] = useState(false);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);

  // Load status and recent history on mount
  useEffect(() => {
    loadStatus();
    loadHistory();
  }, []);

  const loadStatus = async () => {
    try {
      const status = await getSystemStatus();
      setSystemStatus(status);
    } catch (err) {
      console.warn('Backend status unavailable:', err);
    }
  };

  const loadHistory = async () => {
    try {
      const list = await getInvestigations(20);
      setInvestigations(list);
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
      alert('Failed to load past investigation: ' + err.message);
    } finally {
      setIsLoading(false);
    }
  };

  const runInvestigation = async (targetUrl) => {
    setIsLoading(true);
    setProgress(5);
    setCurrentStep('CONNECTING');
    setAgentLogs([`[INIT] Submitting target: ${targetUrl}`]);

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
            loadHistory();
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
          loadHistory();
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
        loadHistory();
        loadStatus();
      } catch (restErr) {
        alert('Investigation failed: ' + restErr.message);
        setIsLoading(false);
      }
    }
  };

  return (
    <div className="min-h-screen bg-background text-slate-100 flex flex-col font-sans">
      <Navbar
        systemStatus={systemStatus}
        onOpenDataset={() => setIsDatasetOpen(true)}
        onOpenHistory={() => setIsHistoryOpen(true)}
        historyCount={investigations.length}
      />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 lg:px-8 py-8 space-y-6">
        {/* Top URL Input Form */}
        <UrlSubmission onInvestigate={runInvestigation} isLoading={isLoading} />

        {/* Live Multi-Agent Execution Telemetry */}
        {isLoading && (
          <LiveInvestigation
            progress={progress}
            currentStep={currentStep}
            agentLogs={agentLogs}
          />
        )}

        {/* Investigation Report Display */}
        {currentReport && !isLoading && (
          <div className="space-y-6 animate-fadeIn">
            {/* Action Bar */}
            <div className="flex items-center justify-between pb-2 border-b border-borderSubtle">
              <div className="flex items-center gap-2">
                <span className="text-xs font-mono text-slate-400">Investigation ID:</span>
                <span className="text-xs font-mono text-white font-semibold">{currentReport.id}</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setIsStixOpen(true)}
                  className="px-3 py-1.5 rounded-lg bg-surfaceHover hover:bg-blue-600 border border-borderSubtle hover:border-blue-500 text-xs font-mono text-slate-200 hover:text-white transition flex items-center gap-1.5"
                >
                  <FileDown className="w-3.5 h-3.5" />
                  <span>STIX 2.1 Bundle</span>
                </button>
              </div>
            </div>

            {/* Risk Gauge & Summary */}
            <RiskGauge report={currentReport} />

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

            {/* All 9 Agent Evidence Cards */}
            <EvidenceCards agentEvidence={currentReport.agent_evidence} />

            {/* MITRE ATT&CK Matrix */}
            <MitreMatrix
              techniques={currentReport.mitre_techniques}
              tactics={currentReport.mitre_tactics}
            />

            {/* SOC Analyst Feedback Panel */}
            <FeedbackPanel
              investigationId={currentReport.id}
              currentVerdict={currentReport.overall_verdict}
            />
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

      <footer className="border-t border-borderSubtle py-6 text-center text-xs text-slate-500 font-mono">
        AMACTI — Autonomous Multi-Agent Cyber Threat Intelligence System • LangGraph • FastAPI • Neo4j • React
      </footer>
    </div>
  );
}
