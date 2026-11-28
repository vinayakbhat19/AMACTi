const API_BASE = '/api';

export async function getSystemStatus() {
  const res = await fetch(`${API_BASE}/status`);
  if (!res.ok) throw new Error('Failed to fetch status');
  return res.json();
}

export async function postInvestigate(url, tags = []) {
  const res = await fetch(`${API_BASE}/investigate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url, tags })
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || 'Investigation failed');
  }
  return res.json();
}

export async function getInvestigations(limit = 15) {
  const res = await fetch(`${API_BASE}/investigations?limit=${limit}`);
  if (!res.ok) throw new Error('Failed to fetch past investigations');
  return res.json();
}

export async function getInvestigationById(id) {
  const res = await fetch(`${API_BASE}/investigations/${id}`);
  if (!res.ok) throw new Error('Failed to fetch investigation');
  return res.json();
}

export async function submitAnalystFeedback(investigationId, actualVerdict, notes, isFalsePositive = false) {
  const res = await fetch(`${API_BASE}/feedback`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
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
  const res = await fetch(`${API_BASE}/dataset`);
  if (!res.ok) throw new Error('Failed to fetch dataset');
  return res.json();
}

export async function getGatewayMetrics() {
  const res = await fetch(`${API_BASE}/gateway/metrics`);
  if (!res.ok) throw new Error('Failed to fetch gateway metrics');
  return res.json();
}

export async function switchGatewayMode(mode) {
  const res = await fetch(`${API_BASE}/gateway/switch`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ mode })
  });
  if (!res.ok) throw new Error('Failed to switch gateway mode');
  return res.json();
}

export async function getOllamaModels() {
  const res = await fetch(`${API_BASE}/gateway/ollama/models`);
  if (!res.ok) throw new Error('Failed to fetch Ollama models');
  return res.json();
}

export async function saveGeminiKey(apiKey) {
  const res = await fetch(`${API_BASE}/gateway/gemini/key`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ api_key: apiKey })
  });
  if (!res.ok) throw new Error('Failed to save Gemini API key');
  return res.json();
}

export async function verifyUrlTools(url, domain = '') {
  const res = await fetch(`${API_BASE}/gateway/tool-verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url, domain })
  });
  if (!res.ok) throw new Error('Failed to execute tool verification');
  return res.json();
}

