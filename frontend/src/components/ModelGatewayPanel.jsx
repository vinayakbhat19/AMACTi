import React, { useState, useEffect } from 'react';
import {
  Cpu, Server, CheckCircle2, AlertTriangle, ArrowRight, Activity, Sparkles,
  RefreshCw, Layers, ShieldCheck, Zap, Gauge, Play, Terminal, Database, KeyRound, Check
} from 'lucide-react';
import {
  getGatewayMetrics,
  switchGatewayMode,
  getOllamaModels,
  saveGeminiKey,
  verifyUrlTools,
  getAuthToken,
  setAuthToken
} from '../api/client';

export default function ModelGatewayPanel({ onSwitchMode, onAuthUpdated, initialMetrics = null }) {
  const [metrics, setMetrics] = useState(initialMetrics);
  const [ollamaModels, setOllamaModels] = useState([]);
  const [ollamaStatus, setOllamaStatus] = useState('checking'); // 'connected' | 'empty' | 'auth_required' | 'checking'
  const [loading, setLoading] = useState(true);
  const [switching, setSwitching] = useState(false);
  const [authTokenInput, setAuthTokenInput] = useState('');
  const [hasStoredToken, setHasStoredToken] = useState(() => Boolean(getAuthToken()));
  const [authNotice, setAuthNotice] = useState('');
  const [actionError, setActionError] = useState('');

  // Gemini API Key form state
  const [geminiKeyInput, setGeminiKeyInput] = useState('');
  const [keySavedMessage, setKeySavedMessage] = useState('');
  const [keyErrorMessage, setKeyErrorMessage] = useState('');

  // Tool-calling verification test state
  const [testUrl, setTestUrl] = useState('https://secure-login.update-paypal.com/verify');
  const [toolCallingLoading, setToolCallingLoading] = useState(false);
  const [toolResults, setToolResults] = useState(null);

  useEffect(() => {
    loadAll();
    const interval = setInterval(loadMetrics, 4000);
    return () => clearInterval(interval);
  }, []);

  const loadAll = async () => {
    if (!getAuthToken()) {
      setOllamaStatus('auth_required');
      setLoading(false);
      return;
    }
    setLoading(true);
    await Promise.all([loadMetrics(), loadOllama()]);
    setLoading(false);
  };

  const loadMetrics = async () => {
    if (!getAuthToken()) return;
    try {
      const data = await getGatewayMetrics();
      setMetrics(data);
      setActionError('');
    } catch (e) {
      if (e?.status === 401 || e?.status === 403) {
        setAuthNotice(e.message);
      } else {
        console.warn('Gateway metrics load failed:', e);
      }
    }
  };

  const loadOllama = async () => {
    try {
      const res = await getOllamaModels();
      const list = res.models || [];
      setOllamaModels(list);
      setOllamaStatus(list.length > 0 ? 'connected' : 'empty');
      setAuthNotice('');
    } catch (e) {
      if (e?.status === 401 || e?.status === 403) {
        setOllamaStatus('auth_required');
        setAuthNotice(e.message);
      } else {
        setOllamaStatus('empty');
      }
      console.warn('Ollama model discovery notice:', e);
    }
  };

  const handleSaveSessionToken = async (e) => {
    e.preventDefault();
    const cleaned = authTokenInput.trim();
    setAuthToken(cleaned);
    setAuthTokenInput('');
    setHasStoredToken(Boolean(cleaned));
    setActionError('');
    setAuthNotice('');
    await loadAll();
    if (onAuthUpdated) onAuthUpdated();
  };

  const handleSwitchMode = async (mode) => {
    setSwitching(true);
    setActionError('');
    try {
      await switchGatewayMode(mode);
      if (onSwitchMode) onSwitchMode(mode);
      await loadMetrics();
    } catch (e) {
      setActionError(e.message);
      if (e?.status === 401 || e?.status === 403) setAuthNotice(e.message);
    } finally {
      setSwitching(false);
    }
  };

  const handleSaveGeminiKey = async (e) => {
    e.preventDefault();
    if (!geminiKeyInput.trim()) return;
    setKeyErrorMessage('');
    try {
      await saveGeminiKey(geminiKeyInput.trim());
      setKeySavedMessage('Configured in server memory (field cleared; key never echoed or persisted to .env).');
      setGeminiKeyInput('');
      await loadMetrics();
      setTimeout(() => setKeySavedMessage(''), 4000);
    } catch (err) {
      setKeyErrorMessage(err.message);
    }
  };

  const handleRunToolVerification = async (e) => {
    e.preventDefault();
    if (!testUrl.trim()) return;
    setToolCallingLoading(true);
    try {
      const res = await verifyUrlTools(testUrl.trim());
      setToolResults(res.verification);
    } catch (err) {
      alert('Tool calling verification notice: ' + err.message);
    } finally {
      setToolCallingLoading(false);
    }
  };

  const currentMode = metrics?.mode || 'auto';
  const stats = metrics?.stats || {};
  const benchmark = metrics?.evaluation_benchmark || {};
  const cm = benchmark.confusion_matrix || {};
  const agentSpeeds = stats.agent_speeds_ms || {};
  const agentSpeedEntries = Object.entries(agentSpeeds);
  const throughput = stats.throughput || {};
  const recentInvestigations = metrics?.recent_investigations || [];
  const recentRoutingLogs = metrics?.recent_routing_logs || [];
  const groundTruthSamples = benchmark.samples || [];
  const formatMs = (val) => (typeof val === 'number' && Number.isFinite(val) ? `${val} ms` : 'N/A');

  return (
    <div className="panel-card p-4 sm:p-6 space-y-6">
      {/* Title & Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b-2 border-ink">
        <div>
          <div className="inline-block px-3 py-0.5 rounded-full bg-[var(--teal)] text-[var(--cream)] border-2 border-ink text-[11px] font-black tracking-wider uppercase mb-1.5 shadow-[1px_1px_0_var(--ink)]">
            AI MODEL ROUTER &amp; SYNTHETIC REGRESSION MONITOR
          </div>
          <h2 className="text-xl sm:text-2xl font-black text-ink tracking-tight m-0">
            Model Gateway &amp; Synthetic Regression View
          </h2>
          <p className="text-xs sm:text-sm text-[var(--muted)] font-bold mt-1">
            Optional enrichment: <strong>Google Gemini</strong> / <strong>Local Ollama</strong> (verdicts are computed by the rule-based async pipeline).
          </p>
        </div>

        <button
          onClick={loadAll}
          disabled={loading}
          className="btn btn-tab-inactive self-start sm:self-auto text-xs"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh Metrics</span>
        </button>
      </div>

      {/* Session Bearer Token Bar (Required for Admin Gateway Routing & Authenticated API Calls) */}
      <div className="kpi-card p-4 space-y-2.5 bg-[var(--cream-light)]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[var(--teal)]" />
            <span className="text-xs font-black uppercase text-ink">
              Session API / Admin Bearer Token
            </span>
          </div>
          <span className={`text-[10px] font-black px-2 py-0.5 rounded-full border border-ink ${hasStoredToken && !authNotice ? 'bg-[var(--green)] text-white' : 'bg-[var(--amber)] text-ink'}`}>
            {hasStoredToken && !authNotice ? '● TOKEN ACTIVE (SESSION)' : 'AUTH REQUIRED FOR ROUTING'}
          </span>
        </div>
        <form onSubmit={handleSaveSessionToken} className="flex flex-wrap gap-2">
          <input
            type="password"
            value={authTokenInput}
            onChange={(e) => setAuthTokenInput(e.target.value)}
            placeholder="Paste AMACTI_ADMIN_TOKEN or AMACTI_API_TOKEN (held in memory only)"
            className="flex-1 min-w-[240px] px-3 py-1.5 bg-[var(--cream)] text-ink font-mono text-xs rounded-lg border-2 border-ink shadow-[2px_2px_0_var(--ink)] focus:outline-none focus:ring-2 focus:ring-[var(--teal)]"
          />
          <button type="submit" className="btn btn-primary text-xs py-1.5 px-3">
            Apply Token
          </button>
        </form>
        {(authNotice || actionError) && (
          <div className="text-xs font-bold text-[var(--crimson)]">
            {actionError || authNotice}
          </div>
        )}
      </div>

      {/* Top 2 Action Panels: Gemini Key Config (Left) + Ollama Local LLM Status (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Gemini Key Config Card */}
        <div className="kpi-card p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-[var(--teal)]" />
              <span className="text-xs font-black uppercase text-ink">Google Gemini API Key</span>
            </div>
            <span className={`text-[10px] font-black px-2 py-0.5 rounded-full border border-ink ${
              metrics?.gemini_verified
                ? 'bg-[var(--green)] text-white'
                : (metrics?.gemini_configured || metrics?.gemini_available)
                ? 'bg-[var(--teal)] text-white'
                : 'bg-[var(--amber)] text-ink'
            }`}>
              {metrics?.gemini_verified
                ? '● Configured · Live Verified'
                : (metrics?.gemini_configured || metrics?.gemini_available)
                ? '● Configured (Unverified)'
                : 'Not Configured'}
            </span>
          </div>

          <p className="text-xs font-medium text-[var(--muted)] m-0">
            Admin-only runtime override (in-memory only; server <code>.env</code> is never modified over HTTP). Configure <code>GEMINI_API_KEY</code> in server environment for persistence.
          </p>

          <form onSubmit={handleSaveGeminiKey} className="flex gap-2">
            <input
              type="password"
              value={geminiKeyInput}
              onChange={(e) => setGeminiKeyInput(e.target.value)}
              placeholder="Paste GEMINI_API_KEY (AIzaSy...)"
              className="flex-1 px-3 py-1.5 bg-[var(--cream-light)] text-ink font-mono text-xs rounded-lg border-2 border-ink shadow-[2px_2px_0_var(--ink)] focus:outline-none focus:ring-2 focus:ring-[var(--teal)]"
            />
            <button type="submit" className="btn btn-primary text-xs py-1.5 px-3">
              Save Key
            </button>
          </form>

          {keySavedMessage && (
            <div className="text-xs font-black text-[var(--green)] flex items-center gap-1">
              <Check className="w-3.5 h-3.5" />
              {keySavedMessage}
            </div>
          )}
          {keyErrorMessage && (
            <div className="text-xs font-bold text-[var(--crimson)]">
              {keyErrorMessage}
            </div>
          )}
        </div>

        {/* Ollama Local LLM Discovery Card */}
        <div className="kpi-card p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Server className="w-4 h-4 text-[var(--brick)]" />
              <span className="text-xs font-black uppercase text-ink">Local LLM Search & Ollama Engine</span>
            </div>
            <span className={`text-[10px] font-black px-2 py-0.5 rounded-full border border-ink ${
              ollamaStatus === 'connected'
                ? 'bg-[var(--green)] text-white'
                : ollamaStatus === 'auth_required'
                ? 'bg-[var(--amber)] text-ink'
                : 'bg-[var(--cream-dark)] text-ink'
            }`}>
              {ollamaStatus === 'connected'
                ? `● OLLAMA CONNECTED (${ollamaModels.length})`
                : ollamaStatus === 'auth_required'
                ? 'ADMIN TOKEN REQUIRED'
                : 'NO MODELS DETECTED'}
            </span>
          </div>

          <p className="text-xs font-medium text-[var(--muted)] m-0">
            Detected local Ollama instance on <code className="font-mono text-ink font-bold">http://127.0.0.1:11434</code> with OpenAI-compatible API.
          </p>

          <div className="space-y-1.5 bg-[var(--cream)] p-2.5 rounded-lg border border-ink/20 text-xs">
            {ollamaModels.length === 0 ? (
              <div className="text-[11px] font-bold text-[var(--muted)]">
                {ollamaStatus === 'auth_required'
                  ? 'Apply Admin Bearer token above to query /api/gateway/ollama/models.'
                  : 'No local Ollama models returned yet.'}
              </div>
            ) : (
              ollamaModels.map((m, idx) => (
                <div key={idx} className="flex items-center justify-between">
                  <span className="font-black text-ink font-mono flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-[var(--teal)]" />
                    {m.name}
                  </span>
                  <span className="text-[10px] font-bold text-[var(--muted)]">
                    {m.parameter_size} • {m.size_gb} GB • {m.supports_tools ? 'Tools Ready ✓' : 'Completion'}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Model Gateway Switcher */}
      <div className="bg-[var(--cream-light)] p-4 sm:p-5 rounded-2xl border-2 border-ink shadow-[2px_2px_0_var(--ink)]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
          <span className="text-xs font-black uppercase text-ink flex items-center gap-1.5">
            <Zap className="w-4 h-4 text-[var(--brick)]" />
            Active Gateway Routing Mode:
          </span>
          <span className="text-xs font-mono text-[var(--muted)]">
            Active Executor: <strong className="text-[var(--teal)]">{stats.last_active_model || 'None yet (awaiting run)'}</strong>
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          {/* Option 1: Auto Failover */}
          <button
            type="button"
            onClick={() => handleSwitchMode('auto')}
            disabled={switching}
            className={`p-3 rounded-xl border-2 border-ink text-left transition-all ${
              currentMode === 'auto'
                ? 'bg-[var(--teal)] text-[var(--cream)] shadow-[3px_3px_0_var(--ink)]'
                : 'bg-[var(--cream-dark)] text-ink hover:bg-[var(--cream)] shadow-[1px_1px_0_var(--ink)]'
            }`}
          >
            <div className="flex items-center justify-between mb-1">
              <span className="text-xs font-black">🔄 Auto Gateway</span>
              {currentMode === 'auto' && (
                <span className="text-[9px] bg-[var(--gold)] text-ink px-1.5 rounded font-black">
                  ACTIVE
                </span>
              )}
            </div>
            <p className="text-[11px] font-semibold opacity-90 m-0">
              Gemini Primary with instant failover to local Ollama.
            </p>
          </button>

          {/* Option 2: Gemini */}
          <button
            type="button"
            onClick={() => handleSwitchMode('gemini')}
            disabled={switching}
            className={`p-3 rounded-xl border-2 border-ink text-left transition-all ${
              currentMode === 'gemini'
                ? 'bg-[var(--navy)] text-[var(--cream)] shadow-[3px_3px_0_var(--ink)]'
                : 'bg-[var(--cream-dark)] text-ink hover:bg-[var(--cream)] shadow-[1px_1px_0_var(--ink)]'
            }`}
          >
            <div className="flex items-center justify-between mb-1">
              <span className="text-xs font-black">✨ Google Gemini</span>
              {currentMode === 'gemini' && (
                <span className="text-[9px] bg-[var(--gold)] text-ink px-1.5 rounded font-black">
                  ACTIVE
                </span>
              )}
            </div>
            <p className="text-[11px] font-semibold opacity-90 m-0">
              Forced inference via Gemini 2.5 Flash cloud.
            </p>
          </button>

          {/* Option 3: Local LLM */}
          <button
            type="button"
            onClick={() => handleSwitchMode('local_llm')}
            disabled={switching}
            className={`p-3 rounded-xl border-2 border-ink text-left transition-all ${
              currentMode === 'local_llm'
                ? 'bg-[var(--brick)] text-[var(--cream)] shadow-[3px_3px_0_var(--ink)]'
                : 'bg-[var(--cream-dark)] text-ink hover:bg-[var(--cream)] shadow-[1px_1px_0_var(--ink)]'
            }`}
          >
            <div className="flex items-center justify-between mb-1">
              <span className="text-xs font-black">🦙 Local LLM (Ollama)</span>
              {currentMode === 'local_llm' && (
                <span className="text-[9px] bg-[var(--gold)] text-ink px-1.5 rounded font-black">
                  ACTIVE
                </span>
              )}
            </div>
            <p className="text-[11px] font-semibold opacity-90 m-0">
              On-device offline inference via llama3.1:8b.
            </p>
          </button>

          {/* Option 4: Heuristic */}
          <button
            type="button"
            onClick={() => handleSwitchMode('heuristic')}
            disabled={switching}
            className={`p-3 rounded-xl border-2 border-ink text-left transition-all ${
              currentMode === 'heuristic'
                ? 'bg-[#3B7D3E] text-[var(--cream)] shadow-[3px_3px_0_var(--ink)]'
                : 'bg-[var(--cream-dark)] text-ink hover:bg-[var(--cream)] shadow-[1px_1px_0_var(--ink)]'
            }`}
          >
            <div className="flex items-center justify-between mb-1">
              <span className="text-xs font-black">⚡ Heuristic ML</span>
              {currentMode === 'heuristic' && (
                <span className="text-[9px] bg-[var(--gold)] text-ink px-1.5 rounded font-black">
                  ACTIVE
                </span>
              )}
            </div>
            <p className="text-[11px] font-semibold opacity-90 m-0">
              Rule-based heuristic pipeline without external LLM calls.
            </p>
          </button>
        </div>
      </div>

      {/* Latencies, Throughput & Agent Analysis Speeds */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-black text-ink uppercase tracking-wider m-0">
            Measured Latency, Throughput &amp; Agent Speeds
          </h3>
          {stats.last_investigation_id && (
            <span className="text-[10px] font-mono font-bold text-[var(--muted)]">
              Last Investigation: {stats.last_investigation_id}
            </span>
          )}
        </div>

        {/* 4 KPIs */}
        <div className="kpi-grid">
          <div className="kpi-card">
            <div className="text-xs font-bold text-[var(--muted)]">Primary Gemini Latency</div>
            <div className="text-2xl font-black text-[var(--navy)] mt-1">{formatMs(stats.gemini_latency_ms)}</div>
            <div className="text-[11px] font-bold text-[var(--muted)] mt-1">Measured cloud inference time</div>
          </div>

          <div className="kpi-card">
            <div className="text-xs font-bold text-[var(--muted)]">Local LLM (Ollama) Latency</div>
            <div className="text-2xl font-black text-[var(--teal)] mt-1">{formatMs(stats.local_llm_latency_ms)}</div>
            <div className="text-[11px] font-bold text-[var(--muted)] mt-1">Measured local inference time</div>
          </div>

          <div className="kpi-card">
            <div className="text-xs font-bold text-[var(--muted)]">Measured Throughput</div>
            <div className="text-2xl font-black text-[var(--brick)] mt-1">
              {typeof throughput.urls_per_minute === 'number' ? `${throughput.urls_per_minute} URLs/min` : 'N/A'}
            </div>
            <div className="text-[11px] font-bold text-[var(--muted)] mt-1">
              {throughput.investigations_recorded ? `${throughput.investigations_recorded} measured run(s)` : 'Awaiting first investigation'}
            </div>
          </div>

          <div className="kpi-card">
            <div className="text-xs font-bold text-[var(--muted)]">Avg Investigation Time</div>
            <div className="text-2xl font-black text-[var(--green)] mt-1">{formatMs(throughput.avg_investigation_ms ?? stats.avg_latency_ms)}</div>
            <div className="text-[11px] font-bold text-[var(--muted)] mt-1">Measured across recorded runs</div>
          </div>
        </div>

        {/* 8 Agent Individual Speeds Bar */}
        <div className="kpi-card p-4 space-y-3">
          <div className="text-xs font-black uppercase text-ink flex items-center justify-between">
            <span>Specialist Agent Analysis Speeds (Measured Latency)</span>
            <span className="text-[10px] font-mono text-[var(--muted)]">
              {agentSpeedEntries.length > 0 ? 'Measured Averages' : 'No measured runs yet'}
            </span>
          </div>

          {agentSpeedEntries.length > 0 ? (
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
              {agentSpeedEntries.map(([agent, speedMs]) => (
                <div key={agent} className="p-2.5 rounded-lg bg-[var(--cream)] border-2 border-ink text-center">
                  <div className="text-[10px] font-black text-[var(--muted)] uppercase">{agent}</div>
                  <div className="text-sm font-black text-ink mt-0.5">{formatMs(speedMs)}</div>
                  <div className="w-full h-1.5 rounded-full bg-[var(--cream-dark)] border border-ink overflow-hidden mt-1.5">
                    <div
                      style={{ width: `${Math.min(100, (Number(speedMs || 0) / 60) * 100)}%` }}
                      className="h-full bg-[var(--teal)]"
                    />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-xs font-mono text-[var(--muted)] py-2">
              No measured agent telemetry recorded yet. Run an investigation to populate per-agent latencies.
            </div>
          )}
        </div>

        {(recentInvestigations.length > 0 || recentRoutingLogs.length > 0) && (
          <div className="kpi-card p-4 space-y-2">
            <div className="text-xs font-black uppercase text-ink">
              Recent Measured Investigation &amp; Gateway Telemetry
            </div>
            {recentInvestigations.length > 0 && (
              <div className="space-y-1 text-[11px] font-mono">
                {recentInvestigations.slice(0, 5).map((inv) => (
                  <div key={inv.investigation_id} className="flex flex-wrap items-center justify-between gap-2 p-2 rounded bg-[var(--cream)] border border-ink/20">
                    <span className="font-black text-ink">ID: {inv.investigation_id}</span>
                    <span className="text-[var(--muted)]">
                      {inv.gateway_model || 'N/A'}
                      {inv.gateway_status ? ` [${String(inv.gateway_status).toUpperCase()}]` : ''}
                      {inv.gateway_failure_reason ? ` — ${inv.gateway_failure_reason}` : ''}
                    </span>
                    <span className="font-bold text-ink">{formatMs(inv.total_duration_ms)} total</span>
                  </div>
                ))}
              </div>
            )}
            {recentRoutingLogs.length > 0 && (
              <div className="space-y-1 text-[11px] font-mono pt-1">
                {recentRoutingLogs.slice(0, 5).map((log, idx) => (
                  <div key={idx} className="flex flex-wrap items-center justify-between gap-2 p-1.5 rounded bg-[var(--cream-light)] border border-ink/10">
                    <span className="text-[var(--muted)]">[{log.timestamp}]{log.investigation_id ? ` ${log.investigation_id}` : ''}</span>
                    <span className="truncate max-w-md text-ink">{log.detail}</span>
                    <span className="font-bold text-ink">{formatMs(log.latency_ms)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* LLM Tool-Calling Verification Test Box */}
      <div className="bg-[var(--cream-light)] p-4 sm:p-5 rounded-2xl border-2 border-ink shadow-[2px_2px_0_var(--ink)] space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-black uppercase text-ink flex items-center gap-1.5">
            <Terminal className="w-4 h-4 text-[var(--teal)]" />
            Live LLM Tool-Calling Verification Engine
          </span>
          <span className="text-[10px] font-bold text-[var(--muted)] font-mono">
            Calls registered DNS, SSL, Whois, Phishing tools
          </span>
        </div>

        <form onSubmit={handleRunToolVerification} className="flex gap-2">
          <input
            type="text"
            value={testUrl}
            onChange={(e) => setTestUrl(e.target.value)}
            placeholder="Enter URL to test LLM tool-calling..."
            className="flex-1 px-4 py-2 bg-[var(--cream)] text-ink font-bold text-xs rounded-lg border-2 border-ink shadow-[2px_2px_0_var(--ink)] focus:outline-none focus:ring-2 focus:ring-[var(--teal)]"
          />
          <button
            type="submit"
            disabled={toolCallingLoading}
            className="btn btn-primary text-xs py-2 px-4 whitespace-nowrap"
          >
            {toolCallingLoading ? 'Calling Tools...' : '⚡ Test Tool Calling'}
          </button>
        </form>

        {toolResults && (
          <div className="p-3 bg-[var(--cream)] rounded-xl border-2 border-ink space-y-2 text-xs">
            <div className="flex justify-between items-center pb-1.5 border-b border-ink/20 font-black">
              <span>Overall Tool Validity: <strong className="text-[var(--brick)]">{toolResults.overall_tool_validity}</strong></span>
              <span className="text-[10px] text-[var(--muted)] font-mono">
                {toolResults.total_tools_called} tools executed in {toolResults.tool_calling_duration_ms} ms
              </span>
            </div>

            <div className="space-y-1.5 font-mono text-[11px]">
              {toolResults.tool_calls?.map((tc, idx) => (
                <div key={idx} className="flex items-center justify-between p-1.5 bg-[var(--cream-light)] rounded border border-ink/20">
                  <span className="font-black text-ink">{tc.tool}</span>
                  <span className="text-[var(--muted)] truncate max-w-xs">{tc.findings}</span>
                  <span className={`px-1.5 py-0.5 rounded text-[10px] font-black border border-ink ${tc.status.includes('VALID') || tc.status.includes('CLEAN') ? 'bg-[var(--green)] text-white' : 'bg-[var(--brick)] text-white'}`}>
                    {tc.status} ({tc.latency_ms} ms)
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Synthetic Regression Check Metrics */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-black text-ink uppercase tracking-wider m-0">
              Synthetic Regression Check (Sample Fixtures)
            </h3>
            <p className="text-[11px] font-semibold text-[var(--muted)] m-0 mt-0.5">
              Static 20-URL regression fixture check — not an independent real-world benchmark of the runtime verdict scorer.
            </p>
          </div>
          <span className="text-xs font-bold text-[var(--muted)]">
            {groundTruthSamples.length} Synthetic Sample Fixtures
          </span>
        </div>

        {/* Metric Badges */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
          <div className="p-3 rounded-xl bg-[var(--cream-light)] border-2 border-ink text-center shadow-[1px_1px_0_var(--ink)]">
            <div className="text-[10px] font-bold text-[var(--muted)] uppercase">Fixture Acc</div>
            <div className="text-lg font-black text-[var(--green)] mt-0.5">
              {typeof benchmark.accuracy === 'number' ? `${benchmark.accuracy.toFixed(1)}%` : 'N/A'}
            </div>
          </div>
          <div className="p-3 rounded-xl bg-[var(--cream-light)] border-2 border-ink text-center shadow-[1px_1px_0_var(--ink)]">
            <div className="text-[10px] font-bold text-[var(--muted)] uppercase">Fixture Prec</div>
            <div className="text-lg font-black text-[var(--green)] mt-0.5">
              {typeof benchmark.precision === 'number' ? `${benchmark.precision.toFixed(1)}%` : 'N/A'}
            </div>
          </div>
          <div className="p-3 rounded-xl bg-[var(--cream-light)] border-2 border-ink text-center shadow-[1px_1px_0_var(--ink)]">
            <div className="text-[10px] font-bold text-[var(--muted)] uppercase">Fixture Rec</div>
            <div className="text-lg font-black text-[var(--green)] mt-0.5">
              {typeof benchmark.recall === 'number' ? `${benchmark.recall.toFixed(1)}%` : 'N/A'}
            </div>
          </div>
          <div className="p-3 rounded-xl bg-[var(--cream-light)] border-2 border-ink text-center shadow-[1px_1px_0_var(--ink)]">
            <div className="text-[10px] font-bold text-[var(--muted)] uppercase">Fixture F1</div>
            <div className="text-lg font-black text-[var(--teal)] mt-0.5">
              {typeof benchmark.f1_score === 'number' ? benchmark.f1_score.toFixed(3) : 'N/A'}
            </div>
          </div>
          <div className="p-3 rounded-xl bg-[var(--cream-light)] border-2 border-ink text-center shadow-[1px_1px_0_var(--ink)]">
            <div className="text-[10px] font-bold text-[var(--muted)] uppercase">Fixture Spec</div>
            <div className="text-lg font-black text-[var(--teal)] mt-0.5">
              {typeof benchmark.specificity === 'number' ? `${benchmark.specificity.toFixed(1)}%` : 'N/A'}
            </div>
          </div>
          <div className="p-3 rounded-xl bg-[var(--cream-light)] border-2 border-ink text-center shadow-[1px_1px_0_var(--ink)]">
            <div className="text-[10px] font-bold text-[var(--muted)] uppercase">Status</div>
            <div className="text-xs font-black text-[var(--navy)] mt-1.5">SYNTHETIC CHECK</div>
          </div>
        </div>

        {/* Confusion Matrix Visual */}
        <div className="kpi-card p-4 flex flex-col sm:flex-row items-center justify-around gap-4 text-center">
          <div className="flex-1">
            <div className="text-xs font-black uppercase text-ink mb-1">Fixture TP</div>
            <div className="text-3xl font-black text-[var(--green)]">{cm.true_positives ?? '—'}</div>
            <div className="text-[10px] font-bold text-[var(--muted)]">Malicious fixtures matched</div>
          </div>
          <div className="w-px h-12 bg-ink/20 hidden sm:block" />
          <div className="flex-1">
            <div className="text-xs font-black uppercase text-ink mb-1">Fixture FP</div>
            <div className="text-3xl font-black text-[var(--teal)]">{cm.false_positives ?? '—'}</div>
            <div className="text-[10px] font-bold text-[var(--muted)]">Benign fixtures misclassified</div>
          </div>
          <div className="w-px h-12 bg-ink/20 hidden sm:block" />
          <div className="flex-1">
            <div className="text-xs font-black uppercase text-ink mb-1">Fixture TN</div>
            <div className="text-3xl font-black text-[var(--green)]">{cm.true_negatives ?? '—'}</div>
            <div className="text-[10px] font-bold text-[var(--muted)]">Benign fixtures cleared</div>
          </div>
          <div className="w-px h-12 bg-ink/20 hidden sm:block" />
          <div className="flex-1">
            <div className="text-xs font-black uppercase text-ink mb-1">Fixture FN</div>
            <div className="text-3xl font-black text-[var(--teal)]">{cm.false_negatives ?? '—'}</div>
            <div className="text-[10px] font-bold text-[var(--muted)]">Malicious fixtures missed</div>
          </div>
        </div>

        {/* Synthetic Fixtures Table */}
        <div className="panel-card overflow-hidden">
          <div className="p-3 bg-[var(--cream-dark)] border-b-2 border-ink flex justify-between items-center">
            <span className="text-xs font-black uppercase text-ink">Synthetic Regression Fixture Samples</span>
            <span className="text-[10px] font-mono font-bold text-[var(--muted)]">
              {groundTruthSamples.length} Sample Fixtures
            </span>
          </div>

          <div className="overflow-x-auto max-h-60 overflow-y-auto">
            <table className="w-full text-left text-xs font-mono">
              <thead className="bg-[var(--cream)] border-b-2 border-ink text-ink font-black text-[11px]">
                <tr>
                  <th className="p-2.5">ID</th>
                  <th className="p-2.5">Target URL</th>
                  <th className="p-2.5">Ground Truth</th>
                  <th className="p-2.5">Model Prediction</th>
                  <th className="p-2.5">Score</th>
                  <th className="p-2.5">Latency</th>
                  <th className="p-2.5">Result</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink/10 bg-[var(--cream-light)] text-[11px]">
                {groundTruthSamples.map((s) => (
                  <tr key={s.id} className="hover:bg-[var(--cream)]">
                    <td className="p-2.5 font-bold">#{s.id}</td>
                    <td className="p-2.5 font-bold text-ink max-w-xs truncate">{s.url}</td>
                    <td className="p-2.5">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-black border border-ink ${s.ground_truth === 'MALICIOUS' ? 'bg-[var(--red)] text-white' : 'bg-[var(--green)] text-white'}`}>
                        {s.ground_truth}
                      </span>
                    </td>
                    <td className="p-2.5 font-bold">{s.predicted}</td>
                    <td className="p-2.5 font-black">{s.score}/100</td>
                    <td className="p-2.5 text-[var(--muted)] font-bold">{s.latency_ms} ms</td>
                    <td className="p-2.5 font-black text-[var(--green)]">{s.result} ✓</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
