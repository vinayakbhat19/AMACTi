# AMACTi — Complete Project Working & Interview Q&A Guide

---

## 1. 30-Second Elevator Pitch

> "I built **AMACTi**, an observable multi-agent phishing and malicious URL investigation system. Instead of letting an LLM decide the verdict—which is non-deterministic and vulnerable to prompt injection—AMACTi runs 9 specialized agents across 3 `asyncio` stages, gates verdicts on a 5-channel evidence-sufficiency matrix (`SCORE_MATRIX_V1`), and isolates Google Gemini (`gemini-2.5-flash`) and local Ollama (`llama3.1:8b`) to advisory-only roles. Live browser inspection runs in a secret-stripped subprocess with pre-flight SSRF and `NXDOMAIN` guardrails, and every span, tool call, and handoff is traced in React, Langfuse, Prometheus, and Grafana."

---

## 2. End-to-End Working (How a Request Flows)

1. **Authentication & Submission**:
   - The analyst signs in with a Bearer token (`AMACTI_API_TOKEN` or `AMACTI_ADMIN_TOKEN`), held in module-scoped JS memory (`_inMemoryAuthToken`)—never in `sessionStorage` or `localStorage`.
   - Submitting a URL opens a WebSocket (`/ws/investigate`) or REST call (`POST /api/investigate`).
2. **Stage 1 — Parallel Collectors (`asyncio.Semaphore(4)`)**:
   - `url_analysis`: Lexical entropy, TLD/brand lure tokens (`local`).
   - `domain_intel`: Typosquatting/Levenshtein + DNS delegation + live RDAP (`local`/`external`/`block`).
   - `dns_infra`: Socket DNS (with Cloudflare DoH fallback) + TCP port scan + TLS cert check (`external`/`replay`).
   - `reputation`: VirusTotal feed (`external`/`replay`/`block`).
   - `threat_intel`: MITRE ATT&CK heuristic mapping (`local`).
   - `visual_analysis`: Isolated Playwright Chromium capture + DOM inspection, gated by `outbound_browser_target_guardrail` (`external`/`replay`/`block`).
3. **Stage 2 — Enrichment & Advisory LLM**:
   - `episodic_memory`: Optional Neo4j campaign correlation (`skip` if disconnected).
   - `debate_verification`: Prosecutor vs. Defender synthesis.
   - `ModelGatewayService.analyze_threat`: Calls **Gemini (`gemini-2.5-flash`)** → falls back to **Ollama (`llama3.1:8b`)** → `unavailable`. Pinned to `affects_verdict = False`.
4. **Stage 3 — Deterministic Scoring & Observability**:
   - `RiskAnalysisAgent` (`SCORE_MATRIX_V1`) computes weighted contributions, checks cross-channel contradictions, and enforces `verdict_evidence_sufficiency_gate` (`INSUFFICIENT_EVIDENCE` if corroborating sensors are missing).
   - Persists `InvestigationReport` + `InvestigationTrace` to SQLite/PostgreSQL (`owner_id`-scoped), records bounded-label Prometheus metrics (`/metrics`), and exports spans to Langfuse (`:3002`).

---

## 3. Key Decisions & Tradeoffs

| Decision | Why | Tradeoff |
| :--- | :--- | :--- |
| **Deterministic Scorer + Advisory LLM** | Reproducible verdicts, immune to LLM outages & prompt injection | Less flexible than LLM-as-judge, but 100% auditable |
| **5-Channel Sufficiency Gate** | Prevents `NXDOMAIN` or feed-less scans from being marked `BENIGN` | Emits `INSUFFICIENT_EVIDENCE` instead of guessing |
| **`asyncio.Semaphore(4)` + Deadlines** | **2.59× p50 speedup** without socket exhaustion; preserves partial evidence | Slightly higher complexity than sequential execution |
| **Isolated Playwright Subprocess** | Strips `.env` API keys (`build_sanitized_worker_env`) & blocks SSRF | Subprocess spawn overhead (~100–200ms) vs. in-process |
| **In-Memory Tokens + `redaction.py`** | Prevents XSS token theft and error-path credential leaks | Refreshing the browser requires re-entering the token |
| **Decoupled 3D Office Animation** | `backendDoneRef` + `animDoneRef` prevent animation loops & mid-walk snaps | UI waits for animation to finish before revealing final score |

---

## 4. Interview Q&A (15 Questions & Model Answers)

### Q1. Why did you not just pass the URL and HTML to Gemini or GPT-4 and ask "Is this phishing?"
**Answer:** Single-prompt LLMs have three production flaws: (1) **Non-determinism**—the same URL can flip verdicts across runs; (2) **Indirect prompt injection**—malicious HTML can embed hidden instructions telling the LLM to output `BENIGN`; and (3) **Availability**—rate limits or missing keys break the pipeline. In AMACTi, `RiskAnalysisAgent` (`SCORE_MATRIX_V1`) is authoritative, while Gemini/Ollama are strictly advisory (`affects_verdict = False`).

### Q2. How do you handle a domain that doesn't exist (`NXDOMAIN`) vs. a legitimate clean domain?
**Answer:** Both can have a low heuristic score, so a naive threshold (`score < 40 => BENIGN`) would falsely clear an `NXDOMAIN` domain. AMACTi's `verdict_evidence_sufficiency_gate` checks 5 channels (DNS, WHOIS/RDAP, visual capture, reputation, lexical/domain). If DNS fails (`NXDOMAIN`), Playwright is blocked by `outbound_browser_target_guardrail`, and unless strong static phishing lures exist, the gate outputs `INSUFFICIENT_EVIDENCE` (`URL / DOMAIN NOT PRESENT`).

### Q3. Why use `asyncio` with `Semaphore(4)` instead of Celery/Redis or sequential calls?
**Answer:** Sequential execution multiplies total latency by every slow external probe (DNS + RDAP + VT + Chromium). Unbounded `asyncio.gather` risks socket/CPU exhaustion. `Semaphore(4)` bounds concurrency in-process with zero external broker overhead and achieved a **2.59× p50 speedup** in our benchmark while keeping `verdicts_identical = True`.

### Q4. What happens if one agent (e.g., VirusTotal or DNS) times out?
**Answer:** `BaseAgent._execute_within_slot` wraps each collector in `asyncio.wait_for(..., timeout=tool_timeout)`, and the orchestrator enforces an investigation-wide deadline via `asyncio.wait`. Timed-out workers are converted into `timed_out` `AgentEvidence` and `ToolCallTrace(execution_kind="timeout")` records so all other completed Stage 1 evidence still reaches scoring.

### Q5. How do you prevent SSRF and secret leakage when opening untrusted URLs in Playwright?
**Answer:** Three layers: (1) Both `ENABLE_PLAYWRIGHT` and `PLAYWRIGHT_ISOLATED_SANDBOX_ENABLED` must be `True`; (2) `validate_outbound_browser_target` resolves DNS pre-flight (with DoH fallback) and blocks loopback, RFC1918, link-local, and `NXDOMAIN` targets, while `_egress_guard` filters redirects inside Playwright; (3) `run_worker_capture` runs in a **child subprocess** with `build_sanitized_worker_env()`, stripping all API keys and tokens from `os.environ`.

### Q6. How do you separate Cloud LLM (Gemini) and Local LLM (Ollama) in your gateway?
**Answer:** `ModelGatewayService` tries `gemini-2.5-flash` first, falls back to local `llama3.1:8b` (`http://127.0.0.1:11434/v1`) on failure, and returns `unavailable` if neither responds. On `https://example.com`, Gemini took `8,919.62 ms` (`623` tokens) and Ollama took `8,295.34 ms` (`489` tokens), while `SCORE_MATRIX_V1` finished in `~0.18 ms`.

### Q7. Why did you normalize `response.content` in `ModelGatewayService._call_gemini`?
**Answer:** During live testing, `langchain-google-genai` returned `response.content` as a `list` of content blocks for `gemini-2.5-flash` rather than a plain `str`, causing `json.loads` to raise `TypeError`. Normalizing list blocks to text before JSON parsing fixed live Gemini synthesis.

### Q8. How do you prove a secret (API key or admin token) never leaks on error paths?
**Answer:** `redaction.py` (`redact_secrets_in_text`) scrubs `AIza...`, `sk-...`, `Bearer ...`, query/key parameters, and active configured secrets from free-text strings. It is wired into `model_gateway.py` exception handlers, `TraceCollector`, WebSocket `sanitize_stream_value`, and Langfuse exports—and verified by injecting fake secrets into failing mocked Gemini calls.

### Q9. How do you handle multi-tenant authorization and admin controls?
**Answer:** `auth.py` validates Bearer tokens in constant time (`hmac.compare_digest`), separating `analyst` and `admin` roles. `_require_investigation_access` restricts reports and traces to `owner_id` (or `admin`), and `require_admin_user` returns `403 Forbidden` to ordinary analysts on `/api/gateway/*` mutation routes.

### Q10. Why did you remove `sessionStorage` for auth tokens on the frontend?
**Answer:** Storing `AMACTI_ADMIN_TOKEN` in `sessionStorage` exposes it to any XSS payload and persists it in browser storage. Moving it to module-scoped memory (`_inMemoryAuthToken` in `client.js`) and clearing password inputs on submit keeps admin secrets out of browser storage.

### Q11. How do you avoid high-cardinality explosions in Prometheus?
**Answer:** All Prometheus metrics (`/metrics`) use strictly bounded labels (`activity_mode`, `verdict`, `sufficiency`, `agent_id`, `tool_name`, `status`, `error_category`). Unbounded values like `investigation_id`, `user_id`, and `target_url` are kept out of metric labels and stored in `InvestigationTrace` and Langfuse instead.

### Q12. How do you distinguish what a tool actually did during an investigation?
**Answer:** Every `ToolCallTrace` records `execution_kind` at the actual check/dispatch point: `local` (heuristics/lexical), `external` (live network/browser), `replay` (offline fixture), `cache`, `skip` (optional unconfigured service), `block` (guardrail/missing key), or `timeout`.

### Q13. Why did you decouple the 3D office animation from the WebSocket stream?
**Answer:** Parallel backend collectors finish in ~1–3s while the 8-agent 3D relay takes ~20s. Driving 3D positions from WS events caused mid-walk snaps and loops. Using dual completion latches (`backendDoneRef` and `animDoneRef`) lets both run independently and reveals the final verdict/score only when both finish.

### Q14. What happens if Langfuse or Neo4j is down during an investigation?
**Answer:** Both are non-blocking: `episodic_memory` records `execution_kind="skip"` when Neo4j is disconnected, and `export_trace_to_langfuse` catches all HTTP/network errors, increments `amacti_telemetry_export_errors_total`, and never fails the investigation.

### Q15. What are the current limitations and next steps?
**Answer:** (1) Under ultra-tight timeouts (`0.06s`), a timed-out `dns_infra` probe can default `dns_resolvable` to `False` in `RiskAnalysisAgent`, emitting a false `NXDOMAIN` contradiction; (2) Expanding from our 16-case replay corpus and 2,500 synthetic fixtures to a 10,000+ live-captured benchmark; (3) Running an XGBoost scorer in shadow mode alongside `SCORE_MATRIX_V1`.
