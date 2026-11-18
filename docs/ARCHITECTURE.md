# SentinelRCA — System Architecture & Component Design

**SentinelRCA** is an evidence-driven, autonomous incident investigation, root-cause analysis (RCA), and verified remediation platform. It replaces probabilistic hallucination with deterministic verification, multi-signal evidence provenance, and hermetic sandbox execution.

---

## 1. High-Level System Architecture

SentinelRCA is structured into modular layers designed to mirror modern production observability and site reliability engineering workflows:

```mermaid
flowchart TD
    subgraph UI ["Control Plane (Port 5173 / 8002)"]
        FE[React SRE Control Plane]
        API[FastAPI Backend & Event Bus]
        DB[(SQLite / SQLAlchemy Store)]
    end

    subgraph VictimCluster ["Victim Microservices Cluster"]
        Checkout[Checkout Service :8001]
        Payment[Payment Gateway :8003]
        Inventory[Inventory Service :8004]
    end

    subgraph TelemetryPipeline ["OpenTelemetry & Trace Pipeline"]
        W3C[W3C TraceContext Propagator]
        OTelExporter[OpenTelemetry In-Process Exporter]
        TraceLog[(live_traces.jsonl)]
    end

    subgraph InvestigationEngine ["LangGraph Reasoning & Critic Engine"]
        Detector[Sliding Window Anomaly Detector]
        Aggregator[Evidence Aggregator Node]
        Synthesizer[RCA Synthesizer Node]
        CriticL1[Deterministic Critic (Layer 1)]
        CriticL2[Semantic Critic (Layer 2)]
    end

    subgraph RemediationEngine ["Remediation & Health Sandbox"]
        Gate{Human SRE Approval}
        Sandbox[Isolated Git Worktree Sandbox]
        Burst[Synthetic Traffic Burst Verifier]
    end

    FE -->|HTTP / SSE Stream| API
    API -->|Persist Audit Trails| DB
    Checkout -->|W3C traceparent| Payment
    Checkout -->|W3C traceparent| Inventory
    Checkout --> OTelExporter
    Payment --> OTelExporter
    Inventory --> OTelExporter
    OTelExporter --> TraceLog
    TraceLog --> Detector
    Detector -->|Trigger Breach| Aggregator
    Aggregator --> Synthesizer
    Synthesizer --> CriticL1
    CriticL1 -->|Pass| CriticL2
    CriticL1 -->|Fail / Retry| Synthesizer
    CriticL2 -->|Pass| Gate
    CriticL2 -->|Fail / Retry| Synthesizer
    Gate -->|Approved| Sandbox
    Sandbox -->|Promote & Test| Burst
    Burst -->|Verified Healthy| DB
```

---

## 2. Microservices Architecture & Distributed Tracing

The victim application represents a distributed e-commerce architecture across 3 decoupled services:

1. **Checkout Service (`:8001`)**:
   - Primary API gateway for customer order processing (`POST /checkout`).
   - Dynamic code hashing via `_compute_code_hash()` detects code mutations and hot-reloads runtime modules without server restarts.
   - Reads database connection pool timeout from `config.yaml` (`db_pool_timeout_ms`).
   - Injects OpenTelemetry W3C `traceparent` headers into downstream requests.

2. **Payment Gateway (`:8003`)**:
   - Decoupled payment processing service (`POST /charge`, `GET /health`).
   - Extracts W3C `traceparent` from headers and creates linked child spans.
   - Supports 4 operational runtime modes:
     - `normal`: Latency 15ms, HTTP 200.
     - `high_latency`: Latency 850ms, HTTP 200.
     - `intermittent_failure`: 20% probabilistic HTTP 500.
     - `outage_503`: Constant HTTP 503 Bad Gateway.

3. **Inventory Service (`:8004`)**:
   - Stock reservation service (`POST /reserve`, `GET /health`).
   - Extracts W3C trace context and participates in distributed traces.

### Distributed Tracing Format

Spans follow the OpenTelemetry specification and are emitted to `victim_services/live_traces.jsonl`:
```json
{
  "record_type": "otel_span",
  "name": "checkout_transaction",
  "context": {
    "trace_id": "4bf92f3577b34da6a3ce929d0e0e4736",
    "span_id": "00f067aa0ba902b7",
    "trace_state": "[]"
  },
  "parent_id": null,
  "start_time": "2026-11-13T01:00:00.000000Z",
  "end_time": "2026-11-13T01:00:00.045000Z",
  "duration_ms": 45.0,
  "status_code": "OK",
  "attributes": {
    "http.method": "POST",
    "http.route": "/checkout",
    "service.name": "checkout-service"
  }
}
```

---

## 3. Incident Lifecycle State Machine

SentinelRCA enforces an explicit, deterministic state machine with strict transition validation:

```mermaid
stateDiagram-v2
    [*] --> HEALTHY
    HEALTHY --> SUSPECTED : Transient Anomalies
    HEALTHY --> DETECTED : Threshold Breach
    SUSPECTED --> DETECTED : Sustained Errors
    SUSPECTED --> HEALTHY : Noise Cleared
    DETECTED --> INVESTIGATING : Auto / Manual Trigger
    INVESTIGATING --> DIAGNOSIS_READY : Critic Verified
    INVESTIGATING --> INCONCLUSIVE : Missing Evidence / Max Retries
    DIAGNOSIS_READY --> AWAITING_APPROVAL : Remediation Proposed
    AWAITING_APPROVAL --> REMEDIATING : Human SRE Approved
    AWAITING_APPROVAL --> REJECTED : Human SRE Rejected
    REMEDIATING --> VERIFYING_RECOVERY : Sandbox Fix Promoted
    REMEDIATING --> FAILED : Sandbox Revert Conflict
    VERIFYING_RECOVERY --> RESOLVED : 0% Error Rate & P95 SLA Met
    VERIFYING_RECOVERY --> FAILED : SLA Breach / Residual Errors
    RESOLVED --> [*]
```

### Transition Governance Rules

1. **Anti-Skipping**: An incident cannot jump directly from `DETECTED` to `RESOLVED` without undergoing investigation, approval, and verification.
2. **Deterministic Immutability**: All state transitions record `from_state`, `to_state`, `reason`, and a UTC timestamp in `incident_transitions`.
3. **Audit Trail**: Every remediation attempt records parameters, approval identity, sandbox logs, and synthetic burst telemetry in `remediation_audits`.

---

## 4. LangGraph Multi-Agent Investigation Architecture

When an incident triggers investigation, SentinelRCA supports two powerful LangGraph orchestration engines:

### 4.1 Genuinely Agentic Supervisor-Led Dynamic Investigation

Rather than a static, linear pipeline of LLM prompts, SentinelRCA implements a genuinely agentic, tool-using supervisor-worker loop:

```mermaid
flowchart TD
    START([Incident Alert Detected]) --> Sup[Supervisor Agent]

    Sup -->|1. Triage & select initial tool| Tel[Telemetry Agent]
    Sup -->|2. Investigate code & commits| Code[Code Agent]
    Sup -->|3. Probe upstream status| Dep[Dependency Agent]
    Sup -->|4. Profile slow queries & pools| Perf[Performance Agent]
    Sup -->|5. Adversarial cross-examination| Critic[Critic Agent]
    Sup -->|6. Formulate guarded patch| Rem[Remediation Agent]

    Tel -->|Intermediate Findings + DecisionRecord| Sup
    Code -->|Intermediate Findings + DecisionRecord| Sup
    Dep -->|Intermediate Findings + DecisionRecord| Sup
    Perf -->|Intermediate Findings + DecisionRecord| Sup
    Critic -->|Validation Verdict + DecisionRecord| Sup
    Rem -->|Remediation Proposal + DecisionRecord| Sup

    Sup -->|Sufficient verified evidence OR Inconclusive| Fin[Finalize RCA Report]
    Fin --> END([AWAITING_APPROVAL / INCONCLUSIVE])
```

#### Specialist Tool Suites (31 Real Tools)
1. **Telemetry Agent**: `query_metrics`, `search_logs`, `get_slow_traces`, `get_trace_details`, `compare_metric_windows`, `inspect_service_health`
2. **Code Agent**: `get_recent_commits`, `inspect_commit_diff`, `search_code`, `inspect_python_ast`, `inspect_configuration`, `find_relevant_code_references`
3. **Dependency Agent**: `inspect_service_dependencies`, `check_dependency_health`, `compare_dependency_latency`, `inspect_connection_failures`
4. **Performance Agent**: `inspect_slow_database_queries`, `run_safe_performance_benchmark`, `inspect_query_plan`, `profile_supported_application_operation`
5. **Critic Agent**: `validate_evidence_references`, `compare_hypotheses`, `inspect_contradictory_evidence`, `request_missing_evidence`
6. **Remediation Agent**: `inspect_candidate_files`, `generate_patch`, `inspect_patch_diff`, `run_tests`, `run_static_checks`, `run_performance_benchmark`, `request_guarded_commit`

#### Explicit Decision Records
Every specialist decision produces an auditable `DecisionRecord` persisting:
- `agent_name`, `timestamp`
- `current_observations`
- `hypotheses_considered`
- `tool_selected` & `tool_arguments`
- `tool_result_summary` & `tool_result_reference`
- `reason_for_selection` (explainability)
- `next_action`

### 4.2 Parallel Analysis Fan-Out & Two-Layer Critique (Milestone 3 Pipeline)

```mermaid
flowchart LR
    subgraph FanOut ["Parallel Analysis Fan-Out"]
        RTA[RuntimeAnalyzer: Logs & Spans]
        CHA[ChangeAnalyzer: Git & AST & Config]
        DPA[DependencyAnalyzer: Upstream Health]
    end

    subgraph FanIn ["Evidence Aggregation & Synthesis"]
        AGG[EvidenceAggregator: Deduplicate & Weight]
        HYP[HypothesisGenerator: Competing Hypotheses]
        SYN[RCASynthesizer: Grounded Root Cause]
    end

    subgraph TwoLayerCritique ["Verification Guardrails"]
        L1{Layer 1: Deterministic Critic}
        L2{Layer 2: Semantic Critic}
    end

    START([START]) --> RTA
    START --> CHA
    START --> DPA
    RTA --> AGG
    CHA --> AGG
    DPA --> AGG
    AGG --> HYP
    HYP --> SYN
    SYN --> L1
    L1 -->|Evidence physically verified| L2
    L1 -->|Hallucinated SHA or File| HYP
    L2 -->|Accepted| END([AWAITING_APPROVAL])
    L2 -->|Rejected / Inconclusive| HYP
```

---

## 5. Safe Remediation & Isolated Sandbox Architecture

Remediation is governed by zero-trust allowlisting and isolated Git worktrees:

```mermaid
sequenceDiagram
    participant SRE as Human SRE
    participant Coord as RemediationCoordinator
    participant Policy as RemediationPolicy
    participant Sandbox as WorktreeSandbox
    participant Git as victim_services Git
    participant Verifier as RecoveryVerifier

    SRE->>Coord: Approve Remediation (rem_id)
    Coord->>Policy: validate_action(action_type, parameters)
    Policy-->>Coord: Validated (Risk: MEDIUM)
    Coord->>Sandbox: setup()
    Note over Sandbox: git worktree add -b sb_branch sandbox_path HEAD
    Sandbox->>Sandbox: apply_action(revert_commit / restore_config)
    Sandbox->>Sandbox: verify_sandbox() [py_compile / YAML load]
    Sandbox-->>Coord: Verification Passed
    Coord->>Sandbox: promote_to_live()
    Sandbox->>Git: git revert --no-edit <sha>
    Sandbox->>Sandbox: cleanup() [git worktree remove --force]
    Coord->>Verifier: verify_health_burst(num_requests=20)
    Verifier->>Verifier: Check 0% errors & P95 < SLA
    Verifier-->>Coord: is_recovered=True
    Coord-->>SRE: Incident RESOLVED (Audit logged)
```

---

## 6. Concurrency & Reliability Guarantees

1. **State Isolation**: LangGraph checkpointers (`MemorySaver`) enforce thread isolation per incident ID, preventing cross-incident state leakage.
2. **Locking Discipline**: Telemetry appends and metrics updates use thread locks (`_LOG_LOCK`, `_METRICS_LOCK`) to prevent race conditions during traffic bursts.
3. **Bounded Revision Loop**: Semantic critique is strictly bounded by `max_retries = 2`. If evidence remains contradictory, the engine returns `INCONCLUSIVE` rather than looping indefinitely.
4. **Hermetic Worktree Cleanup**: The `WorktreeSandbox` uses asynchronous context management (`async with WorktreeSandbox(...)`) with guaranteed `finally` cleanup to prevent dangling branches or orphaned directories on disk.
