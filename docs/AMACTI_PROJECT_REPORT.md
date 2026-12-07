# AMACTi — Autonomous Multi-Agent Cyber Threat Intelligence
## Complete Project Report

**Repository:** `https://github.com/vinayakbhat19/AMACTi.git`  
**Version:** `1.0.0`  
**Date:** December 7, 2026  

---

## 1. Problem Statement & What AMACTi Solves

Traditional URL and phishing scanners suffer from three operational gaps:
1. **Opaque "black-box" verdicts**: Analysts receive a single score or label without knowing which check ran, which external tool timed out or was blocked, or how individual evidence contributed to the verdict.
2. **Unsafe or brittle LLM coupling**: Letting an LLM directly decide verdicts creates hallucinated convictions, uncalibrated confidence scores, and silent failures when API keys are missing or rate-limited.
3. **Weak credential and live-browser isolation**: Unsandboxed browser captures or unredacted error paths can leak API keys, bearer tokens, or sensitive URL parameters into logs, traces, WebSocket streams, and telemetry exports.

**AMACTi** solves this by combining:
- A **deterministic, evidence-gated multi-agent pipeline** (`RiskAnalysisAgent` / `SCORE_MATRIX_V1`) that remains authoritative even when LLMs or external feeds are unavailable.
- **Advisory-only LLM synthesis** via a Model Gateway supporting **Google Gemini (`gemini-2.5-flash`)**, **Local Ollama (`llama3.1:8b`)**, and **OpenRouter**, strictly isolated from overriding the deterministic verdict (`affects_verdict = False`).
- **Full end-to-end observability** from submitted URL to final verdict: structured execution traces (`InvestigationTrace`), live WebSocket streaming (`v3.0`), an interactive React **Investigation Trace** page, **Prometheus** metrics, **Grafana** dashboards, and **Langfuse** trace exports.
- **Fail-closed security & redaction** separating analyst and admin tokens, keeping admin/session tokens in memory on the frontend, and scrubbing secret patterns (`AIza...`, `sk-...`, `Bearer ...`, active tokens/keys) across traces, WebSocket events, gateway logs, and exports.

---

## 2. Tech Stack

### Backend & Orchestration
- **Framework**: Python 3.12, FastAPI `0.165.0`, Uvicorn `0.54.0`, Pydantic `2.14.4`, Pydantic Settings `2.16.3`
- **Persistence & Migrations**: SQLAlchemy `2.1.9` with SQLite (`amacti.db`) / PostgreSQL (`postgres:15-alpine`), explicit versioned schema migrations (`backend/app/migrations.py`), Neo4j `5-community` (optional episodic threat graph)
- **Async & Networking**: `asyncio` parallel worker pool (`MAX_CONCURRENT_WORKERS=4`), `httpx 0.28.1`, `websockets 17.4`
- **Browser Isolation**: Playwright `1.65.2` executed in an isolated worker subprocess (`PLAYWRIGHT_ISOLATED_WORKER_SUBPROCESS=true`) with sanitized environment (`build_sanitized_worker_env`) and pre-launch `DNS_NXDOMAIN` guardrail
- **AI / Model Gateway**: `langchain 1.5.2`, `langchain-core 1.8.4`, `langchain-google-genai 4.5.2` (`gemini-2.5-flash`), `langchain-openai 1.8.5`, local **Ollama** (`llama3.1:8b` @ `http://127.0.0.1:11434/v1`), OpenRouter API
- **Threat Intelligence Exchange**: STIX 2.1 bundle generation (`backend/app/services/stix_service.py`) and TAXII 2.1 collection endpoints

### Frontend & Visualization
- **UI Framework**: React `18.3.1`, Vite `5.4.10`, Tailwind CSS `3.4.14`
- **3D & Motion**: Three.js `0.187.0` (`IsometricOfficeCanvas.jsx`), GSAP `3.15.1`, Motion `14.14.0`, Lucide Icons `0.453.0`
- **Trace & Diagnostics**: `InvestigationTraceView.jsx` (live + historical reload, waterfall, evidence/handoff inspector, verdict drill-down, run comparison), `ModelGatewayPanel.jsx`, `ThreatReportView.jsx`

### Observability & Infrastructure
- **Metrics & Dashboards**: Prometheus (`/metrics` text exposition + `prom/prometheus:latest` on `:9090`), Grafana (`grafana/grafana:latest` on `:3001`, auto-provisioned `observability/grafana/amacti_dashboard.json`)
- **LLM & Agent Tracing**: Self-hosted Langfuse (`langfuse/langfuse:2` on `:3002`, backed by PostgreSQL `:5432`) via `export_trace_to_langfuse`
- **Testing**: `pytest 9.2.0`, `pytest-asyncio 1.5.0`

---

## 3. Architecture & What We Built

### A. Multi-Agent Investigation Pipeline (`backend/app/orchestrator/graph.py`)
1. **Stage 1 — Parallel Collectors** (`asyncio.gather` bounded by semaphore):
   - `url_analysis` (`url_lexical_analyzer`): Local lexical entropy, suspicious TLDs, brand/lure tokens.
   - `domain_intel` (`typosquat_levenshtein`, `dns_delegation_check`, `rdap_domain_lookup`): Typosquatting detection, DNS delegation, live RDAP registration lookup (or `policy=block` when disabled/replay).
   - `dns_infra` (`socket_dns_lookup`, `socket_tcp_ports`, `socket_tls_handshake`): Live socket DNS resolution, TCP port probing, and TLS certificate verification (or replay snapshot).
   - `reputation` (`virustotal_url_lookup` / `virustotal_reputation_feed`): External VirusTotal lookup (or replay snapshot / `policy=block` when key unset).
   - `threat_intel` (`mitre_heuristic_mapper`): MITRE ATT&CK heuristic mapping.
   - `visual_analysis` (`playwright_browser_capture`, `playwright_chromium_dom`): Guardrail-gated isolated Chromium capture and DOM inspection; skipped/blocked cleanly on `DNS_NXDOMAIN`.
2. **Stage 2 — Enrichment & Advisory**:
   - `episodic_memory` (`neo4j_episodic_graph`): Historical campaign correlation.
   - `debate_verification` (`adversarial_debate_llm`): Prosecutor vs. Defender synthesis.
   - `ModelGatewayService.analyze_threat`: Single advisory gateway (`gemini` -> `local_llm` fallback -> `unavailable` unless `demo_mode`), recording `selected_provider`, `actual_provider`, `model_id`, `dispatched`, `response_status`, `latency_ms`, `usage`, `cost_usd`/`cost_known`, and `ttft_measured`.
3. **Stage 3 — Deterministic Scoring & Persistence**:
   - `risk_analysis` (`RiskAnalysisAgent` / `SCORE_MATRIX_V1`): Evidence-sufficiency gate (`SUFFICIENT` / `PARTIAL` / `INSUFFICIENT`), contradiction detection, and per-contribution score attribution linked to `supporting_evidence_ids`.
   - `save_investigation_report` & `save_trace_record`: Persists both report and full `InvestigationTrace` to SQLite/PostgreSQL with owner scoping (`owner_id`).

### B. Tracing, Tracking & Guardrails
- **Span & ID Hierarchy**: Every investigation receives a `correlation_id` (`corr-<investigation_id>`), root span (`span:<id>:root`), per-agent span (`span:<id>:agent:<agent_id>`), and per-tool ID (`tool:<id>:<agent_id>:<idx>:<hex>`).
- **Tool Execution Classification (`execution_kind`)**: Every tool call records whether it ran as `local`, `external`, `replay`, `cache`, `skip`, `block`, or `timeout` at the check/dispatch site.
- **Guardrail Decisions (`GuardrailDecisionTrace`)**: Records policy name, version, requested action, `allow` / `block` / `review` outcome, reason code (e.g., `DNS_NXDOMAIN`, `SANDBOX_FLAGS_ENABLED`, `ADVISORY_ISOLATED_FROM_VERDICT`, `SUFFICIENT_EVIDENCE_ALLOWED`), and whether the action was dispatched.
- **Agent Handoffs (`AgentHandoffTrace`)**: Tracks producer -> consumer evidence IDs, shared state keys, and downstream usage.

### C. Security & Credential Hardening
- **RBAC Boundary (`backend/app/auth.py`)**: Constant-time token validation (`hmac.compare_digest`), separate `AMACTI_API_TOKEN` (`analyst`) and `AMACTI_ADMIN_TOKEN` (`admin`), and `require_admin_user` (`403 Forbidden`) on `/api/gateway/gemini/key`, `/api/gateway/switch`, `/api/gateway/ollama/models`, and `/api/gateway/tool-verify`.
- **Frontend Secret Hygiene (`frontend/src/api/client.js`, `App.jsx`, `ModelGatewayPanel.jsx`)**:
  - Auth/admin tokens are held strictly in module-scoped memory (`_inMemoryAuthToken`), never in `sessionStorage` or `localStorage`.
  - Sign-in and Gemini key fields are masked (`type="password"`) and cleared immediately on submit.
  - Status distinguishes `"Not Configured"`, `"Configured (Unverified)"`, and `"Configured · Live Verified"`.
- **Error-Path Redaction (`backend/app/services/redaction.py`)**: Scrubs `AIza...`, `sk-...`, `Bearer ...`, query/key secrets, and active configured credentials from free-text errors, `TraceCollector`, WebSocket `build_stream_event`, gateway logs, and Langfuse exports.

---

## 4. Benchmarks, Live Tool Calls & Verification Results

### A. Automated Test Suite & Frontend Build (Post-Final-Edit)
- **Security, Mocked Gemini & Trace Proving Suite** (`backend/tests/test_security_and_proving.py` + `backend/tests/test_traces.py`):
  - **8 passed** (0 failures): verifies admin `403` isolation, mocked `ChatGoogleGenerativeAI` dispatch & zero-call guards when unconfigured/heuristic, `execution_kind` provenance (`local`, `replay`, `block`, `skip`, `timeout`), trace ownership & reload, cost/TTFT honesty, and fake-secret redaction across error paths, WS events, and Langfuse batches.
- **Frontend Production Build** (`cd frontend && npm run build`):
  - **Succeeded** (`vite build`, 2016 modules transformed).

### B. Offline Replay Evaluation Suite (10 Vetted Cases via `POST /api/investigate`)
- **Verdict Accuracy**: **10 / 10 (100%)** matched expected ground-truth verdicts in `backend/data/offline_replay_eval_v1.json`:
  - `6 / 6` `MALICIOUS` (`replay-dev-01`: 82, `replay-eval-01`: 82, `replay-eval-02`: 82, `replay-eval-03`: 70, `replay-eval-04`: 82, `replay-eval-12`: 79)
  - `3 / 3` `BENIGN` (`replay-dev-02`: 4, `replay-dev-03`: 4, `replay-eval-05`: 4)
  - `1 / 1` `INSUFFICIENT_EVIDENCE` (`replay-dev-04`: 65)
- **Known Scoring Caveat**: In `replay-eval-12`, the `0.06s` simulated timeout on `dns_infra` caused `RiskAnalysisAgent` to default `dns_resolvable` to `False`, emitting a false `NXDOMAIN` contradiction despite `domain_intel` observing `resolvable=True`.

### C. Real-Time Live Verification (Live Internet + Isolated Playwright + Gemini + Ollama)
1. **Live Gemini `gemini-2.5-flash` + All 6 External Tools (`https://example.com`)**:
   - Verdict: `BENIGN` (`6/100`) · Trace ID: `8146efc9-0ae5-4c2a-8cf7-93f9fcdff1d8`
   - Advisory: `actual_provider="gemini"`, `model_id="Google Gemini (gemini-2.5-flash)"`, `status="completed"`, `dispatched=True`, `response_status="ok"`, `latency_ms=8919.62`, `usage={"prompt_tokens": 508, "completion_tokens": 115, "total_tokens": 623}`
   - External tools executed (`6`): `dns_delegation_check` (`60.07 ms`), `socket_dns_lookup` (`0.66 ms`), `socket_tcp_ports` (`1184.08 ms`), `socket_tls_handshake` (`764.0 ms`), `rdap_domain_lookup` (`3401.99 ms`), `playwright_browser_capture` (`2608.01 ms`).
2. **Live Local Ollama Fallback (`llama3.1:8b`) (`https://example.com`)**:
   - Trace ID: `867a9b54-3f24-4c36-a57f-a7cc66c6ae2d` · `actual_provider="local_llm"`, `model_id="Local LLM (llama3.1:8b)"`, `dispatched=True`, `response_status="ok"`, `latency_ms=8295.34`, `total_tokens=489`.
3. **Live Controlled NXDOMAIN Guardrail Verification**:
   - `https://nonexistent-amacti-test-99999.invalid/login` → `INSUFFICIENT_EVIDENCE` (`59/100`), Playwright blocked pre-launch by `outbound_browser_target_guardrail` (`DNS_NXDOMAIN`).
   - `http://paytm-kyc-test-nonexistent.invalid/verify` → `MALICIOUS` (`89/100`), Playwright blocked pre-launch (`DNS_NXDOMAIN`), static phishing lure convicted.

---

## 5. Observability Stack & Endpoints

| Component | Endpoint / URL | Purpose |
| :--- | :--- | :--- |
| **AMACTi Frontend** | `http://localhost:3000` | 3D Office, Report View, Model Gateway, History |
| **Investigation Trace Page** | `http://localhost:3000/?view=trace` | Live/historical span waterfall, evidence/handoffs, compare |
| **FastAPI Backend & Docs** | `http://localhost:8000/docs` | Authenticated REST + WebSocket (`/ws/investigate`) |
| **Prometheus Metrics** | `http://localhost:8000/metrics` | Bounded-label investigation, agent, tool, guardrail, export metrics |
| **Prometheus UI** | `http://localhost:9090` | Scrapes `host.docker.internal:8000/metrics` every `15s` |
| **Grafana Dashboard** | `http://localhost:3001/d/amacti-obs-v1/amacti-investigation-agent-observability` | Latency p50/p95, tool errors/timeouts, guardrails, sufficiency |
| **Langfuse (Self-Hosted)** | `http://localhost:3002` | Correlated investigation, agent, tool, guardrail, & LLM spans |
| **Neo4j Browser** | `http://localhost:7474` (`bolt://localhost:7687`) | Episodic threat graph (`neo4j` / `amacti123`) |

---

## 6. Architecture, Workflow, State, Sequence & Data Diagrams

### 6.1 High-Level System Architecture

```mermaid
flowchart TB
  User["Analyst / Admin Browser"] -->|"REST + WebSocket (Bearer / In-Memory Token)"| UI["React 18 + Vite Dashboard (:3000)"]
  UI -->|"/api/* + /ws/investigate"| API["FastAPI Backend (:8000)"]

  subgraph Orchestration["Asyncio Multi-Agent Orchestrator"]
    Stage1["Stage 1: Parallel Collectors (url, domain, dns, reputation, threat_intel, visual)"]
    Stage2["Stage 2: Enrichment & Advisory (episodic_memory, debate, ModelGateway)"]
    Stage3["Stage 3: Deterministic Scorer (RiskAnalysisAgent / SCORE_MATRIX_V1)"]
    Stage1 --> Stage2 --> Stage3
  end

  API --> Orchestration
  Stage1 -->|"Isolated Subprocess"| PW["Playwright Chromium Worker"]
  Stage1 -->|"Live Network / Replay"| ExtNet["DNS / TCP / TLS / RDAP / VirusTotal"]
  Stage2 -->|"Primary Advisory"| Gemini["Google Gemini (gemini-2.5-flash)"]
  Stage2 -->|"Fallback Advisory"| Ollama["Local Ollama (llama3.1:8b)"]
  Stage2 -->|"Optional Graph"| Neo4j["Neo4j 5 (:7687)"]

  Stage3 -->|"Persist Report + Trace"| DB["SQLite (amacti.db) / PostgreSQL (:5432)"]
  API -->|"/metrics"| Prom["Prometheus (:9090)"] --> Graf["Grafana (:3001)"]
  Stage3 -->|"Batch Span Export"| LF["Langfuse (:3002)"]
```

### 6.2 Multi-Agent Investigation & Guardrail Workflow

```mermaid
flowchart LR
  Input["Submitted URL / Replay Case"] --> Init["Create TraceCollector (correlation_id + root span)"]
  Init --> S1["Stage 1 Parallel Collectors"]

  subgraph S1["Stage 1 Parallel Collectors"]
    A1["url_analysis (local)"]
    A2["domain_intel (typosquat + DNS + RDAP)"]
    A3["dns_infra (DNS + TCP + TLS)"]
    A4["reputation (VirusTotal / replay)"]
    A5["threat_intel (MITRE mapper)"]
    A6["visual_analysis (Playwright gate)"]
  end

  A3 -->|"DNS_NXDOMAIN?"| G1{"outbound_browser_target_guardrail"}
  G1 -->|"Block (dispatched=false)"| SkipPW["Skip Playwright Capture"]
  G1 -->|"Allow (dispatched=true)"| RunPW["Isolated Chromium Capture"]

  S1 --> H1["Agent Handoffs (evidence_ids)"]
  H1 --> S2["Stage 2 Enrichment"]

  subgraph S2["Stage 2 Enrichment & Advisory"]
    E1["episodic_memory (Neo4j)"]
    E2["debate_verification"]
    GW["ModelGateway (Gemini -> Ollama -> Unavailable)"]
  end

  GW --> G2["advisory_verdict_isolation_guardrail (affects_verdict=false)"]
  S2 --> S3["Stage 3 Deterministic Scoring"]
  G2 --> S3
  S3 --> G3{"verdict_evidence_sufficiency_gate"}
  G3 -->|"Insufficient"| OutInsuff["INSUFFICIENT_EVIDENCE"]
  G3 -->|"Sufficient / Partial"| OutVerdict["BENIGN / SUSPICIOUS / MALICIOUS"]
```

### 6.3 Investigation & Tool Execution State Diagram

```mermaid
stateDiagram-v2
  [*] --> Idle: Dashboard Loaded (No Verdict)
  Idle --> Pending: Submit URL or Replay Case
  Pending --> Stage1Running: Start Parallel Collectors

  state Stage1Running {
    [*] --> ToolDispatch
    ToolDispatch --> Local: Local heuristic / lexical
    ToolDispatch --> External: Live DNS / TLS / RDAP / Browser
    ToolDispatch --> Replay: Offline fixture snapshot
    ToolDispatch --> Blocked: Guardrail / Missing API key
    ToolDispatch --> Skipped: Optional service disabled
    ToolDispatch --> TimedOut: Exceeds tool_timeout_seconds
  }

  Stage1Running --> Stage2Enrichment: Collect Evidence + Handoffs
  Stage2Enrichment --> Stage3Scoring: Advisory Isolated
  Stage3Scoring --> Completed: Report + Trace Persisted
  Stage3Scoring --> PartialSaved: Persistence Partial / Timeout
  Pending --> Cancelled: Client Cancel / Disconnect
  Completed --> [*]
  PartialSaved --> [*]
  Cancelled --> [*]
```

### 6.4 Real-Time WebSocket Streaming, Redaction & Observability Sequence

```mermaid
sequenceDiagram
  participant U as Analyst / Admin Browser
  participant FE as React Dashboard (:3000)
  participant WS as FastAPI /ws/investigate
  participant O as Orchestrator + Agents
  participant MG as ModelGateway (Gemini / Ollama)
  participant DB as SQLite / PostgreSQL
  participant LF as Langfuse (:3002)

  U->>FE: Enter Token (In-Memory) & Submit URL
  FE->>WS: Connect WS + Send InvestigationRequest
  WS->>O: orchestrator.run(request, status_callback)
  O-->>WS: agent_started / tool_completed / guardrail_evaluated (Sanitized)
  WS-->>FE: Stream v3.0 Events (Secrets Scrubbed)
  O->>MG: analyze_threat(evidence_map)
  MG->>MG: Try Gemini -> Fallback Ollama (Record usage & latency)
  MG-->>O: Advisory Summary (affects_verdict=false)
  O->>O: RiskAnalysisAgent (SCORE_MATRIX_V1)
  O->>DB: Save InvestigationReport + InvestigationTrace
  O->>LF: export_trace_to_langfuse(batch)
  O-->>WS: model_advisory_completed + scorer_completed + trace_persisted
  WS-->>FE: COMPLETE (Hydrate Trace Waterfall & Deep Links)
```

### 6.5 Security, RBAC & Secret Redaction Flow

```mermaid
flowchart LR
  AdminTok["AMACTI_ADMIN_TOKEN (role=admin)"] -->|"In-Memory Only (No sessionStorage)"| Auth["auth.py (hmac.compare_digest)"]
  UserTok["AMACTI_API_TOKEN (role=analyst)"] -->|"In-Memory Only"| Auth

  Auth -->|"role == admin"| AdminRoutes["/gateway/gemini/key, /switch, /ollama/models, /tool-verify"]
  Auth -->|"role != admin"| Deny403["403 Forbidden"]

  AdminRoutes -->|"Write-Only Masked Input"| MemKey["settings.GEMINI_API_KEY (Process Memory Only)"]
  MemKey -->|"Exception / Error Path"| Redact["redaction.py (Scrub AIza*, sk-*, Bearer *, Active Secrets)"]
  Redact --> SafeOut["API Responses / WS Events / Traces / Logs / Langfuse"]
```

### 6.6 Trace & Persistence Data Model (ER Diagram)

```mermaid
erDiagram
  INVESTIGATION ||--|| INVESTIGATION_TRACE : "has 1:1"
  INVESTIGATION ||--o{ ANALYST_FEEDBACK : "receives"
  INVESTIGATION_TRACE ||--o{ AGENT_EXECUTION : "contains"
  AGENT_EXECUTION ||--o{ TOOL_CALL : "executes"
  INVESTIGATION_TRACE ||--o{ GUARDRAIL_DECISION : "enforces"
  INVESTIGATION_TRACE ||--o{ AGENT_HANDOFF : "transfers"
  INVESTIGATION_TRACE ||--|| SCORING_TRACE : "produces"
  INVESTIGATION_TRACE ||--o| MODEL_ADVISORY : "records"

  INVESTIGATION {
    string id PK
    string owner_id
    string target_url
    string overall_verdict
    int risk_score
  }
  INVESTIGATION_TRACE {
    string investigation_id PK
    string correlation_id
    string activity_mode
    string replay_case_id
  }
  TOOL_CALL {
    string tool_call_id PK
    string parent_id
    string tool_name
    string execution_kind
    string policy_decision
    string status
  }
```

