# SentinelRCA: Autonomous Neuro-Symbolic SRE Engine

SentinelRCA is an autonomous neuro-symbolic Site Reliability Engineering (SRE) engine that detects production regressions, localizes root causes via AST analysis and Git blame, validates candidate patches via Test-Driven Remediation (TDR), and safely deploys verified fixes through a 95%/5% canary proxy.

---

## System Architecture

The platform separates deterministic systems telemetry (`0% LLM`) from bounded patch synthesis (`LLM`) to guarantee zero-hallucination defect localization and bounded blast radius.

```mermaid
flowchart LR
    subgraph DeterministicLayer ["Deterministic Layer (0% LLM)"]
        direction TB
        Prober["Canary Prober<br/>(Sub-25ms Synthetic Sweeps)"]
        OTel["OTel Correlator<br/>(Trace ID + Stack Frames)"]
        ASTSlicer["AST Slicer<br/>(FunctionDef Node Extraction)"]
        GitResolver["Git Resolver<br/>(git blame + culprit SHA)"]
        Sandbox["Pytest Sandbox Gate<br/>(Ephemeral Isolated Exec)"]
        Router["Nginx / Proxy Router<br/>(95% Stable / 5% Canary)"]
    end

    subgraph NeuralLayer ["Neural Layer (Targeted LLM)"]
        direction TB
        Synthesizer["TDR & Patch Synthesizer<br/>(Context bounded strictly to:<br/>AST slice + frame + culprit diff)"]
    end

    subgraph TargetApp ["Target Microservice (:8001)"]
        Service["FastAPI Server<br/>(backend/server.py)"]
    end

    Service -->|HTTP Probes| Prober
    Prober -->|5xx Anomaly| OTel
    OTel -->|Failing Frame| ASTSlicer
    ASTSlicer -->|Target Node| GitResolver
    GitResolver -->|Context Payload| Synthesizer
    Synthesizer -->|Reproduction Test + Patch| Sandbox
    Sandbox -->|Verified Diff| Router
    Router -->|5% Canary Verification| Service
```

### Layer Responsibility

* **Deterministic Layer (`0% LLM`):**
  * **Synthetic Canary Prober:** Executes blackbox HTTP sweeps against onboarded microservice endpoints every 15 seconds.
  * **OpenTelemetry Frame Parser:** Ingests distributed trace spans and isolates the exact failing file and line number.
  * **Python AST Call-Graph Slicer:** Uses `ast.parse` to extract only the enclosing `FunctionDef` or `AsyncFunctionDef` node, dropping 94% of unneeded file context.
  * **Git Blame Resolver:** Runs `git blame` against the sliced line range to identify the culprit commit SHA, author, and commit message.
  * **Ephemeral Pytest Sandbox Gate:** Executes auto-generated reproduction tests and regression suites before any code is modified on disk.
  * **Traffic Proxy Router:** Implements a 95% Stable / 5% Canary weighted split (via `nginx.conf` and `sre_platform/tools/local_traffic_proxy.py`) with `X-Force-Canary: true` header routing.
* **Neural Layer (`LLM`):**
  * **Bounded Patch & Test Synthesizer:** Receives strictly the sliced AST code block, stack trace frame, and culprit unified diff (under 250 tokens total). Synthesizes an exact minimal diff and a reproduction test case.

---

## Core Engineering Mechanisms

### Dynamic Onboarding & Endpoint Introspection
* Onboarding operates via AST decorator parsing and runtime OpenAPI schema synchronization.
* The engine inspects `backend/server.py`, traverses all `@app.get`, `@app.post`, `@app.put`, and `@app.delete` decorator nodes, and cross-references `/openapi.json`.
* Discovered routes (17 endpoints on the target service) are categorized into `CORE`, `ALIAS`, and `DOCS`, registering them into continuous synthetic monitoring without manual configuration.

### Test-Driven Remediation (TDR)
* Candidate patches are never applied directly to source code without execution proof.
* When an incident occurs, the TDR engine (`sre_platform/tools/tdr_engine.py`) synthesizes a dedicated reproduction test (`tests/test_reproduce_<incident_id>.py`) asserting expected `200 OK` status and response schema.
* **Closed-Loop Verification Requirement:**
  1. The reproduction test must **FAIL** on the unpatched codebase (confirming reproduction of the incident).
  2. The candidate patch is applied inside an isolated sandbox environment.
  3. The reproduction test and full test suite must **PASS** on the patched code.
  4. Any patch that fails this two-pass check is rejected immediately.

### Blast Radius Containment & Safety Gates
* **Isolated Git Worktree Deployment:** Patches are committed to a temporary branch (`sentinel/fix-<incident-id>`) inside an isolated Git worktree (`./canary_worktree`).
* **Weighted Canary Traffic Proxy:** Live traffic routes 95% to `app-stable` (:8001) and 5% to `app-canary` (:8002). Synthetic canary verification sweeps probe the canary instance using `X-Force-Canary: true`.
* **Zero-Downtime Auto-Promotion:** Only after all 17 canary endpoint probes verify 100% healthy is the branch automatically promoted and merged into `origin/main`.
* **Circuit Breaker Fallback:** If an endpoint experiences >=2 failed remediation attempts within a 1-hour sliding window, the circuit breaker trips to `OPEN`. LLM synthesis is locked, and the engine automatically executes a deterministic `git revert <culprit-sha>` to restore the last known healthy state.

---

## Evaluation Benchmarks

The platform was evaluated against a 20-scenario fault-injection benchmark suite reproducing production FastAPI microservice defects (schema drift, missing imports, NoneType attribute errors, unhandled exceptions, and concurrency deadlocks).

| Metric | Single-LLM Naive Prompting | Multi-Agent (No Sandbox Gate) | SentinelRCA (Neuro-Symbolic) |
| :--- | :--- | :--- | :--- |
| **Root Cause Localization Accuracy** | 50.0% | 100.0% | **100.0%** |
| **Patch Pass@1 Rate** | 15.0% | 75.0% | **100.0%** |
| **Mean Time to Remediation (MTTR)** | 1,246.5s (~20.7 min) | 339.8s (~5.6 min) | **1.81s** |
| **Average Tokens per Incident** | 3,450 tokens | 5,700 tokens | **225 tokens** |
| **Average Cost per Incident** | $0.0518 | $0.0855 | **$0.0034** |
| **Production Blast Radius** | Direct push to main | Pull Request (manual merge) | **95/5 Canary Gate + Auto-Rollback** |

### Reproducing Benchmark Results

Run the benchmark evaluation suite via the CLI runner:

```bash
python agentic-sre-platform/sre_platform/evals/swebench_runner.py
```

---

## Quickstart (Local Setup)

### Prerequisites
* Python 3.11+ (Python 3.14 virtual environment located at `D:\RCA\venv`)
* Node.js 18+ and npm
* Git

### Environment Variables
Configure the following in `.env` (or pass as environment variables):

```env
GEMINI_API_KEY=your_gemini_api_key_here
ALERT_EMAIL_RECIPIENT=rskothawade02@gmail.com
OTEL_EXPORTER_OTLP_ENDPOINT=http://localhost:4318
```

### Local Launch (Standalone Mode)

Run the single-command launcher to initialize the target microservice, control plane, background SRE daemon, and UI:

```powershell
& "D:\RCA\venv\Scripts\python.exe" "D:\RCA\agentic-sre-platform\run_option_a.py"
```

This starts:
* **Target Microservice:** `http://127.0.0.1:8001` (FastAPI + 17 endpoints)
* **SRE Control Plane API:** `http://localhost:8000` (FastAPI + SSE Stream)
* **Developer Mission Control Dashboard:** `http://localhost:8000/dashboard`
* **React / Vite Frontend Server:** `http://localhost:5173`

### Docker Compose Launch

Alternatively, launch the containerized stack:

```bash
docker compose up --build
```


---

## Documentation Index

* **Live Demonstration Playbook:** [DEMO_SCRIPT.md](DEMO_SCRIPT.md) -- Step-by-step 2-minute live demo sequence from onboarding to fault injection and rollback.
* **Technical Interview Guide:** [INTERVIEW_PREP_DEEP_DIVE.md](INTERVIEW_PREP_DEEP_DIVE.md) -- 19 deep systems engineering questions and answers covering AST slicing, canary gates, TDR verification, and failure modes.
