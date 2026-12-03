import React, { useState } from 'react';
import { 
  ShieldAlert, ShieldCheck, AlertTriangle, Download, ThumbsUp, ThumbsDown, 
  ExternalLink, Copy, Check, ChevronDown, ChevronUp, FileCode, Layers, 
  Eye, Brain, Scale, Terminal, Activity, Sparkles, RefreshCw, Globe, Clock, Shield
} from 'lucide-react';
import RiskGauge from './RiskGauge';
import VisualPreview from './VisualPreview';
import DebateViewer from './DebateViewer';
import MitreMatrix from './MitreMatrix';
import MemoryGraphViewer from './MemoryGraphViewer';
import EvidenceCards from './EvidenceCards';
import FeedbackPanel from './FeedbackPanel';
import StixExportModal from './StixExportModal';

export default function ReportCardSection({ report, onRerun }) {
  const [activeTab, setActiveTab] = useState('overview'); // 'overview' | 'agents' | 'vision' | 'debate' | 'graph' | 'mitre'
  const [isStixModalOpen, setIsStixModalOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  if (!report) {
    return (
      <div className="w-full max-w-5xl mx-auto my-8 p-8 rounded-3xl border border-dashed border-borderSubtle bg-surface/40 text-center backdrop-blur-xl">
        <div className="w-16 h-16 rounded-2xl bg-surface2 border border-borderSubtle text-3xl flex items-center justify-center mx-auto mb-3 shadow">
          📋
        </div>
        <h3 className="text-lg font-display font-bold text-white">
          Report Card Standing By
        </h3>
        <p className="text-xs sm:text-sm text-slate-400 max-w-md mx-auto mt-1">
          Paste any link in the console above and click <span className="text-sky-300 font-semibold">"Analyze Link"</span> to watch the 9 agents investigate and generate the official Report Card here!
        </p>
      </div>
    );
  }

  const isMalicious = report.overall_verdict === 'MALICIOUS';
  const isSuspicious = report.overall_verdict === 'SUSPICIOUS';

  const handleCopyUrl = () => {
    navigator.clipboard.writeText(report.target_url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownloadStixJson = () => {
    const bundle = report.stix_bundle || { error: 'No STIX bundle generated' };
    const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `stix_2.1_${report.domain}_${report.id.slice(0, 8)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  return (
    <div id="report-card-section" className="w-full max-w-5xl mx-auto my-10 space-y-6">
      {/* 1. Header Banner & Official Verdict Stamp */}
      <div className="relative overflow-hidden rounded-3xl border-2 border-borderSubtle bg-gradient-to-b from-surface via-surface2 to-surface p-6 sm:p-8 shadow-2xl backdrop-blur-2xl">
        {/* Glow Accent */}
        <div className={`absolute top-0 right-0 w-80 h-40 rounded-full blur-3xl pointer-events-none ${
          isMalicious ? 'bg-rose-500/15' : isSuspicious ? 'bg-amber-500/15' : 'bg-emerald-500/15'
        }`}></div>

        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[10px] font-mono px-2.5 py-1 rounded-full bg-surface2 border border-borderSubtle text-slate-300 uppercase font-semibold">
                Official SOC Intelligence Report
              </span>
              <span className="text-[10px] font-mono text-slate-400">
                ID: {report.id?.slice(0, 8)}... • {new Date(report.created_at || Date.now()).toLocaleTimeString()}
              </span>
            </div>

            <div className="flex items-center gap-3">
              <div className={`text-3xl sm:text-4xl p-3 rounded-2xl border ${
                isMalicious
                  ? 'bg-rose-500/15 border-rose-500/40 text-rose-400 shadow-glow-rose'
                  : isSuspicious
                  ? 'bg-amber-500/15 border-amber-500/40 text-amber-400 shadow-glow-amber'
                  : 'bg-emerald-500/15 border-emerald-500/40 text-emerald-400 shadow-glow-emerald'
              }`}>
                {isMalicious ? '🚨' : isSuspicious ? '⚠️' : '🛡️'}
              </div>

              <div>
                <div className="flex items-center gap-3">
                  <h1 className="text-2xl sm:text-3xl font-display font-extrabold text-white tracking-tight">
                    {report.overall_verdict}
                  </h1>
                  <span className={`text-xs font-mono font-bold px-3 py-1 rounded-full uppercase border ${
                    isMalicious
                      ? 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                      : isSuspicious
                      ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                      : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                  }`}>
                    Risk Tier: {report.risk_tier} ({report.risk_score}/100)
                  </span>
                </div>

                <div className="flex items-center gap-2 text-xs font-mono text-slate-300 mt-1">
                  <Globe className="w-3.5 h-3.5 text-sky-400" />
                  <span className="font-semibold text-white truncate max-w-sm sm:max-w-md">{report.domain}</span>
                  <button
                    onClick={handleCopyUrl}
                    className="p-1 rounded hover:bg-surface2 text-slate-400 hover:text-white transition"
                    title="Copy full URL"
                  >
                    {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Quick Action Buttons */}
          <div className="flex items-center gap-2.5 flex-wrap self-start md:self-center">
            <button
              onClick={() => setIsStixModalOpen(true)}
              className="px-4 py-2.5 rounded-xl bg-surface2 hover:bg-sky-500/20 border border-borderSubtle hover:border-sky-500/40 text-xs font-mono font-bold text-slate-200 hover:text-white flex items-center gap-2 transition active:scale-95 shadow"
            >
              <FileCode className="w-4 h-4 text-sky-400" />
              <span>Inspect STIX 2.1</span>
            </button>

            <button
              onClick={handleDownloadStixJson}
              className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-400 hover:to-blue-500 text-white text-xs font-mono font-bold flex items-center gap-2 transition active:scale-95 shadow-glow-cyan"
            >
              <Download className="w-4 h-4" />
              <span>Download STIX</span>
            </button>
          </div>
        </div>

        {/* Executive Summary Paragraph */}
        <div className="mt-6 pt-5 border-t border-borderSubtle bg-background/50 rounded-2xl p-4">
          <div className="text-xs font-mono font-bold text-sky-400 uppercase tracking-wider mb-1 flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Orchestrator Executive Assessment &amp; Explanation</span>
          </div>
          <p className="text-xs sm:text-sm text-slate-200 font-sans leading-relaxed">
            {report.summary}
          </p>

          {report.targeted_brand && (
            <div className="mt-3 flex items-center gap-2 text-xs font-mono">
              <span className="text-slate-400">Targeted Entity / Brand Impersonated:</span>
              <span className="px-2 py-0.5 rounded bg-rose-500/15 border border-rose-500/30 text-rose-300 font-bold">
                {report.targeted_brand}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* 2. Top Metric Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Risk Gauge */}
        <div className="bg-surface/90 border border-borderSubtle rounded-2xl p-5 flex flex-col items-center justify-center text-center shadow-lg">
          <span className="text-xs font-mono text-slate-400 mb-1">Threat Score</span>
          <div className="text-3xl font-display font-extrabold text-white">
            {report.risk_score}<span className="text-sm font-mono text-slate-500">/100</span>
          </div>
          <span className={`text-[10px] font-mono px-2 py-0.5 rounded-full mt-2 font-bold uppercase ${
            isMalicious ? 'bg-rose-500/20 text-rose-300' : isSuspicious ? 'bg-amber-500/20 text-amber-300' : 'bg-emerald-500/20 text-emerald-300'
          }`}>
            Tier: {report.risk_tier}
          </span>
        </div>

        {/* Evidence Coverage */}
        <div className="bg-surface/90 border border-borderSubtle rounded-2xl p-5 flex flex-col items-center justify-center text-center shadow-lg">
          <span className="text-xs font-mono text-slate-400 mb-1">Sensor Coverage</span>
          <div className="text-3xl font-display font-extrabold text-sky-400">
            {report.evidence_quality
              ? `${report.evidence_quality.available_count}/${report.evidence_quality.total_signals}`
              : 'N/A'}
          </div>
          <span className="text-[10px] font-mono text-slate-400 mt-2">
            {report.evidence_quality?.sufficiency || 'Observed coverage only'}
          </span>
        </div>

        {/* MITRE ATT&CK Count */}
        <div className="bg-surface/90 border border-borderSubtle rounded-2xl p-5 flex flex-col items-center justify-center text-center shadow-lg">
          <span className="text-xs font-mono text-slate-400 mb-1">MITRE ATT&amp;CK TTPs</span>
          <div className="text-3xl font-display font-extrabold text-purple-400">
            {report.mitre_techniques?.length || 0}
          </div>
          <span className="text-[10px] font-mono text-slate-400 mt-2">
            Mapped TTP Signatures
          </span>
        </div>

        {/* Historical Graph Recall */}
        <div className="bg-surface/90 border border-borderSubtle rounded-2xl p-5 flex flex-col items-center justify-center text-center shadow-lg">
          <span className="text-xs font-mono text-slate-400 mb-1">Episodic Graph Overlaps</span>
          <div className="text-3xl font-display font-extrabold text-amber-400">
            {report.threat_graph?.nodes?.length || 0}
          </div>
          <span className="text-[10px] font-mono text-slate-400 mt-2">
            Associated Network Nodes
          </span>
        </div>
      </div>

      {/* 3. Navigation Tabs For Detailed Sections */}
      <div className="flex items-center gap-2 overflow-x-auto p-1.5 rounded-2xl bg-surface2/60 border border-borderSubtle text-xs font-mono">
        <button
          onClick={() => setActiveTab('overview')}
          className={`px-4 py-2 rounded-xl transition flex items-center gap-2 font-bold whitespace-nowrap ${
            activeTab === 'overview'
              ? 'bg-sky-500/20 text-sky-200 border border-sky-500/40 shadow-sm'
              : 'text-slate-400 hover:text-white hover:bg-surface'
          }`}
        >
          <Layers className="w-4 h-4" />
          <span>What All 9 Agents Have Done</span>
        </button>

        <button
          onClick={() => setActiveTab('vision')}
          className={`px-4 py-2 rounded-xl transition flex items-center gap-2 font-bold whitespace-nowrap ${
            activeTab === 'vision'
              ? 'bg-sky-500/20 text-sky-200 border border-sky-500/40 shadow-sm'
              : 'text-slate-400 hover:text-white hover:bg-surface'
          }`}
        >
          <Eye className="w-4 h-4 text-purple-400" />
          <span>Playwright Screen &amp; DOM</span>
        </button>

        <button
          onClick={() => setActiveTab('debate')}
          className={`px-4 py-2 rounded-xl transition flex items-center gap-2 font-bold whitespace-nowrap ${
            activeTab === 'debate'
              ? 'bg-sky-500/20 text-sky-200 border border-sky-500/40 shadow-sm'
              : 'text-slate-400 hover:text-white hover:bg-surface'
          }`}
        >
          <Scale className="w-4 h-4 text-amber-400" />
          <span>Adversarial Debate Tribunal</span>
        </button>

        <button
          onClick={() => setActiveTab('graph')}
          className={`px-4 py-2 rounded-xl transition flex items-center gap-2 font-bold whitespace-nowrap ${
            activeTab === 'graph'
              ? 'bg-sky-500/20 text-sky-200 border border-sky-500/40 shadow-sm'
              : 'text-slate-400 hover:text-white hover:bg-surface'
          }`}
        >
          <Brain className="w-4 h-4 text-emerald-400" />
          <span>Neo4j Threat Graph</span>
        </button>

        <button
          onClick={() => setActiveTab('mitre')}
          className={`px-4 py-2 rounded-xl transition flex items-center gap-2 font-bold whitespace-nowrap ${
            activeTab === 'mitre'
              ? 'bg-sky-500/20 text-sky-200 border border-sky-500/40 shadow-sm'
              : 'text-slate-400 hover:text-white hover:bg-surface'
          }`}
        >
          <Terminal className="w-4 h-4 text-rose-400" />
          <span>MITRE ATT&amp;CK Matrix</span>
        </button>
      </div>

      {/* 4. Tab Contents */}
      <div className="bg-surface/90 border border-borderSubtle rounded-3xl p-5 sm:p-7 shadow-2xl backdrop-blur-2xl">
        {activeTab === 'overview' && (
          <div className="space-y-6">
            <div>
              <h3 className="text-base sm:text-lg font-display font-bold text-white flex items-center gap-2">
                <span>Detailed Agent Forensics (What Each of the 9 Agents Did)</span>
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Each agent autonomously collected evidence, evaluated heuristics, and passed their findings downstream.
              </p>
            </div>

            <EvidenceCards evidenceMap={report.agent_evidence || {}} />
          </div>
        )}

        {activeTab === 'vision' && (
          <VisualPreview
            screenshotDataUri={report.screenshot_data_uri}
            evidence={report.agent_evidence?.visual_analysis}
            targetUrl={report.target_url}
            demoMode={Boolean(report.demo_mode)}
          />
        )}

        {activeTab === 'debate' && (
          <DebateViewer
            debateEvidence={report.agent_evidence?.debate_verification}
            debateTurns={report.debate_turns || []}
            consensus={report.debate_consensus}
          />
        )}

        {activeTab === 'graph' && (
          <MemoryGraphViewer
            graphData={report.threat_graph}
            memoryEvidence={report.agent_evidence?.episodic_memory}
          />
        )}

        {activeTab === 'mitre' && (
          <MitreMatrix
            techniques={report.mitre_techniques || []}
            tactics={report.mitre_tactics || []}
            threatEvidence={report.agent_evidence?.threat_intel}
          />
        )}
      </div>

      {/* 5. Analyst Feedback & Re-Run Widget */}
      <FeedbackPanel investigationId={report.id} onFeedbackSubmitted={() => {}} />

      {/* STIX Export Modal */}
      <StixExportModal
        isOpen={isStixModalOpen}
        onClose={() => setIsStixModalOpen(false)}
        stixBundle={report.stix_bundle}
        domain={report.domain}
      />
    </div>
  );
}
