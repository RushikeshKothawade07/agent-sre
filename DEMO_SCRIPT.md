# SentinelRCA Live Demonstration Script (2-Minute Playbook)

This document provides a repeatable, 2-minute live walkthrough script for SentinelRCA. It outlines exact commands, UI click sequences, and technical talking points from service onboarding through live outage remediation and RCA verification.

---

## Pre-Demo Reset Checklist

Execute the following commands in PowerShell from the repository root (`D:\RCA`) before beginning the demonstration:

```powershell
# 1. Reset target service server.py to clean HEAD
git -C "movie-recommendation" checkout backend/server.py

# 2. Reset active chaos injection and canary routing state via API
curl.exe -s -X POST "http://localhost:8000/api/canary/action" -H "Content-Type: application/json" -d "{\"action\": \"rollback\"}"
curl.exe -s -X POST "http://localhost:8000/admin/reset-all"

# 3. Verify target microservice health (Port 8001)
curl.exe -s "http://127.0.0.1:8001/health"
# Expected response: {"status":"healthy","service":"movie-recommendation","port":8001}

# 4. Open Developer Mission Control Dashboard in Chrome
Start-Process "http://localhost:8000/dashboard"
```

### Verification
* Dashboard status pill displays `Healthy` (Green).
* Traffic allocation displays `Stable: 100% | Canary: 0%`.
* Microservice Probes table displays `Showing 1-6 of 17 routes (Page 1/3)`.
* Autopilot toggle is set to `ON`.

---

## Act 1: Service Onboarding (0:00 - 0:25)

### On-Screen Actions
1. Open the browser to http://localhost:8000/dashboard (or http://localhost:5173).
2. Point to the top command bar: SentinelRCA wordmark, cluster: local-01, and Healthy badge.
3. Click the **Onboard Service** button in the top command bar to inspect the **Service Onboarding & AST Intelligence** modal:
   - Point out the active service: Movie Recommendation (BollyWise) at D:/RCA/movie-recommendation on port 8001 (17/17 routes probed).
   - Point out the 1-click presets and the form to onboard arbitrary local service repos into the AST knowledge base.
4. Close the modal (or press ESC) and inspect the left panel (**Microservice Probes**) with pagination (Page 1, Page 2, Page 3) and category filters (CORE, ALIAS, DOCS).

### Alternative CLI Onboarding Command
If demonstrating onboarding from a terminal, execute:

```powershell
curl.exe -s -X POST "http://localhost:8000/api/sre/onboard" `
  -H "Content-Type: application/json" `
  -d '{
    "app_name": "movie-recommendation",
    "repo_path": "D:/RCA/movie-recommendation",
    "entrypoint": "backend/server.py",
    "port": 8001
  }'
```

### Spoken Narration
> *"SentinelRCA operates on a neuro-symbolic architecture that combines deterministic static telemetry with targeted LLM remediation.*
>
> *During onboarding, the engine parses the Python AST of `backend/server.py` and syncs with the OpenAPI schema. It introspected all 17 routes--spanning core recommendation paths, catalog aliases, and documentation endpoints--and bound our continuous synthetic prober to sweep them every 15 seconds.*
>
> *Notice our UI design: flat monochrome cards, no emojis, and tabular figures so high-frequency streaming telemetry never jitters."*

---

## Act 2: Fault Injection & Sub-5s Detection (0:25 - 0:45)

### On-Screen Actions
1. In the top header, click the **Simulate Incident** dropdown.
2. Click **2. Regression Commit (git blame)** (or Scenario 1: Schema Drift).

*(Optional CLI Alternative)*:
```powershell
curl.exe -s -X POST "http://localhost:8000/api/chaos/inject" `
  -H "Content-Type: application/json" `
  -d "{\"scenario\": \"B\"}"
```

3. Watch the live dashboard update in real-time via Server-Sent Events (`/api/dashboard/stream`):
   * Status pill immediately switches to `Outage Detected` (Red pulse).
   * The failing route (`/health` or `/api/catalog`) turns red and **floats to the top of Page 1**.
   * Traffic Allocation bar activates the **95% Stable / 5% Canary** split.

### Spoken Narration
> *"I will now simulate a production incident by injecting a regression commit that removes critical FastAPI imports on the health route.*
>
> *Within sub-25 milliseconds, our blackbox prober catches the 500 error. Through Server-Sent Events, the failing route automatically prioritizes to the top of Page 1.*
>
> *Rather than dumping the entire repository into a generic LLM prompt, SentinelRCA triggers an automated 6-step remediation sequence on the right panel."*

---

## Act 3: Neuro-Symbolic Localization & TDR Gate (0:45 - 1:15)

### On-Screen Actions
1. Point to the **Remediation Pipeline** stepper on the right:
   * **STEP-01 (Telemetry Anomaly):** 500 Caught on `/health`.
   * **STEP-02 (AST Call-Graph & Stack Slice):** Correlated to `server.py:772`, extracting the enclosing `FunctionDef` node (23 lines).
   * **STEP-03 (Git Blame Culprit):** Pinpoints culprit commit SHA `9baa405` authored by `SentinelRCA Dev`.
   * **STEP-04 (Minimal Patch & TDR Synthesis):** Synthesizes reproduction test and targeted diff.
   * **STEP-05 (Isolated Sandbox Verification):** Pre-patch FAIL confirmed; post-patch PASS verified.
2. Click **STEP-04** or **STEP-05** to open the **Slide-Over Developer Drawer** (540px).
3. Click the **Pytest & TDR** tab:
   * Point out the badges: `Pre-Patch Check: FAILED (500 Caught)` and `Post-Patch Check: PASSED (200 OK)`.
   * Show the auto-generated `test_reproduce_incident.py` and the raw sandbox terminal output.

### Spoken Narration
> *"Here is the neuro-symbolic separation:*
>
> *Step 1 through 3 are 100% deterministic (`0% LLM`). OpenTelemetry frames isolate the exact file and line. Python's `ast` parser slices only the target function definition--cutting prompt tokens from 3,500 down to 225. `git blame` identifies the exact culprit commit.*
>
> *In Step 4 and 5, Test-Driven Remediation (TDR) takes over: SentinelRCA synthesizes a dedicated reproduction test. It executes the test against the unpatched code to confirm failure, applies the patch in an isolated ephemeral sandbox, and verifies that the test passes before anything touches disk."*

---

## Act 4: 5% Canary Verification & Auto-Promotion (1:15 - 1:45)

### On-Screen Actions
1. Observe **STEP-06** in the stepper: `5% Canary Rollout & Auto-Promotion`.
2. Point to the **Traffic Allocation** bar:
   * Explains traffic routing: 95% Stable (`app-stable:8001`) vs 5% Canary (`app-canary:8002`).
   * Canary verification sweeps execute using `X-Force-Canary: true`.
3. Watch the system automatically verify all 17 routes, promote the branch `sentinel/fix-<id>` to `origin/main`, and return the traffic bar to `Stable: 100% | Canary: 0%`.
4. The system status returns to `Healthy` (Green) without manual intervention.

### Spoken Narration
> *"SentinelRCA strictly enforces production blast radius containment. It never executes a direct `git push origin main`.*
>
> *The patch is deployed to an isolated Git worktree on a dedicated branch. Our traffic proxy splits live traffic 95% to stable and 5% to canary, probing the candidate container with `X-Force-Canary: true`.*
>
> *Only when all 17 endpoints verify 100% healthy across continuous synthetic cycles does the engine auto-promote and merge into main. Total MTTR: 1.81 seconds with zero customer downtime."*

---

## Act 5: Post-Mortem RCA & Safety Rollback Proof (1:45 - 2:00)

### On-Screen Actions
1. In the open Developer Drawer, click the **Diff & AST** tab:
   * Show the Culprit Commit box with the real Git SHA and author.
   * Show the Synthesized Minimal Patch box. Click **Copy Patch** (toast confirms clipboard copy).
   * Expand the **AST Call-Graph Slice** details accordion showing the extracted Python node.
2. In the top header, click the **Autopilot** toggle switch to set it to **OFF**.
   * Note the status changes to `OFF (Human Approval Gate)`.
   * Point out the manual **Promote Canary** and **Rollback** buttons that appear during canary verification.
3. Close the drawer with <kbd>ESC</kbd>.

### Spoken Narration
> *"Under the 'Diff & AST' tab, engineers get a clean post-mortem view: the culprit commit, the AST slice, and the verified minimal diff.*
>
> *If an organization requires human approval, Autopilot can be toggled OFF. The canary holds traffic at 5% and dispatches an urgent RCA report to the on-call engineer's inbox.*
>
> *Furthermore, if candidate code fails canary health checks--such as a concurrency deadlock--our circuit breaker trips, instantly terminates the worktree, and triggers an automated `git revert` to preserve production integrity.*
>
> *That is SentinelRCA: verified, bounded, zero-hallucination autonomous SRE."*
