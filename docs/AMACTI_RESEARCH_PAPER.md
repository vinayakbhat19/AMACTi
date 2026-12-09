# AMACTi: An Observable, Guardrail-Gated Multi-Agent Architecture for Deterministic-First Phishing and Malicious URL Investigation

**Authors:** Vinayak Bhat, Ashishir C, Sharan Kumar, Rohit Kumar  
**Guide:** Dr. R. N. Yadwad  
**Affiliation:** Department of Artificial Intelligence and Machine Learning, SDM College of Engineering and Technology  
**Repository (TemoIT):** `https://github.com/vinayakbhat19/AMACTi.git`  
**Date:** December 2026  

---

## Abstract

Automated phishing and malicious URL detection systems increasingly rely on Large Language Models (LLMs) and multimodal vision-language pipelines to reason over deceptive domains, webpage DOM structures, and brand impersonation. However, existing LLM-centric and reference-based detectors suffer from three critical operational limitations: (1) **verdict fragility**, where LLM hallucinations, API outages, or prompt injection directly corrupt classification outcomes; (2) **absence of evidence-sufficiency gating**, causing unreachable (`NXDOMAIN`) or feed-sparse targets to be misclassified as benign; and (3) **lack of end-to-end observability and credential isolation**, leaving analysts unable to audit tool dispatches, guardrails, or secret-redaction boundaries.

We present **AMACTi (Autonomous Multi-Agent Cyber Threat Intelligence)**, a hybrid, observable multi-agent investigation system that decouples **parallel evidence collection**, **advisory-only LLM synthesis**, and **deterministic weighted scoring**. AMACTi orchestrates nine specialized agents across three staged execution waves, enforcing a 5-channel evidence-sufficiency gate (`SCORE_MATRIX_V1`) while isolating cloud (**Google Gemini `gemini-2.5-flash`**) and local (**Ollama `llama3.1:8b`**) LLMs to non-authoritative advisory roles (`affects_verdict = False`). Live browser inspection runs in a secret-stripped subprocess guarded by pre-flight `DNS_NXDOMAIN` and SSRF IP filters. Across a 16-case curated offline replay suite (`amacti-replay-eval-v1`), AMACTi achieves **1.00 F1-score** on the held-out evaluation split with **0.00 false positive rate** on benign lookalikes, **2.59x p50 concurrency speedup** under bounded parallelism (`MAX_CONCURRENT_WORKERS = 4`), and **100% pass rate** across 49 automated security, trace, and agent tests, with full span export to **Langfuse**, **Prometheus**, and **Grafana**.

**Keywords:** *Phishing Detection, Multi-Agent Systems, Observable AI, Large Language Models, Guardrails, Deterministic Scoring, Cybersecurity Telemetry*

---

## I. Introduction

Phishing remains the primary initial-access vector in enterprise and consumer cyberattacks. Modern campaigns combine ephemeral domains, brand-impersonating subdomains, cloaking redirects, and credential-harvesting forms designed to evade static blocklists and single-modality classifiers.

Early machine-learning detectors such as **URLNet** [1] focused on character- and word-level Convolutional Neural Networks (CNNs) over raw URL strings, achieving strong lexical pattern recognition without live network context. Subsequent computer-vision frameworks—notably **Phishpedia** [2] and **PhishIntention** [3]—introduced Siamese logo matching and dynamic credential-intention verification on rendered screenshots. More recently, **KnowPhish** [4], **PhishIntentionLLM** [5], **PhishDebate** [6], **MemoPhishAgent** [7], and **MultiPhishGuard** [8] demonstrated that Multimodal LLMs (MLLMs) and multi-agent debate pipelines can reason over HTML, brand knowledge graphs, and visual cues.

Despite these advances, deploying agentic phishing detectors in Security Operations Centers (SOCs) exposes four unresolved gaps:
1. **Unbounded LLM Authority**: Letting an LLM directly emit the final verdict exposes the pipeline to non-determinism, API quota exhaustion, and adversarial prompt injection embedded in malicious webpages.
2. **Silent Partial-Failure Conflation**: When DNS, WHOIS/RDAP, or threat-intel feeds time out or are unconfigured, naive scorers treat missing signals as zero risk, falsely clearing unreachable or unverified hosts.
3. **Lack of Execution Provenance**: Existing papers rarely distinguish *local heuristics*, *external network dispatches*, *offline replay fixtures*, *guardrail blocks*, and *timeouts* at the individual tool-call level.
4. **Credential & SSRF Exposure**: Running headless Chromium or LLM clients in-process with `.env` secrets risks SSRF against internal metadata services and credential leakage into logs, traces, or WebSocket streams.

**Contributions.** This paper makes the following contributions:
- **Deterministic-First Multi-Agent Architecture**: A 3-stage `asyncio` orchestrator (`InvestigationOrchestrator`) coordinating 9 specialized agents with bounded concurrency (`MAX_CONCURRENT_WORKERS = 4`), dual deadlines, and strict LLM verdict isolation (`affects_verdict = False`).
- **Evidence-Sufficiency & Contradiction Gating**: `RiskAnalysisAgent` (`SCORE_MATRIX_V1`) requires corroborating sensor coverage before clearing or convicting targets, defaulting to `INSUFFICIENT_EVIDENCE` when critical channels are absent.
- **End-to-End Observability & Provenance**: Structured `InvestigationTrace` records parent-child spans, per-tool `execution_kind` (`local`, `external`, `replay`, `cache`, `skip`, `block`, `timeout`), guardrail decisions, and agent handoffs, exported to **Langfuse** and **Prometheus/Grafana**.
- **Defense-in-Depth Security**: Fail-closed Bearer RBAC (`analyst` vs. `admin`), in-memory-only frontend tokens, secret-stripped Playwright subprocesses, and centralized regex/configured-secret redaction (`redaction.py`) verified across error paths.

---

## II. Literature Survey & Comparative Positioning

Research in automated phishing detection has evolved across three distinct paradigms: (1) lexical deep learning, (2) visual/reference-based detection, and (3) LLM-driven multi-agent reasoning.

| System / Paper | Year / Venue | Core Methodology | Dataset / Scale | Reported Performance | Observability & Guardrails |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **URLNet** [1] | 2018 (arXiv) | Char + Word CNN on raw URL strings | Large-scale benign/malicious URLs | Strong lexical baseline; zero live context | None (black-box CNN) |
| **Phishpedia** [2] | 2021 (USENIX Sec) | Siamese logo matching on screenshots | 30K phish / 10K+ benign | 1,704 wild phish (1,133 zero-days) | Visual bbox only; no DNS/LLM |
| **PhishIntention** [3] | 2022 (USENIX Sec) | Vision + dynamic credential-taking check | ~50K phishing & benign pages | F1 ~0.95; 86.5% fewer FPs | Interaction trace; no LLM/SOC export |
| **KnowPhish** [4] | 2024 (USENIX Sec) | Multimodal KG (20K brands) + LLM HTML | Large-scale brand/HTML corpus | Outperforms logo-only RBPDs | KG matching; no OTEL/Langfuse |
| **PhishIntentionLLM** [5] | 2025 (arXiv/ICDF2C) | Multi-agent RAG + GPT-4o vision | ~2,000 multi-intent samples | 0.7895 micro-prec; 0.8545 cred-theft | Intent labels; LLM-coupled |
| **PhishDebate** [6] | 2025 (arXiv) | 4-agent LLM debate + Moderator/Judge | Real-world phishing datasets | 98.2% TPR / recall | Debate transcript; no deterministic gate |
| **MemoPhishAgent** [7] | 2026 (ACL/OR) | Multimodal LLM + 5 tools + episodic memory | Live social-media URLs | +20% recall over baselines | Trajectory memory; LLM-coupled |
| **MultiPhishGuard** [8] | 2025 (AutoGen) | RL-weighted multi-agent (URL, Text, Header) | Phishing email/URL corpus | Improved fusion over single-agent | Agent logs; no SSRF/redaction gate |
| **AMACTi (Ours)** | **2026** | **9-agent async pipeline + deterministic `SCORE_MATRIX_V1` + advisory Gemini/Ollama** | **16-case replay + 2,500 synthetic + live internet** | **1.00 eval F1 (0.00 FPR); 2.59x concurrency speedup** | **Full `InvestigationTrace`, `execution_kind`, SSRF/RBAC, Langfuse, Prometheus/Grafana** |

### Key Differentiators of AMACTi
1. **Authoritative Determinism**: Unlike *PhishDebate* [6] and *PhishIntentionLLM* [5], where LLM outputs determine the final label, AMACTi's LLM gateway is strictly advisory (`affects_verdict = False`). A Gemini or Ollama outage degrades narrative enrichment without ever corrupting the verdict.
2. **Honest Abstention (`INSUFFICIENT_EVIDENCE`)**: Unlike single-score classifiers, AMACTi refuses to emit `BENIGN` when DNS/WHOIS/browser channels fail or are unconfigured.
3. **Production Security**: AMACTi's isolated Playwright worker strips all backend API keys (`build_sanitized_worker_env`) and blocks private/loopback/NXDOMAIN targets pre-launch, whereas prior academic prototypes focus on detection accuracy rather than deployment hardening.

---

## III. System Architecture & Multi-Agent Design

### 3.1 High-Level Architecture

```mermaid
flowchart TB
  User["Analyst / Admin Browser"] -->|"REST + WebSocket (In-Memory Bearer Token)"| UI["React 18 + Vite Dashboard (:3000)"]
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

### 3.2 Nine-Agent Pipeline & Handoff Workflow

AMACTi's `InvestigationOrchestrator` (`backend/app/orchestrator/graph.py`) executes three sequential stages:
- **Stage 1 (Parallel Collectors, bounded by `asyncio.Semaphore(4)`)**:
  1. `url_analysis` (`url_lexical_analyzer`): Tokenizes URLs, computes entropy, and flags deceptive TLDs/lures (`local`).
  2. `domain_intel` (`typosquat_levenshtein`, `dns_delegation_check`, `rdap_domain_lookup`): Detects brand impersonation and queries live DNS/RDAP (`local` + `external`/`replay`/`block`).
  3. `dns_infra` (`socket_dns_lookup`, `socket_tcp_ports`, `socket_tls_handshake`): Probes live DNS resolution, ports, and TLS certificates (`external`/`replay`).
  4. `reputation` (`virustotal_url_lookup` / `virustotal_reputation_feed`): Queries VirusTotal or replay snapshot (`external`/`replay`/`block`/`timeout`).
  5. `threat_intel` (`mitre_heuristic_mapper`): Maps observed indicators to MITRE ATT&CK techniques (`local`).
  6. `visual_analysis` (`playwright_browser_capture`, `playwright_chromium_dom`): Captures live Chromium screenshots/DOM in an isolated subprocess, gated by `outbound_browser_target_guardrail` (`external`/`replay`/`block`).
- **Stage 2 (Enrichment & Advisory)**:
  7. `episodic_memory` (`neo4j_episodic_graph`): Correlates campaigns in Neo4j (`external`/`skip`).
  8. `debate_verification` (`adversarial_debate_llm`): Synthesizes Prosecutor vs. Defender arguments.
  - `ModelGatewayService.analyze_threat`: Invokes **Google Gemini (`gemini-2.5-flash`)** -> falls back to **Local Ollama (`llama3.1:8b`)** -> `unavailable` (never fabricated).
- **Stage 3 (Deterministic Scoring)**:
  9. `risk_analysis` (`RiskAnalysisAgent` / `SCORE_MATRIX_V1`): Computes weighted score contributions, checks cross-channel contradictions, and enforces `verdict_evidence_sufficiency_gate`.

```mermaid
flowchart LR
  Input["Submitted URL / Replay Case"] --> Init["Create TraceCollector (correlation_id + root span)"]
  Init --> S1["Stage 1 Parallel Collectors"]
  S1 -->|"DNS_NXDOMAIN?"| G1{"outbound_browser_target_guardrail"}
  G1 -->|"Block (dispatched=false)"| SkipPW["Skip Playwright Capture"]
  G1 -->|"Allow (dispatched=true)"| RunPW["Isolated Chromium Capture"]
  S1 --> H1["Agent Handoffs (evidence_ids)"]
  H1 --> S2["Stage 2 Enrichment + ModelGateway (Gemini -> Ollama)"]
  S2 --> G2["advisory_verdict_isolation_guardrail (affects_verdict=false)"]
  G2 --> S3["Stage 3 Deterministic Scoring (SCORE_MATRIX_V1)"]
  S3 --> G3{"verdict_evidence_sufficiency_gate"}
  G3 -->|"Insufficient"| OutInsuff["INSUFFICIENT_EVIDENCE"]
  G3 -->|"Sufficient / Partial"| OutVerdict["BENIGN / SUSPICIOUS / MALICIOUS"]
```

### 3.3 Investigation & Tool Execution State Machine

```mermaid
stateDiagram-v2
  [*] --> Idle: Dashboard Loaded (READY TO ANALYZE)
  Idle --> Running: Submit URL or Replay Case
  Running --> Stage1: Parallel Collectors
  state Stage1 {
    [*] --> Dispatch
    Dispatch --> Local: local
    Dispatch --> External: external
    Dispatch --> Replay: replay
    Dispatch --> Blocked: block
    Dispatch --> Skipped: skip
    Dispatch --> TimedOut: timeout
  }
  Stage1 --> Stage2: Evidence + Handoffs
  Stage2 --> Stage3: Advisory Isolated
  Stage3 --> Completed: Report + Trace Persisted
  Completed --> [*]
```

---

## IV. Security, Guardrails & Credential Isolation

AMACTi enforces four defense-in-depth boundaries:
1. **Fail-Closed RBAC (`backend/app/auth.py`)**: Constant-time `hmac.compare_digest` validation separates `AMACTI_API_TOKEN` (`analyst`) from `AMACTI_ADMIN_TOKEN` (`admin`). Admin-only routes (`/api/gateway/gemini/key`, `/api/gateway/switch`, `/api/gateway/ollama/models`, `/api/gateway/tool-verify`) return `403 Forbidden` to ordinary analysts.
2. **In-Memory Frontend Credentials (`frontend/src/api/client.js`, `ModelGatewayPanel.jsx`)**: Auth/admin tokens are stored strictly in module-scoped JavaScript memory (`_inMemoryAuthToken`), never in `sessionStorage` or `localStorage`. Password-masked inputs clear immediately upon submission.
3. **Centralized Secret Redaction (`backend/app/services/redaction.py`)**: `redact_secrets_in_text` scrubs `AIza...`, `sk-...`, `Bearer ...`, query/key parameters, and active configured credentials from exception strings, gateway logs, `TraceCollector`, WebSocket `v3.0` stream events, and Langfuse batch payloads.
4. **Isolated Browser Subprocess (`backend/app/services/browser_worker.py`)**: Strips all API keys via `build_sanitized_worker_env()`, enforces CPU/timeout limits, and blocks loopback/RFC1918/link-local/NXDOMAIN targets pre-launch.

---

## V. Experimental Setup & Benchmarks

### 5.1 Offline Replay Evaluation (`offline_eval_suite.py`)
Evaluated on `amacti-replay-eval-v1` (16 curated fixtures: 4 dev, 12 held-out eval; `demo_mode = False`):
- **Eval-Split Verdict Accuracy / F1**: **1.00** (`100%` exact/allowed match across 5 `MALICIOUS`, 5 `BENIGN`, 2 `INSUFFICIENT_EVIDENCE`).
- **False Positive Rate (Overall & Benign Lookalike)**: **0.00** (`0%`).
- **Abstention Accuracy & Score-Math Validity**: **1.00** (`100%`).

### 5.2 Concurrency & Timeout Resilience (`concurrency_eval.py`)
- **p50 Speedup (Concurrent vs. Sequential)**: **2.59x** (`MAX_CONCURRENT_WORKERS = 4`, `max_interval_overlap = 4`).
- **Determinism**: `verdicts_identical = True`, `scores_identical = True`, `max_model_calls_per_run = 1`.
- **Timeout Isolation**: Simulated `reputation` timeout preserved all 5 remaining Wave-1 collectors and completed scoring cleanly.

### 5.3 Cloud vs. Local vs. Deterministic Model Comparison (Measured on `https://example.com`)

| Execution Mode / Provider | Model ID | Dispatched | Status | Latency (ms) | Token Usage (P / C / Total) | Verdict Authority |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Cloud LLM (Primary)** | `Google Gemini (gemini-2.5-flash)` | `True` | `ok` (`completed`) | `8,919.62 ms` | `508 / 115 / 623` | Advisory (`affects_verdict=False`) |
| **Local LLM (Fallback)** | `Local Ollama (llama3.1:8b)` | `True` | `ok` (`degraded`) | `8,295.34 ms` | `405 / 84 / 489` | Advisory (`affects_verdict=False`) |
| **Deterministic Scorer** | `SCORE_MATRIX_V1` | `N/A` (local) | `completed` | `~0.18 ms` | `0` | **Authoritative (`BENIGN`, `6/100`)** |

### 5.4 Automated CI & Security Verification
- **GitHub Actions CI** (`ubuntu-latest`, Run `47879565380`): **Backend Offline Checks & Tests** (`49 passed`) + **Frontend Build & Safety Checks** (`vite build` + static XSS/iframe checks) both **passed (`success`)**.
- **Security & Proving Suite** (`test_security_and_proving.py` + `test_traces.py`): **8 passed**, proving `403` admin isolation, mocked Gemini dispatch & zero-call guards, `execution_kind` provenance, and error-path secret redaction.

---

## VI. Observability, Tracing & UI Decoupling

AMACTi provides full-stack observability without coupling telemetry to verdict correctness:
- **Investigation Trace Page (`InvestigationTraceView.jsx`)**: Displays expandable agent/tool waterfalls, `execution_kind` badges, guardrail outcomes, evidence handoffs, verdict drill-down, and side-by-side run comparison.
- **Prometheus & Grafana**: `/metrics` exports bounded-label counters and histograms (`amacti_investigations_total`, `amacti_agent_duration_ms`, `amacti_tool_calls_total`, `amacti_guardrail_decisions_total`), scraped by Prometheus (`:9090`) and visualized in Grafana (`:3001`).
- **Langfuse (`:3002`)**: `export_trace_to_langfuse` asynchronously exports correlated investigation, agent, tool, guardrail, and advisory spans (`status_code: 207`).
- **Decoupled 3D Office Animation (`App.jsx`)**: Dual completion latches (`backendDoneRef` and `animDoneRef`) allow the 8-agent 3D office relay to run smoothly while hiding premature verdicts until both animation and backend analysis complete.

---

## VII. Limitations & Future Work

1. **Timeout vs. NXDOMAIN Disambiguation**: Under tight per-tool timeouts (e.g., `0.06s`), a timed-out `dns_infra` probe can default `dns_resolvable` to `False` in `RiskAnalysisAgent`, emitting a false `NXDOMAIN` contradiction. Separating `timed_out` from `nxdomain` in `risk_agent.py` is planned.
2. **Large-Scale Wild Dataset Evaluation**: Expanding beyond the 16-case replay corpus and 2,500 synthetic fixtures to a 10,000+ live-captured benchmark will further quantify precision/recall against *PhishIntention* and *PhishDebate*.
3. **Shadow-Mode ML Scorer**: Integrating an XGBoost/LightGBM scorer in shadow mode alongside `SCORE_MATRIX_V1` for A/B calibration.

---

## VIII. Conclusion

AMACTi demonstrates that multi-agent LLM phishing systems can achieve **100% deterministic reproducibility**, **strict credential/SSRF safety**, and **full-stack observability** by relegating cloud and local LLMs to isolated advisory roles while gating verdicts on multi-channel evidence sufficiency.

---

## References

[1] H. Le, Q. Pham, D. Sahoo, and S. C. H. Hoi, "URLNet: Learning a URL Representation with Deep Learning for Malicious URL Detection," *arXiv preprint arXiv:1802.03162*, 2018.  
[2] Y. Lin, R. Liu, D. M. Divakaran, J. Y. Ng, Q. Z. Chan, Y. Lu, Y. Si, F. Zhang, and J. S. Dong, "Phishpedia: A Hybrid Deep Learning Based Approach to Visually Identify Phishing Webpages," in *Proc. USENIX Security Symposium*, 2021.  
[3] R. Liu, Y. Lin, X. Yang, S. H. Ng, D. M. Divakaran, and J. S. Dong, "Inferring Phishing Intention via Webpage Appearance and Dynamics: A Deep Vision Based Approach," in *Proc. USENIX Security Symposium*, 2022.  
[4] Y. Li, C. Huang, S. Deng, et al., "KnowPhish: Large Language Models Meet Multimodal Knowledge Graphs for Enhancing Reference-Based Phishing Detection," in *Proc. USENIX Security Symposium*, 2024.  
[5] PhishIntentionLLM Authors, "PhishIntentionLLM: Multi-Agent RAG with Vision-Language Models for Granular Phishing Intention Analysis," *arXiv / EAI ICDF2C*, 2025.  
[6] PhishDebate Authors, "PhishDebate: An LLM-Based Multi-Agent Framework for Phishing Website Detection," *arXiv preprint*, 2025.  
[7] MemoPhishAgent Authors, "MemoPhishAgent: Memory-Augmented Multi-Modal LLM Agent for Phishing URL Detection," *ACL / OpenReview*, 2026.  
[8] MultiPhishGuard Authors, "MultiPhishGuard: An LLM-based Multi-Agent System for Phishing Detection," 2025.
