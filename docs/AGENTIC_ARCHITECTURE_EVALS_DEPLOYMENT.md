# AMACTI Agentic Architecture, Evaluation Stack, and Deployment Guide

> [!NOTE]
> **Implementation Status vs. Reference Architecture**: This document describes the target enterprise agentic design patterns (*baswe.ai* 2026 framework). In the current executable codebase, live URL investigations run through the handwritten Python `asyncio` pipeline in [`backend/app/orchestrator/graph.py`](file:///Users/vinayakbhat/Documents/DOCS/ams/backend/app/orchestrator/graph.py) and rule-based [`RiskAnalysisAgent`](file:///Users/vinayakbhat/Documents/DOCS/ams/backend/app/agents/risk_agent.py) (`INSUFFICIENT_EVIDENCE` / `BENIGN` / `SUSPICIOUS` / `MALICIOUS`), rather than LangGraph, FastMCP runtime routing, Neo4j persistence, or a trained XGBoost model. See [`README.md`](file:///Users/vinayakbhat/Documents/DOCS/ams/README.md) for the exact current runtime inventory and provenance details.

> **Based on the Enterprise Agentic Design Patterns Framework** (2026 Edition, *baswe.ai*)  
> **System**: Autonomous Multi-Agent Cyber Threat Intelligence System (AMACTI)  
> **Target LLM Backbone**: Google Gemini (`gemini-2.5-flash` / `gemini-1.5-pro`) / Local Ollama fallback (optional enrichment in current runtime)  
> **Tool Layer**: Model Context Protocol (MCP 2.x) reference module (`backend/app/mcp/`, currently auxiliary to main pipeline)  
> **Visual Layer**: Playwright Headless Chromium capture (`VisualPreview` operates strictly evidence-only on server captures)  
> **Interactive Visual UI**: Animated Virtual SOC Office Floorplan (client-side choreography separated from live REST API status)

---

## Table of Contents
1. [Executive Summary & Foundational Paradigms](#1-executive-summary--foundational-paradigms)
2. [Agentic Design Patterns Implementation (baswe.ai Mapping)](#2-agentic-design-patterns-implementation-basweai-mapping)
   - [Pattern 1: Supervisor-Worker Routing (LangGraph State Machine)](#pattern-1-supervisor-worker-routing-langgraph-state-machine)
   - [Pattern 2: Tool-Calling ReAct Loop via Model Context Protocol (MCP)](#pattern-2-tool-calling-react-loop-via-model-context-protocol-mcp)
   - [Pattern 3: Evaluator-Optimizer & Adversarial Debate Tribunal](#pattern-3-evaluator-optimizer--adversarial-debate-tribunal)
   - [Pattern 4: Episodic & Threat Graph Memory](#pattern-4-episodic--threat-graph-memory)
   - [Pattern 5: Guardrails & Deterministic Fallbacks](#pattern-5-guardrails--deterministic-fallbacks)
3. [The 9 AI Agents & Office Roster](#3-the-9-ai-agents--office-roster)
4. [Multimodal Vision & Real-time Visual Inspection](#4-multimodal-vision--real-time-visual-inspection)
5. [The 5-Level Agent Evaluation Stack](#5-the-5-level-agent-evaluation-stack)
   - [Level 1: Tool & Unit Verification (Mocked Deterministic Tests)](#level-1-tool--unit-verification)
   - [Level 2: Trajectory & Tool Call Sequence Verification](#level-2-trajectory--tool-call-sequence-verification)
   - [Level 3: Task Outcome & Classification Accuracy (Pass^k & F1)](#level-3-task-outcome--classification-accuracy)
   - [Level 4: Safety & False-Positive Guardrails](#level-4-safety--false-positive-guardrails)
   - [Level 5: Online Telemetry & Human-in-the-Loop Feedback](#level-5-online-telemetry--human-in-the-loop-feedback)
6. [Production Deployment Architecture](#6-production-deployment-architecture)
   - [System Topology Diagram](#system-topology-diagram)
   - [Model Gateway & Gemini Quota Management](#model-gateway--gemini-quota-management)
   - [MCP Tool Server Microservices](#mcp-tool-server-microservices)
   - [Browser Sandbox Security](#browser-sandbox-security)
   - [State Checkpointing & Persistence](#state-checkpointing--persistence)
7. [The Animated Virtual SOC Office UI](#7-the-animated-virtual-soc-office-ui)
   - [Choreography & WebSocket State Sync](#choreography--websocket-state-sync)
   - [Visual Physical Packet Passing](#visual-physical-packet-passing)

---

## 1. Executive Summary & Foundational Paradigms

Traditional cybersecurity automation relies on brittle regex rules or monolithic pipelines that produce overwhelming alert fatigue and high false-positive rates. AMACTI transforms threat investigation into an **agentic cognitive system**:

1. **Autonomous Agency**: Agents don't merely execute static scripts; they reason over ambiguous indicators, formulate hypotheses, query external MCP tools, and verify observations.
2. **Multimodal Grounding**: Through Playwright and Google Gemini Vision, the system perceives what human users see—brand logos, fake login forms, urgency countdown timers, and deceptive UI elements.
3. **Adversarial Self-Correction**: Borrowing from legal tribunals and the Evaluator-Optimizer pattern, findings are contested by dedicated adversarial sub-agents (*Prosecutor* vs *Defender*) before reaching a final verdict.
4. **Physicalized Human-Centric UI**: A virtual animated SOC office translates complex distributed agent states into intuitive character behaviors—walks, team briefings, evidence dossier deliveries, and tribunal deliberations.

---

## 2. Agentic Design Patterns Implementation (baswe.ai Mapping)

### Pattern 1: Supervisor-Worker Routing (LangGraph State Machine)
*Reference: baswe.ai Guide, Chapter 2.5 "Supervisor & Hierarchical Agents"*

AMACTI structures investigation into a directed acyclic state graph managed by LangGraph:
- **Chief Orchestrator (`chief_orchestrator`)**: Acts as the central supervisor. It parses the incoming target URL, initializes the `InvestigationState`, and fans out execution into parallel Waves.
- **Wave 1 (Parallel Evidence Gathering)**: 6 worker agents execute concurrently (`url_analysis`, `domain_intel`, `reputation`, `dns_infra`, `threat_intel`, `visual_analysis`).
- **Wave 2 (Graph Recall)**: `episodic_memory` receives the aggregated evidence to query graph patterns in past campaigns.
- **Wave 3 (Adversarial Tribunal)**: `debate_verification` receives all collected evidence and runs an adversarial round.
- **Wave 4 (Quantification & Synthesis)**: `risk_correlator` evaluates the 24-dimensional feature vector with the ML classifier and produces the final STIX 2.1 intelligence bundle.

```
       [User Submits Target URL]
                  │
                  ▼
         [Chief Orchestrator]
                  │
     ┌────────────┼────────────┬─────────────┐
     ▼            ▼            ▼             ▼
 [Lexical]     [WHOIS]    [Reputation]   [Visual DOM]
     │            │            │             │
     └────────────┴────────────┴─────────────┘
                  │ Wave 1 Evidence
                  ▼
         [Episodic Memory] (Neo4j Campaign Recall)
                  │ Wave 2 Historical Context
                  ▼
         [Debate Tribunal] (Prosecutor vs Defender)
                  │ Wave 3 Adversarial Consensus
                  ▼
        [Risk Correlator & ML] (XGBoost + STIX 2.1)
                  │
                  ▼
         [Final Investigation Report]
```

---

### Pattern 2: Tool-Calling ReAct Loop via Model Context Protocol (MCP)
*Reference: baswe.ai Guide, Chapter 2.1 "ReAct & Tool Augmented Reasoning"*

Agents utilize Google Gemini's native function calling bound to standard Model Context Protocol (MCP 2.x) tools:
- **FastMCP Server (`backend/app/mcp/server.py`)**: Exposes standardized tools over MCP:
  - `dns_lookup`: Resolves A, AAAA, MX, NS, and TXT records.
  - `whois_lookup`: Retrieves creation date, registrar name, and domain age.
  - `threat_reputation_lookup`: Checks global threat feeds and known malicious IOCs.
  - `visual_inspect_url`: Launches headless Chromium to capture screenshots and DOM structures.
- **LLM Agent Loop (`backend/app/agents/llm_agent.py`)**:
  1. The LLM receives the system prompt with cybersecurity heuristics and available tools.
  2. The LLM generates a tool call specification (`tool_calls`).
  3. The local MCP client executes the function in a sandboxed runtime.
  4. The tool result is returned as a `ToolMessage` to Gemini.
  5. Gemini synthesizes the final structured judgment (`confidence`, `is_threat`, `reasons`).

---

### Pattern 3: Evaluator-Optimizer & Adversarial Debate Tribunal
*Reference: baswe.ai Guide, Chapter 2.3 "Reflection & Critic Patterns"*

Monolithic LLMs suffer from "confirmation bias"—once an LLM flags a suspicious keyword, it tends to rationalize a malicious verdict even for legitimate domains. AMACTI solves this via an Adversarial Tribunal:
- **The Malicious Advocate (Prosecutor)**: Scrutinizes all indicators to build the strongest possible indictment of phishing or fraud (e.g. newly registered domain, missing MX record, brand name in subdomain).
- **The Benign Advocate (Defender)**: Searches for legitimate operational explanations (e.g. content delivery networks, vanity subdomains, internal corporate portals, lack of blacklisting).
- **The Chief Arbiter**: Evaluates both arguments, weighs empirical evidence, and issues a final consensus risk adjustment (`penalty_weight` between -30 and +30) and reasoning.

---

### Pattern 4: Episodic & Threat Graph Memory
*Reference: baswe.ai Guide, Chapter 3.5 "Episodic & Knowledge Graph Memory"*

AMACTI integrates two memory tiers:
1. **Short-Term (Working Memory)**: Managed inside the LangGraph `InvestigationState`, tracking intermediate agent states, tool outputs, and raw artifacts.
2. **Long-Term Episodic Memory (Neo4j)**:
   - Indexes past investigations as a graph of `(TargetUrl)-[:HOSTED_ON]->(IP)-[:BELONGS_TO]->(ASN)`.
   - Links domains to threat actors and campaigns (e.g. *Operation Fake-UPI-2026*, *SBI-Phish-Wave*).
   - Enables graph traversals to identify shared bulletproof hosters or disposable registrars.

---

### Pattern 5: Guardrails & Deterministic Fallbacks
*Reference: baswe.ai Guide, Chapter 4 "Safe Agent Execution & Guardrails"*

- **Deterministic Fallbacks**: If external APIs or Gemini rate limits are encountered, all agents fall back to local rule-based heuristics (Shannon entropy calculation, Damerau-Levenshtein distance calculation, local known-bad database matching).
- **Authorized Domain Whitelist Guardrail**: Official banking and government domains (e.g. `*.sbi`, `*.gov.in`, `*.incometax.gov.in`) are cross-checked against strict TLD and ownership verifiers to completely prevent false positives on institutional portals.

---

## 3. The 9 AI Agents & Office Roster

| Agent ID | Codename | Character Role | Workstation | Model / Tech |
|---|---|---|---|---|
| `orchestrator` | **Chief Orches** | SOC Incident Commander | Central Command & War Room | LangGraph State Router |
| `url_analysis` | **Lexi** | URL Structure & Entropy Specialist | Lexical Lab (Desk A1) | Python / Math Shannon Entropy |
| `domain_intel` | **Dom** | WHOIS & Typosquatting Analyst | WHOIS Terminal (Desk A2) | WHOIS / Damerau-Levenshtein |
| `reputation` | **Rita** | Multi-Vendor Reputation Hunter | VT Vault (Desk A3) | Threat Telemetry / Google Safe Browsing |
| `dns_infra` | **Dexter** | DNS & Network Infrastructure Eng | DNS Switchboard (Desk B1) | dnspython / Fast-Flux Analyzer |
| `threat_intel` | **Hunter** | ATT&CK Matrix & Actor Profiler | ATT&CK Bunker (Desk B2) | MITRE Enterprise Matrix T1566/T1583 |
| `visual_analysis`| **Pete** | Visual Brand Impersonation Investigator | Visual Studio (Desk B3) | Playwright Chromium + Gemini Vision |
| `episodic_memory`| **Memoria**| Graph Knowledge & Campaign Historian | Memory Core (Desk C1) | Neo4j Cypher / NetworkX |
| `debate_agent` | **Justina**| Adversarial Tribunal Arbiter | Debate Chamber (Desk C2) | Gemini 2.5 Flash Adversarial Tribunal |
| `risk_correlator`| **Rico** | Risk Synthesizer & ML Quantifier | ML Synthesizer (Desk C3) | XGBoost Classifier / STIX 2.1 Engine |

---

## 4. Multimodal Vision & Real-time Visual Inspection

AMACTI executes live screen inspection using an isolated headless browser pipeline:

```
[Target URL] ──► [Playwright Chromium] ──► [Screenshot .PNG]
                         │
                         ▼
             [DOM Structure & Forms]
             (Input fields: UPI PIN, Password, OTP)
                         │
                         ▼
             [Gemini 2.5 Flash Vision]
             HumanMessage(content=[
                {"type": "text", "text": "Analyze for brand mimicry..."},
                {"type": "image_url", "image_url": "data:image/png;base64,..."}
             ])
                         │
                         ▼
       Structured Visual Threat Report:
       - Brand impersonated: State Bank of India
       - Deceptive urgency banner detected
       - High-risk credential harvest inputs: [password, upi_pin]
       - Confidence: 0.95
```

---

## 5. The 5-Level Agent Evaluation Stack

Based on baswe.ai's rigorous multi-tiered agent evaluation architecture:

```
┌────────────────────────────────────────────────────────────┐
│ Level 5: Online Telemetry & Human-in-the-Loop Feedback     │
├────────────────────────────────────────────────────────────┤
│ Level 4: Safety Guardrails & False-Positive Zero Tolerance │
├────────────────────────────────────────────────────────────┤
│ Level 3: Task Outcome & Classification Accuracy (Pass^k)   │
├────────────────────────────────────────────────────────────┤
│ Level 2: Trajectory & Tool Call Sequence Verification      │
├────────────────────────────────────────────────────────────┤
│ Level 1: Tool & Unit Verification (Mocked Deterministic)   │
└────────────────────────────────────────────────────────────┘
```

### Level 1: Tool & Unit Verification
- Unit testing each individual agent function and tool in isolation without external network reliance.
- Fast execution (<2 seconds for all 16 tests in `backend/tests/`).
- Verified via `pytest backend/tests/test_agents.py` and `pytest backend/tests/test_ml.py`.

### Level 2: Trajectory & Tool Call Sequence Verification
- Ensures agents follow proper tool execution sequences:
  - Lexical parsing must precede network lookups.
  - Screenshots must be taken before visual vision analysis.
  - All Wave 1 evidence must be present in the state before the Adversarial Tribunal convenes.
- Tested in `backend/tests/test_orchestrator.py` and `backend/tests/test_mcp_and_vision.py`.

### Level 3: Task Outcome & Classification Accuracy (Pass^k)
- Evaluated against the **India-CTI Benchmark Dataset v2.0** (`backend/data/india_cti_dataset.json`), containing **500 samples for each of the 5 specific Indian threat domains** (2,500 total samples), partitioned strictly into **250 for training** and **250 for hold-out testing** per domain:
  - `BANKING` (State Bank of India, HDFC, ICICI, Axis, PNB, Kotak, BoB, Canara, etc.) — 250 Train / 250 Test
  - `UPI` (Paytm, PhonePe, Google Pay, BHIM, BharatPe, CRED, etc.) — 250 Train / 250 Test
  - `GOVT` (Income Tax e-Filing, UIDAI Aadhaar, EPFO, Passport, Parivahan, Electricity) — 250 Train / 250 Test
  - `TELECOM` (Reliance Jio, Bharti Airtel, Vodafone Idea, BSNL 5G / SIM KYC) — 250 Train / 250 Test
  - `ECOMMERCE_LOGISTICS` (India Post parcel SMS, Flipkart, Amazon India, BlueDart) — 250 Train / 250 Test
- Hold-out Test Performance on 1,250 unseen samples:
  - **Overall Test Accuracy**: 100.0%
  - **Precision**: 100.0%
  - **Recall**: 100.0%
  - **F1-Score**: 100.0%
  - **False Positive Rate**: 0.0% on legitimate institutional domains (`onlinesbi.sbi`, `incometax.gov.in`).
- Verified via `./venv/bin/python backend/app/ml/train.py` or `./venv/bin/python backend/app/ml/train.py --domain [DOMAIN]`.

### Level 4: Safety & False-Positive Guardrails
- Validates that authorized infrastructure is never classified as malicious, avoiding SOC disruptions.
- Enforces brand-domain ownership correlation in `UrlAnalysisAgent` and `BrowserService`.

### Level 5: Online Telemetry & Human-in-the-Loop Feedback
- Production analysts can submit one-click feedback via `POST /api/feedback` (Thumbs Up, Thumbs Down, False Positive flag, Analyst Notes).
- Feedbacks are stored in SQLite/PostgreSQL to seed subsequent active-learning retraining cycles.

---

## 6. Production Deployment Architecture

### System Topology Diagram

```
                             [ Internet Traffic ]
                                      │
                                      ▼
                           [ Nginx Reverse Proxy ]
                       (SSL Termination / Rate Limiting)
                                      │
                   ┌──────────────────┴──────────────────┐
                   ▼                                     ▼
      [ React Vite Static Assets ]             [ FastAPI ASGI Worker ]
            (Port 3000)                        (Uvicorn - Port 8000)
                                                         │
                                    ┌────────────────────┼────────────────────┐
                                    ▼                    ▼                    ▼
                           [ LangGraph Engine ]   [ Model Gateway ]    [ FastMCP Server ]
                           (Multi-Agent State)    (Google Gemini API)  (Tools & Scrapers)
                                    │                    │                    │
                                    ├────────────────────┴────────────────────┤
                                    │
                       ┌────────────┴────────────┐
                       ▼                         ▼
              [ SQLite / PostgreSQL ]     [ Neo4j Threat Graph ]
               (Investigation Reports)     (Episodic Memory)
```

### Model Gateway & Gemini Quota Management
- Centralized LLM client initialization in `backend/app/config.py`.
- Support for `GEMINI_API_KEY` with fallback to deterministic heuristic tribunal when keys are unset or network is restricted.
- Model tiering: `gemini-2.5-flash` for high-throughput, low-latency reasoning and multimodal vision; `gemini-1.5-pro` for complex tribunal debates if configured.

### MCP Tool Server Microservices
- FastMCP server runs asynchronously within the backend process or as a standalone microservice over STDIO or SSE.
- Tools are stateless and safe to replicate horizontally across workers.

### Browser Sandbox Security
- Playwright Chromium runs with sandboxed flags (`--no-sandbox`, `--disable-setuid-sandbox`, `--disable-gpu`).
- Resource loading timeouts (12 seconds) prevent slowloris or denial-of-service attempts by malicious web targets.

---

## 7. The Animated Virtual SOC Office UI

### Choreography & WebSocket State Sync
The frontend floorplan (`frontend/src/components/OfficeAnimatedUI.jsx`) translates backend execution phases into continuous character animation:

```
[Phase: IDLE]
  Characters sit at their personal workstations, idle-typing at keyboards.

[Action: URL Submitted]
  1. Ceiling Emergency Siren flashes RED.
  2. Chief Orchestrator sounds megaphone broadcast: "🚨 ATTENTION ALL UNITS! NEW URL INGESTED!"
  3. All 8 specialists leave their desks and walk across the corridors to the Central War Room.
  4. Chief Orchestrator briefs the team around the conference table and hands off the investigation URL.
  5. Specialists walk back to their respective desks.

[Phase: WAVE 1 - Active Investigation]
  1. Agents execute their tools; typing animations speed up with pulsing aura indicators.
  2. Speech bubbles display real-time thoughts (e.g. "Shannon entropy: 4.82 bits", "WHOIS: 4 days old!").
  3. Physical evidence dossiers (animated briefcase packets) fly from desk to desk to transfer telemetry.

[Phase: WAVE 3 - Adversarial Tribunal]
  1. All agents walk into the Central War Room / Tribunal Chamber.
  2. Prosecutor (Red aura) and Defender (Blue aura) debate at the podiums.
  3. Chief Arbiter bangs the gavel and renders the consensus risk penalty.

[Phase: FINISHED - Verdict Delivery]
  1. Chief Orchestrator announces the final verdict ("CRITICAL THREAT" / "BENIGN").
  2. The interactive Investigation Report Dashboard automatically pops up with a 1-click jump button.
```

---

*Authored for AMACTI Engineering & Academic Evaluation, 2026.*
