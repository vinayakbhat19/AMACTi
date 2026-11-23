import React, { useState, useEffect } from 'react';
import Navbar from './components/Navbar';
import HeroBoosterIntro from './components/HeroBoosterIntro';
import AnimatedOfficeBox from './components/AnimatedOfficeBox';
import ReportCardSection from './components/ReportCardSection';
import LiveInvestigation from './components/LiveInvestigation';
import DatasetModal from './components/DatasetModal';
import HistoryDrawer from './components/HistoryDrawer';
import { getSystemStatus, getInvestigations, getInvestigationById, postInvestigate } from './api/client';

export default function App() {
  const [systemStatus, setSystemStatus] = useState(null);
  const [investigations, setInvestigations] = useState([]);
  const [currentReport, setCurrentReport] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [currentStep, setCurrentStep] = useState('');
  const [agentLogs, setAgentLogs] = useState([]);

  // Modals
  const [isDatasetOpen, setIsDatasetOpen] = useState(false);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [introKey, setIntroKey] = useState(1);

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
      const list = await getInvestigations(25);
      setInvestigations(list || []);
    } catch (err) {
      console.warn('History list unavailable:', err);
    }
  };

  const handleSelectHistoryItem = async (id) => {
    setIsLoading(true);
    try {
      const report = await getInvestigationById(id);
      setCurrentReport(report);
      // Scroll down to the report card section
      setTimeout(() => {
        scrollToReport();
      }, 100);
    } catch (err) {
      console.error('Failed to load past investigation:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const handleReplayIntro = () => {
    setIntroKey((prev) => prev + 1);
    scrollToConsole();
  };

  const scrollToConsole = () => {
    const el = document.getElementById('hero-console-section');
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  };

  const scrollToOffice = () => {
    const el = document.getElementById('animated-office-section');
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  };

  const scrollToReport = () => {
    const el = document.getElementById('report-card-section');
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  };

  const runInvestigation = async (targetUrl) => {
    setIsLoading(true);
    setProgress(5);
    setCurrentStep('DISPATCHING_LANGGRAPH');
    setAgentLogs([`[INIT] Multi-agent orchestrator initialized for target: ${targetUrl}`]);

    // Automatically scroll to office to watch the 9 agents animate
    setTimeout(() => {
      scrollToOffice();
    }, 400);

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
            setProgress(data.progress || 15);
            setCurrentStep(data.step || 'AGENT_EXECUTION');
            setAgentLogs((prev) => [...prev, `[${data.step}] ${data.agent}: ${data.message}`]);
          } else if (msg.type === 'COMPLETE') {
            wsDone = true;
            setCurrentReport(msg.report);
            setIsLoading(false);
            setProgress(100);
            loadHistory();
            loadStatus();

            // After short pause to celebrate in office, smoothly scroll to the report card
            setTimeout(() => {
              scrollToReport();
            }, 1200);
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
          setTimeout(() => {
            scrollToReport();
          }, 1200);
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
        setTimeout(() => {
          scrollToReport();
        }, 1200);
      } catch (restErr) {
        alert('Investigation failed: ' + restErr.message);
        setIsLoading(false);
      }
    }
  };

  return (
    <div className="min-h-screen bg-[#070B14] text-slate-100 flex flex-col font-sans selection:bg-sky-500/30 selection:text-white">
      {/* 1. Sticky Glass Navbar */}
      <Navbar
        systemStatus={systemStatus}
        onOpenDataset={() => setIsDatasetOpen(true)}
        onOpenHistory={() => setIsHistoryOpen(true)}
        historyCount={investigations.length}
        onReplayIntro={handleReplayIntro}
        onScrollToConsole={scrollToConsole}
        onScrollToOffice={scrollToOffice}
        onScrollToReport={scrollToReport}
        hasReport={Boolean(currentReport)}
        reportRiskScore={currentReport?.risk_score}
      />

      {/* 2. Scrolling Page Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 lg:px-8 py-6 space-y-12">
        {/* SECTION 1: Intro Booster Character + Link Submission Box */}
        <section id="hero-console-section">
          <HeroBoosterIntro
            key={introKey}
            onInvestigate={runInvestigation}
            isLoading={isLoading}
          />
        </section>

        {/* Live Multi-Agent Telemetry Stream (Active while loading) */}
        {isLoading && (
          <div className="max-w-5xl mx-auto">
            <LiveInvestigation
              progress={progress}
              currentStep={currentStep}
              agentLogs={agentLogs}
            />
          </div>
        )}

        {/* SECTION 2: The Animated Office Workstation Box (1 Manager + 8 Workers) */}
        <section id="animated-office-section">
          <AnimatedOfficeBox
            isLoading={isLoading}
            progress={progress}
            currentStep={currentStep}
            report={currentReport}
            onScrollToReport={scrollToReport}
          />
        </section>

        {/* SECTION 3: The Complete Report Card (Showcased directly on the scrolling page) */}
        <section id="report-card-section">
          <ReportCardSection
            report={currentReport}
            onRerun={runInvestigation}
          />
        </section>
      </main>

      {/* India-CTI Benchmark Dataset Modal (2,500 samples) */}
      <DatasetModal
        isOpen={isDatasetOpen}
        onClose={() => setIsDatasetOpen(false)}
        onSelectUrl={(url) => {
          setIsDatasetOpen(false);
          runInvestigation(url);
        }}
      />

      {/* Investigation History Drawer */}
      <HistoryDrawer
        isOpen={isHistoryOpen}
        onClose={() => setIsHistoryOpen(false)}
        investigations={investigations}
        onSelectInvestigation={(id) => {
          setIsHistoryOpen(false);
          handleSelectHistoryItem(id);
        }}
      />

      {/* Footer */}
      <footer className="border-t border-white/[0.08] bg-black/90 py-8 px-4 text-center text-xs text-slate-500 font-mono space-y-2 mt-16">
        <div className="flex flex-wrap items-center justify-center gap-3 sm:gap-4 text-[11px] text-slate-400">
          <span>GSAP Booster Flight Animations</span>
          <span>•</span>
          <span>Real-Time Animated 9-Agent Office</span>
          <span>•</span>
          <span>LangGraph Phased Pipeline</span>
          <span>•</span>
          <span>Google Gemini 2.5 Flash</span>
          <span>•</span>
          <span>OASIS STIX 2.1 &amp; TAXII 2.1</span>
          <span>•</span>
          <span>India-CTI Benchmark Corpus (2,500 Samples)</span>
        </div>
        <p className="text-[10px] text-slate-600">
          AMACTI — Autonomous Cyber Threat Intelligence Operations Room • Complete Single-Page Scrolling Architecture
        </p>
      </footer>
    </div>
  );
}
