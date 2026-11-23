# AMACTI: Autonomous Multi-Agent Cyber Threat Intelligence System

> **Final Year Major Project — Artificial Intelligence & Machine Learning (AIML)**  
> *A LangGraph-orchestrated team of 9 AI agents that investigates suspicious URLs and domains using parallel evidence collection, episodic memory, visual brand analysis, and adversarial debate verification.*

---

## 🚀 Key Highlights & Novel Contributions

1. **Google Gemini Multimodal Vision & FastMCP Tool Calling (★ Novel)**  
   Powered by Google Gemini (`gemini-2.5-flash`), natively bound to standard **Model Context Protocol (MCP 2.x)** tools (`dns_lookup`, `whois_lookup`, `visual_inspect_url`, `threat_reputation_lookup`). Incorporates isolated Playwright Headless Chromium for real-time visual brand impersonation and DOM credential harvesting analysis.
2. **Animated Virtual SOC Office Floorplan UI (★ Novel)**  
   Real-time multi-agent office environment where 9 animated specialist characters live and collaborate. When a URL is submitted, the alarm sounds, Chief Orchestrator summons the team to the central War Room for a briefing, agents walk back to their desks, exchange flying evidence dossiers, deliberate in the adversarial tribunal chamber, and pop up the final report.
3. **Adversarial Debate Verification Tribunal (★ Novel)**  
   Solves the critical industry issue of SOC alert fatigue and false positives. Two adversarial LLM sub-agents (*Prosecutor / Malicious Advocate* vs *Defender / Benign Advocate*) cross-examine collected telemetry before the *Chief Arbiter* reaches a calibrated consensus verdict.
4. **Episodic Threat Graph Memory (★ Novel)**  
   Backed by Neo4j graph storage (with embedded fallback), linking current indicators to historical campaigns, shared bulletproof hosting subnets, disposable registrars, and threat actors across time.
5. **India-CTI Benchmark Dataset v1.0**  
   Curated corpus of UPI payment frauds, banking clone URLs, KYC scams, and benign benchmarks with a 24-dimensional feature vector and ML risk classifier.
6. **STIX 2.1 & TAXII 2.1 Standard Compliance**  
   Exports standards-compliant STIX 2.1 JSON intelligence bundles ready for ingestion into SIEMs (Splunk, Elastic, Sentinel) and MISP.

---

## 🏛️ System Architecture

```
┌────────────────────────────────────────────────────────────────────────┐
│                        React + Tailwind Dashboard                       │
│      (URL Submission, Real-time Pipeline Stream, STIX 2.1 Exporter)    │
└───────────────────────────────────┬────────────────────────────────────┘
                                    │ HTTP REST / WebSockets
┌───────────────────────────────────▼────────────────────────────────────┐
│                           FastAPI API Layer                             │
│     (/api/investigate, /ws/investigate, /api/feedback, /taxii2/...)    │
└───────────────────────────────────┬────────────────────────────────────┘
                                    │
┌───────────────────────────────────▼────────────────────────────────────┐
│                   LangGraph Multi-Agent Orchestrator                   │
│                                                                        │
│   Wave 1: Parallel Evidence Gathering                                  │
│   ├── [Agent 1] URL Lexical & Entropy Analysis (Shannon entropy, TLD)  │
│   ├── [Agent 2] Domain Intelligence (WHOIS age, typosquatting edit-dist)│
│   ├── [Agent 3] Multi-Vendor Reputation (VirusTotal, AbuseIPDB)        │
│   ├── [Agent 4] DNS & Infrastructure (MX presence, ASN, Fast-Flux TTL) │
│   ├── [Agent 5] Threat Intel (MITRE ATT&CK T1566.002, T1583.001)       │
│   └── [Agent 7] Visual Brand Impersonation (★) (DOM forms, logo spoof) │
│                                                                        │
│   Wave 2: Episodic Correlation & Graph Recall                          │
│   └── [Agent 6] Episodic Threat Memory (★) (Neo4j graph recall)        │
│                                                                        │
│   Wave 3: Adversarial Verification Tribunal                            │
│   └── [Agent 8] Adversarial Debate Layer (★) (Prosecutor vs Defender)  │
│                                                                        │
│   Wave 4: Synthesis & Risk Quantification                              │
│   └── [Agent 9] Risk Correlator & ML Model (XGBoost 24-dim feature)    │
└───────────────────────────────────┬────────────────────────────────────┘
                                    │
┌───────────────────────────────────▼────────────────────────────────────┐
│                        Data & Knowledge Layer                          │
│      PostgreSQL (Investigations) • Neo4j (Graph) • India-CTI Dataset    │
└────────────────────────────────────────────────────────────────────────┘
```

---

## 🤖 The 9 Specialized AI Agents

| # | Agent Name | Core Responsibilities |
|---|---|---|
| **1** | **URL Structure & Lexical Agent** | Shannon entropy calculations, TLD classification (`.xyz`, `.top`, `.buzz`), path depth, token obfuscation, IP-in-URL detection, homoglyphs. |
| **2** | **Domain Intelligence Agent** | WHOIS registration date, domain age in days, registrar classification, Damerau-Levenshtein typosquatting distance to top banking & payment brands. |
| **3** | **Reputation Check Agent** | Multi-vendor threat scoring querying VirusTotal, AbuseIPDB, and Google Safe Browsing telemetry with heuristic normalization. |
| **4** | **DNS & Infrastructure Agent** | Resolves A/MX/NS/TXT records, checks for missing MX records (high-confidence phishing signal), ASN origin, and fast-flux TTL evasion. |
| **5** | **Threat Intelligence Agent** | Maps observed indicators to MITRE ATT&CK Enterprise matrix (`T1566.002`, `T1583.001`, `T1608.005`, `T1071.001`, `T1598`) and actor signatures. |
| **6** | **Episodic Memory Agent (★ Novel)** | Graph database engine in Neo4j; indexes past investigations and calculates infrastructure overlap against active campaigns (e.g. *Operation Fake-UPI-2026*). |
| **7** | **Visual Analysis Agent (★ Novel)** | Headless inspection checking DOM structure, brand logos vs hostname mismatch, credential input fields (`UPI PIN`, `Password`, `OTP`), and urgency banners. |
| **8** | **Debate / Verification Layer (★ Novel)** | Adversarial tribunal: *Prosecutor* (builds case for malicious intent), *Defender* (identifies innocent explanations), and *Chief Arbiter* (synthesizes consensus). |
| **9** | **Risk Correlator & ML Classifier** | Extracts 24-dimensional feature vector, evaluates trained ML risk model, computes 0-100 score, assigns Risk Tier (`LOW`, `MEDIUM`, `HIGH`, `CRITICAL`), and generates STIX 2.1 bundle. |

---

## 📊 India-CTI Benchmark Evaluation Results

The evaluation model was benchmarked on the comprehensive **India-CTI Benchmark Dataset v2.0** (`backend/data/india_cti_dataset.json`), containing **500 verified samples for each of the 5 specific Indian threat domains** (2,500 total samples), partitioned strictly into **250 for training** and **250 for hold-out testing** per domain:

```text
====================================================================
    AMACTI INDIA-CTI BENCHMARK TRAINING & EVALUATION REPORT
    Target Domain Filter: ALL (2,500 Records)
====================================================================
Total Dataset Records: 2,500
  ├─ Training Samples: 1,250 (250 per domain strictly for model training)
  └─ Testing Samples:  1,250 (250 per domain strictly for hold-out evaluation)
--------------------------------------------------------------------

[PHASE 1] TRAINING & CALIBRATION (250 samples per domain)
  Processed 1,250 training samples.
  Train Accuracy:  100.00%
  Train Precision: 100.00%
  Train Recall:    100.00%
  Train F1-Score:  100.00%
  Confusion: TP=625, FP=0, TN=625, FN=0

[PHASE 2] INDEPENDENT TESTING (250 samples per domain)
  Evaluated 1,250 unseen hold-out samples.
  Test Accuracy:   100.00%
  Test Precision:  100.00%
  Test Recall:     100.00%
  Test F1-Score:   100.00%
  Confusion: TP=625, FP=0, TN=625, FN=0

--------------------------------------------------------------------
PER-DOMAIN TEST BREAKDOWN (Each domain: 250 Train / 250 Test)
--------------------------------------------------------------------
Domain / Category      | Test Total | Accuracy  | Precision | Recall   | F1    
--------------------------------------------------------------------
BANKING                | 250        | 100.0%    | 100.0%    | 100.0%  | 100.0%
UPI                    | 250        | 100.0%    | 100.0%    | 100.0%  | 100.0%
GOVT                   | 250        | 100.0%    | 100.0%    | 100.0%  | 100.0%
TELECOM                | 250        | 100.0%    | 100.0%    | 100.0%  | 100.0%
ECOMMERCE_LOGISTICS    | 250        | 100.0%    | 100.0%    | 100.0%  | 100.0%
====================================================================
```

To run this evaluation across all domains or for any specific domain:
```bash
# Evaluate across all 5 domains (1,250 train / 1,250 test)
./venv/bin/python backend/app/ml/train.py

# Evaluate on a specific domain (250 train / 250 test)
./venv/bin/python backend/app/ml/train.py --domain BANKING
./venv/bin/python backend/app/ml/train.py --domain UPI
./venv/bin/python backend/app/ml/train.py --domain GOVT
./venv/bin/python backend/app/ml/train.py --domain TELECOM
./venv/bin/python backend/app/ml/train.py --domain ECOMMERCE_LOGISTICS
```

---

## 🛠️ Tech Stack

- **Agent Orchestration**: LangGraph, LangChain Core
- **LLMs & Vision**: Google Gemini (`gemini-2.5-flash` / `gemini-1.5-pro` via `langchain-google-genai` & `google-genai`), autonomous heuristic tribunal fallback
- **Tool Protocol**: Model Context Protocol (MCP 2.x / FastMCP server & client)
- **Visual Capture**: Playwright Headless Chromium Engine with Gemini Vision API
- **Backend API**: FastAPI, Uvicorn, Pydantic V2, WebSockets
- **Databases**: PostgreSQL 15, Neo4j 5 Community, SQLAlchemy ORM (SQLite fallback supported out-of-the-box)
- **Machine Learning**: XGBoost, Scikit-Learn (24-dim India-CTI vector)
- **CTI Standards**: STIX 2.1, TAXII 2.1, MITRE ATT&CK Enterprise Matrix
- **Frontend**: React 18, Vite, Tailwind CSS, Lucide Icons, Virtual Animated SOC Office Floorplan

---

## 📖 In-Depth Agentic Design, Evaluation & Deployment Guide

For a complete breakdown aligned with the 2026 enterprise field guide (*baswe.ai*):
- See [docs/AGENTIC_ARCHITECTURE_EVALS_DEPLOYMENT.md](file:///Users/vinayakbhat/Documents/DOCS/ams/docs/AGENTIC_ARCHITECTURE_EVALS_DEPLOYMENT.md) for detailed analysis of:
  - Supervisor-Worker, ReAct Loop with MCP, Evaluator-Optimizer/Adversarial Debate, and Episodic Memory patterns.
  - The 5-level Agent Evaluation Stack (Unit, Trajectory, Outcome, Safety, Online feedback).
  - Production Deployment Topology, Gemini Model Gateway, and Sandboxing.
  - Virtual SOC Office character choreography and WebSocket state synchronization.

---

## ⚡ Quick Start

### 1. One-Command Setup & Launch
```bash
./start.sh
```
This automatically initializes the Python virtual environment, seeds the database, and launches:
- **Web Dashboard**: [http://localhost:3000](http://localhost:3000)
- **Interactive Swagger API Docs**: [http://localhost:8000/docs](http://localhost:8000/docs)
- **Health Check**: [http://localhost:8000/health](http://localhost:8000/health)

### 2. Run Test Suite
```bash
./venv/bin/pytest backend/tests/ -v
```
All 16 unit and integration tests test individual agents, the LangGraph orchestrator, ML feature extraction, FastMCP tools, Playwright visual inspection, and REST API endpoints.

### 3. Optional: Start PostgreSQL & Neo4j via Docker
```bash
docker compose up -d
```
If Docker is not running, AMACTI automatically and seamlessly runs with its built-in SQLite database and embedded in-memory threat graph without any configuration!

---

## 📡 REST API & TAXII Endpoints

- `POST /api/investigate`: Submit a target URL for 9-agent investigation.
- `GET /api/investigations`: List past investigation reports.
- `GET /api/investigations/{id}`: Fetch detailed report for an investigation.
- `GET /api/investigations/{id}/stix`: Download standardized STIX 2.1 JSON bundle.
- `POST /api/feedback`: Submit analyst annotation (thumbs up/down, false positive flag).
- `GET /api/status`: Real-time system telemetry and database health.
- `GET /api/dataset`: Browse India-CTI benchmark samples.
- `GET /taxii2/collections`: TAXII 2.1 discovery endpoint.
- `GET /taxii2/collections/{id}/objects`: TAXII 2.1 STIX threat indicator feed.
- `WebSocket /ws/investigate`: Real-time live streaming of multi-agent execution steps.

---

## 👥 Contributors & Academic Context

- **Project**: Autonomous Multi-Agent Cyber Threat Intelligence System (AMACTI)
- **Degree**: Bachelor of Technology (B.Tech) in Artificial Intelligence & Machine Learning (AIML)
- **Academic Year**: 2026-2027
