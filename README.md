# AMACTI: Automated Multi-Agent Cyber Threat Intelligence Prototype

> **Academic / Engineering Prototype — AI & Cybersecurity Triage**  
> *An asynchronous FastAPI multi-agent pipeline and React 3D virtual SOC office interface that inspects submitted URLs/domains using lexical analysis, socket/TLS probes, optional VirusTotal/Playwright/LLM enrichment, rule-based risk synthesis, and STIX 2.1 export.*

---

## Key Capabilities & Runtime Architecture Status

1. **Async Multi-Wave Orchestrator (`backend/app/orchestrator/graph.py`)**  
   Executes a bounded-concurrency Python `asyncio` pipeline (`MAX_CONCURRENT_WORKERS=4`, `TOOL_TIMEOUT_SECONDS=10s`, `INVESTIGATION_TIMEOUT_SECONDS=45s`): Stage 1 parallel collectors (`asyncio.gather` across URL, Domain, Reputation, DNS/TLS, Threat Intel, and Visual Browser pipeline) -> Stage 2 upstream-dependent enrichment (`EpisodicMemory`, single primary advisory `ModelGateway` call, `DebateVerification` reusing primary synthesis) -> Stage 3 deterministic `RiskAnalysisAgent` preserving partial/timed-out evidence safely.
   - *Implementation note*: While `langchain`, `langchain-core`, `langgraph`-adjacent patterns, and `backend/app/mcp/` exist as auxiliary modules, the active runtime investigation path uses the direct `asyncio` orchestrator rather than a LangGraph runtime graph or autonomous external MCP probing.
2. **Real Versioned WebSocket Execution Stream (`backend/app/services/stream_events.py`)**  
   Streams sanitized `schema_version = "3.0"` events (`investigation_started`, `agent_started`, `tool_started`, `tool_completed`/`tool_failed`, `evidence_collected`, `score_updated`, `report_completed`, `persistence_failed`, `investigation_cancelled`, `investigation_timed_out`) over `/ws/investigate` directly into the React dashboard (`streamReducer.js`, `LiveStreamPanel.jsx`, `VisualPreview.jsx`), with clean REST fallback (`POST /api/investigate`).
3. **Evidence Provenance, Recomputable Scoring & `Insufficient Evidence` Gating**  
   Every finding carries `evidence_id`, `agent_id`, `source`, `source_ref`, `collected_at`, `status` (`completed`/`partial`/`timed_out`/`failed`), concise `AgentSummary`, and provenance (`Observed`, `Inferred`, `Simulated`, `Unavailable`). `ScoreExplanation` exposes `base_score + sum(delta_points)` -> cap/round -> verdict thresholds (`BENIGN`, `SUSPICIOUS`, `MALICIOUS`, `INSUFFICIENT_EVIDENCE`) with contradictory-signal and 3-bucket attribution (`affected_score`, `context_only`, `no_effect`). `ModelGateway` explicitly records `status`, `failure_reason`, `fallback_outcome`, and `affects_verdict = False`.
4. **Controlled Evidence-Only Visual Inspector & Isolated Worker (`backend/app/services/browser_worker.py`)**  
   Live external Playwright capture is **disabled by default** (`ENABLE_PLAYWRIGHT=false`, `PLAYWRIGHT_ISOLATED_SANDBOX_ENABLED=false`) and gated by outbound IP/DNS SSRF filtering (`validate_outbound_browser_target`) and isolated subprocess execution (`browser_worker.py` with secret-stripped env + CPU/timeout caps). `VisualPreview` displays server-captured PNGs, explicitly labeled replay/fixture frames, or `"Capture unavailable"` alongside capture time, status, and linked `evidence_id`—never live iframes or clickable submitted URLs.
5. **Security Controls, STIX 2.1 Validation & TAXII 2.1 Scoping**  
   REST & WebSocket paths enforce fail-closed Bearer authentication (`AMACTI_API_TOKEN`, `AMACTI_ADMIN_TOKEN`, `AMACTI_AUTH_TOKENS`), per-caller investigation/report ownership checks, sliding-window per-principal rate limits (`RATE_LIMIT_INVESTIGATE_PER_MIN`), admin-only gateway controls with memory-only key updates (no `.env` writes) and cross-tenant log redaction, STIX pattern literal escaping + `validate_stix_bundle()`, and TAXII 2.1 scoping excluding simulated `demo_mode` scans.

---

## System Architecture (Executable Runtime)

```text
┌────────────────────────────────────────────────────────────────────────┐
│                     React 18 + Vite Dashboard (UI)                     │
│  WebSocket /ws/investigate (schema v3.0) + REST /api/investigate       │
│  Stream-driven 3D SOC Office • VisualPreview • Score Attribution       │
└───────────────────────────────────┬────────────────────────────────────┘
                                    │ Auth (Bearer) • WS v3.0 / HTTP
┌───────────────────────────────────▼────────────────────────────────────┐
│                           FastAPI API Layer                             │
│  /api/investigate, /api/investigations, /api/feedback, /api/taxii2/... │
│  /health/live • /health/ready • Admin Gateway Controls • Rate Limits   │
└───────────────────────────────────┬────────────────────────────────────┘
                                    │
┌───────────────────────────────────▼────────────────────────────────────┐
│         Bounded Async InvestigationOrchestrator (limit=4, 45s)         │
│                                                                        │
│   Stage 1: Parallel Collectors (10s per-tool deadline, semaphore=4)    │
│   ├── [UrlAnalysisAgent]      Observed lexical/entropy + keyword rules │
│   ├── [DomainIntelAgent]      Observed DNS check + squatting heuristic │
│   ├── [ReputationAgent]       Observed VirusTotal (when key set) / N/A │
│   ├── [DnsInfrastructureAgent] Observed socket DNS/ports/TLS; ASN=N/A  │
│   ├── [ThreatIntelAgent]      Inferred URL-keyword -> MITRE mapping    │
│   └── [VisualPipeline]        Isolated worker / replay / disabled -> VLM│
│                                                                        │
│   Stage 2: Dependent Enrichment & Single Primary Model Synthesis       │
│   ├── [EpisodicMemoryAgent]   Unavailable unless Neo4j or demo_mode    │
│   ├── [ModelGateway]          1 primary advisory call (affects_verdict=False)│
│   └── [DebateVerificationAgent] Reuses primary synthesis / demo/Unavail│
│                                                                        │
│   Stage 3: Rule-Based Synthesis                                         │
│   └── [RiskAnalysisAgent]     ScoreExplanation + 5-channel sufficiency │
└───────────────────────────────────┬────────────────────────────────────┘
                                    │
┌───────────────────────────────────▼────────────────────────────────────┐
│                          Persistence Layer                             │
│   SQLite default (amacti.db, 15-scan retention) + India-CTI JSON seed  │
│   (Optional PostgreSQL & Neo4j in docker-compose.yml; not auto-started)│
└────────────────────────────────────────────────────────────────────────┘
```

---

## Agent & Runtime Provenance Summary

| Agent / Module | Runtime Mechanism | Live Provenance |
|---|---|---|
| **UrlAnalysisAgent** | Shannon entropy, URL/path length, TLD, IP check, keyword rules | `Observed` (lexical) / `Inferred` (keywords) |
| **DomainIntelAgent** | `socket.getaddrinfo` + Levenshtein/compound brand heuristic (no live WHOIS client) | `Observed` (DNS) / `Inferred` (squatting) / `Unavailable` (WHOIS) |
| **ReputationAgent** | VirusTotal v3 API when `VIRUSTOTAL_API_KEY` is set; otherwise `UNAVAILABLE` (no AbuseIPDB/Safe Browsing) | `Observed` (VT) or `Unavailable` |
| **DnsInfrastructureAgent** | Real `socket.getaddrinfo`, TCP ports `80`/`443`, TLS socket check (no ASN/MX/TTL/NS lookup) | `Observed` (DNS/TCP/TLS) / `Unavailable` (ASN/MX/TTL) |
| **ThreatIntelAgent** | Heuristic URL keyword mapping to MITRE ATT&CK entries | `Inferred` (no live actor attribution feed) |
| **EpisodicMemoryAgent** | Current-scan structural node list; Neo4j recall unavailable unless wired (`demo_mode` enables synthetic graph) | `Unavailable` (live) / `Simulated` (demo) |
| **VisualAnalysisAgent** | Playwright Chromium capture/DOM inspection + optional Gemini Vision | `Observed` (capture/DOM) / `Inferred` (Gemini) / `Unavailable` |
| **DebateVerificationAgent** | Deterministic Prosecutor/Defender/Arbiter template output | `Simulated` |
| **RiskAnalysisAgent** | Rule-based weighted matrix + 5-channel sufficiency gate (`INSUFFICIENT_EVIDENCE` fallback). Does **not** call `ml/model.py` or `ModelGateway`. | `Inferred` (rules) / `Observed` (sensor coverage) |

---

## Synthetic Regression Check (`ml/train.py`)

`backend/app/ml/train.py` runs an offline **synthetic fixture regression check** against `backend/data/india_cti_dataset.json` (**2,500** synthetically generated URL records: `1,250` `train` and `1,250` `test` across `BANKING`, `UPI`, `GOVT`, `TELECOM`, and `ECOMMERCE_LOGISTICS`).

- **Why it prints 100.00%**: `build_mock_evidence_for_sample()` derives ~20 of the 24 mock feature values directly from each record's ground-truth `label`, and evaluates the fixed linear formula in [`backend/app/ml/model.py`](file:///Users/vinayakbhat/Documents/DOCS/ams/backend/app/ml/model.py) (which has no `.fit()` training step).
- **What it establishes**: Only that the synthetic fixture pipeline and `extract_features_from_evidence` / `predict_risk` interface execute deterministically without regressions. It does **not** measure real-world phishing detection and does **not** exercise the runtime `RiskAnalysisAgent` verdict path.

```bash
# Run synthetic fixture regression check across all synthetic categories
./venv/bin/python backend/app/ml/train.py

# Filter synthetic regression fixtures by category
./venv/bin/python backend/app/ml/train.py --domain BANKING
```

### Independent Offline Evaluation & Benchmarks (Phases 4 & 6)

```bash
# Run independent dated, apex-domain-split offline replay evaluation suite
./venv/bin/python -m backend.app.benchmarks.offline_eval_suite

# Run deterministic sequential vs concurrent worker overlap & latency benchmark
./venv/bin/python -m backend.app.benchmarks.concurrency_eval
```

Evaluates the real `InvestigationOrchestrator` + 9 runtime agents + `RiskAnalysisAgent` against `backend/data/offline_replay_eval_v1.json` (`dev`/`eval` split by domain, campaign, and timestamp with zero label leakage), checking retrieval coverage, schema/freshness/dedup, answer citations/math, verdict precision/recall/lookalike FPR/`INSUFFICIENT_EVIDENCE`, duplicate/timeout workflow invariants, and baseline vs candidate advisory profiles.

---

## Tech Stack (Actual vs. Optional)

- **Backend**: FastAPI, Uvicorn, Pydantic v2, SQLAlchemy ORM (SQLite `amacti.db` default + explicit versioned `backend/app/migrations.py`), Python `asyncio`, `httpx`, `playwright`, `pillow` (`backend/requirements.txt` & pinned lockfile `backend/requirements.lock`)
- **Frontend**: React 18, Vite, Tailwind CSS, Three.js, Motion, Lucide React
- **Optional / Partial Integrations**: `langchain` / `langchain-google-genai` / `langchain-openai` / `mcp` (`gemini` & local `ollama` used optionally for advisory synthesis; PostgreSQL & Neo4j defined in `docker-compose.yml` for multi-user deployment, not auto-started by `start.sh`)
- **CTI Format**: Validated STIX 2.1 (`validate_stix_bundle`) & TAXII 2.1 envelope responses

---

## Quick Start, Health Probes, Restore & Rollback

### 1. Local Setup & Launch
```bash
# Optional explicit DB migration check
./venv/bin/python -m backend.app.migrations
./venv/bin/python -m backend.app.migrations --check

# Launch local UI + API
./start.sh
```
Endpoints:
- **Web Dashboard**: http://localhost:3000
- **Interactive Swagger API Docs**: http://localhost:8000/docs
- **Liveness / Readiness / Health**: http://localhost:8000/health/live, http://localhost:8000/health/ready, http://localhost:8000/health

### 2. Container Build & Staging Smoke Check
```bash
docker build -t amacti:local .
curl -fsS http://127.0.0.1:8000/health/live
curl -fsS http://127.0.0.1:8000/health/ready
```

### 3. Backup, Restore & Rollback
- **SQLite Backup**: Copy `amacti.db` while idle (`cp amacti.db amacti.db.bak`).
- **Restore**: Stop server, restore backup (`cp amacti.db.bak amacti.db`), re-run `./venv/bin/python -m backend.app.migrations --check`, and restart `./start.sh`.
- **Rollback**: Check out prior release tag (`git checkout <tag>`), reinstall locked deps (`pip install -r backend/requirements.lock && npm ci`), restore pre-upgrade `amacti.db.bak`, and verify `/health/ready`.

### 4. Offline Unit, Evaluation & API Tests (Isolated DB)
```bash
# Run offline unit, ML/eval, and local API tests without hitting live URLs or external targets
DATABASE_URL=sqlite:////tmp/amacti_test.db ./venv/bin/pytest \
  backend/tests/test_agents.py backend/tests/test_ml.py backend/tests/test_api.py \
  -k "not test_investigate_and_feedback" -v
```
*(Integration tests `test_investigate_and_feedback`, `test_arbitrary_urls.py`, `test_mcp_and_vision.py`, and `test_orchestrator.py` exercise external network targets.)*

---

## REST & WebSocket Endpoints

- `POST /api/investigate`: Submit a bounded URL (`<= 2048` chars, `demo_mode: false` default) under per-user rate limit & Bearer auth.
- `WebSocket /ws/investigate`: Authenticated live stream (`schema_version 3.0`, active React UI default with cancellation & REST fallback).
- `GET /api/investigations` & `GET /api/investigations/{id}`: Owner-scoped investigation history & reports (up to 15 retained).
- `GET /api/investigations/{id}/stix`: Owner-scoped validated STIX 2.1 JSON bundle download.
- `POST /api/feedback`: Owner-scoped analyst feedback annotation.
- `GET /api/status`: Owner-scoped system status & investigation count.
- `GET /api/dataset`: Browse seeded `IndiaCtiDatasetDB` synthetic samples.
- `GET /api/taxii2/collections` & `GET /api/taxii2/collections/{id}/objects`: Owner-scoped TAXII 2.1 feed (excludes `demo_mode` records).
- `POST /api/gateway/switch`, `GET /api/gateway/ollama/models`, `POST /api/gateway/gemini/key`, `POST /api/gateway/tool-verify`: Admin-only gateway controls (memory-only keys, zero `.env` writes).
- `GET /health`, `GET /health/live`, `GET /health/ready`: Legacy health, liveness, and DB+migration readiness probes.
