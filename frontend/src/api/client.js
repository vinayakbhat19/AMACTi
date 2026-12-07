const API_BASE = '/api';

let _inMemoryAuthToken = '';

export function getAuthToken() {
  return _inMemoryAuthToken;
}

export function setAuthToken(token) {
  _inMemoryAuthToken = token && typeof token === 'string' ? token.trim() : '';
}

function buildAuthHeaders(extra = {}) {
  const token = getAuthToken();
  return token ? { ...extra, Authorization: `Bearer ${token}` } : { ...extra };
}

async function throwResponseError(res, fallbackMessage) {
  const data = await res.json().catch(() => ({}));
  const detail = data?.detail ? `${fallbackMessage}: ${data.detail}` : `${fallbackMessage} (HTTP ${res.status})`;
  const err = new Error(detail);
  err.status = res.status;
  throw err;
}

export async function getSystemStatus() {
  const res = await fetch(`${API_BASE}/status`, {
    headers: buildAuthHeaders()
  });
  if (!res.ok) await throwResponseError(res, 'Failed to fetch status');
  return res.json();
}

export async function postInvestigate(url, tags = [], options = {}) {
  const payload = { url, tags, demo_mode: Boolean(options.demoMode) };
  if (options.replayCaseId) {
    payload.replay_case_id = options.replayCaseId;
  }
  const res = await fetch(`${API_BASE}/investigate`, {
    method: 'POST',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
    signal: options.signal
  });
  if (!res.ok) {
    await throwResponseError(res, 'Investigation failed');
  }
  return res.json();
}

export function buildInvestigateWsUrl() {
  if (typeof window === 'undefined') return '';
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  const token = getAuthToken();
  const base = `${proto}//${window.location.host}/ws/investigate`;
  return token ? `${base}?token=${encodeURIComponent(token)}` : base;
}

export function streamInvestigate(url, options = {}) {
  const {
    tags = [],
    demoMode = false,
    replayCaseId = null,
    signal,
    timeoutMs = 60000,
    onEvent,
    onDisconnect,
    onTimeout,
    onError,
  } = options;

  if (typeof WebSocket === 'undefined') {
    return null;
  }

  const wsUrl = buildInvestigateWsUrl();
  const ws = new WebSocket(wsUrl);
  let finished = false;
  let cancelled = false;
  let opened = false;
  let fallbackTriggered = false;
  let timerId = null;

  const cleanup = () => {
    if (timerId) {
      clearTimeout(timerId);
      timerId = null;
    }
    if (signal && onAbort) {
      signal.removeEventListener('abort', onAbort);
    }
  };

  const onAbort = () => {
    cancelled = true;
    cleanup();
    try {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ action: 'cancel' }));
      }
      if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) {
        ws.close();
      }
    } catch {
      // ignore close errors on abort
    }
  };

  if (signal) {
    if (signal.aborted) {
      onAbort();
      return onAbort;
    }
    signal.addEventListener('abort', onAbort);
  }

  if (timeoutMs > 0) {
    timerId = setTimeout(() => {
      if (finished || cancelled) return;
      cancelled = true;
      try {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ action: 'cancel' }));
        }
        ws.close();
      } catch {
        // ignore close errors on timeout
      }
      onTimeout?.('Live investigation WebSocket timed out.');
    }, timeoutMs);
  }

  ws.addEventListener('open', () => {
    if (cancelled) return;
    opened = true;
    const reqMsg = {
      url,
      tags,
      demo_mode: Boolean(demoMode),
    };
    if (replayCaseId) {
      reqMsg.replay_case_id = replayCaseId;
    }
    ws.send(JSON.stringify(reqMsg));
  });

  ws.addEventListener('message', (msgEvent) => {
    if (cancelled) return;
    try {
      const parsed = JSON.parse(msgEvent.data);
      if (parsed?.type === 'COMPLETE' || parsed?.type === 'ERROR') {
        finished = true;
        cleanup();
      }
      onEvent?.(parsed);
    } catch {
      // ignore malformed JSON frames
    }
  });

  ws.addEventListener('error', () => {
    if (cancelled || finished || fallbackTriggered) return;
    fallbackTriggered = true;
    cleanup();
    onError?.(new Error('WebSocket transport error'));
  });

  ws.addEventListener('close', (ev) => {
    cleanup();
    if (finished || cancelled || fallbackTriggered) return;
    if (!opened || ev?.code === 1008) {
      fallbackTriggered = true;
      onError?.(new Error(ev?.code === 1008 ? 'WebSocket unauthorized or rate-limited' : 'WebSocket closed before open'));
      return;
    }
    onDisconnect?.('WebSocket stream closed before investigation completed.');
  });

  return onAbort;
}

export async function getInvestigations(limit = 15) {
  const res = await fetch(`${API_BASE}/investigations?limit=${limit}`, {
    headers: buildAuthHeaders()
  });
  if (!res.ok) throw new Error('Failed to fetch past investigations');
  return res.json();
}

export async function getInvestigationById(id, options = {}) {
  const res = await fetch(`${API_BASE}/investigations/${id}`, {
    headers: buildAuthHeaders(),
    signal: options.signal
  });
  if (!res.ok) await throwResponseError(res, 'Failed to fetch investigation');
  return res.json();
}

export async function getInvestigationTrace(id, options = {}) {
  const res = await fetch(`${API_BASE}/investigations/${id}/trace`, {
    headers: buildAuthHeaders(),
    signal: options.signal
  });
  if (!res.ok) await throwResponseError(res, 'Failed to fetch investigation trace');
  return res.json();
}

export async function listTraces(options = {}) {
  const params = new URLSearchParams();
  if (options.limit) params.set('limit', String(options.limit));
  if (options.replayCaseId) params.set('replay_case_id', options.replayCaseId);
  const qs = params.toString() ? `?${params.toString()}` : '';
  const res = await fetch(`${API_BASE}/traces${qs}`, {
    headers: buildAuthHeaders(),
    signal: options.signal
  });
  if (!res.ok) await throwResponseError(res, 'Failed to list investigation traces');
  return res.json();
}

export async function getReplayCases() {
  const res = await fetch(`${API_BASE}/replays/cases`, {
    headers: buildAuthHeaders()
  });
  if (!res.ok) await throwResponseError(res, 'Failed to load replay cases');
  return res.json();
}

export async function getObservabilityLinks(correlationId = '') {
  const qs = correlationId ? `?correlation_id=${encodeURIComponent(correlationId)}` : '';
  const res = await fetch(`${API_BASE}/observability/links${qs}`, {
    headers: buildAuthHeaders()
  });
  if (!res.ok) return { prometheus_enabled: false, langfuse_enabled: false, langfuse_trace_url: null, grafana_dashboard_url: null };
  return res.json();
}

export async function submitAnalystFeedback(investigationId, actualVerdict, notes, isFalsePositive = false) {
  const res = await fetch(`${API_BASE}/feedback`, {
    method: 'POST',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({
      investigation_id: investigationId,
      actual_verdict: actualVerdict,
      analyst_notes: notes,
      is_false_positive: isFalsePositive
    })
  });
  if (!res.ok) throw new Error('Failed to submit feedback');
  return res.json();
}

export async function getBenchmarkDataset() {
  const res = await fetch(`${API_BASE}/dataset`, {
    headers: buildAuthHeaders()
  });
  if (!res.ok) throw new Error('Failed to fetch dataset');
  return res.json();
}

export async function getGatewayMetrics() {
  const res = await fetch(`${API_BASE}/gateway/metrics`, {
    headers: buildAuthHeaders()
  });
  if (!res.ok) await throwResponseError(res, 'Failed to fetch gateway metrics');
  return res.json();
}

export async function switchGatewayMode(mode) {
  const res = await fetch(`${API_BASE}/gateway/switch`, {
    method: 'POST',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ mode })
  });
  if (!res.ok) await throwResponseError(res, 'Failed to switch gateway mode');
  return res.json();
}

export async function getOllamaModels() {
  const res = await fetch(`${API_BASE}/gateway/ollama/models`, {
    headers: buildAuthHeaders()
  });
  if (!res.ok) await throwResponseError(res, 'Failed to fetch Ollama models');
  return res.json();
}

export async function saveGeminiKey(apiKey) {
  const res = await fetch(`${API_BASE}/gateway/gemini/key`, {
    method: 'POST',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ api_key: apiKey })
  });
  if (!res.ok) await throwResponseError(res, 'Failed to save Gemini API key');
  return res.json();
}

export async function verifyUrlTools(url, domain = '') {
  const res = await fetch(`${API_BASE}/gateway/tool-verify`, {
    method: 'POST',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ url, domain })
  });
  if (!res.ok) await throwResponseError(res, 'Failed to execute tool verification');
  return res.json();
}

