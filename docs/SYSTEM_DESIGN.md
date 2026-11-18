# SentinelRCA — Production System Design & Scalability

This document details the production engineering and system design considerations for scaling **SentinelRCA** from a local engineering laboratory into an enterprise-scale SRE observability and incident remediation platform.

---

## 1. Production Ingestion & Pipeline Architecture

In high-throughput cloud environments (100,000+ RPS), direct filesystem writing is replaced with a resilient distributed stream processing architecture:

```mermaid
flowchart LR
    subgraph Microservices ["Production Microservices"]
        AppA[Service A: Go]
        AppB[Service B: Java]
        AppC[Service C: Python]
    end

    subgraph OTelAgents ["Collector DaemonSets"]
        OTelDaemon[OpenTelemetry Collector DaemonSet]
    end

    subgraph StreamBuffer ["Distributed Event Streaming"]
        Kafka[(Apache Kafka / Redpanda Cluster)]
    end

    subgraph StorageEngine ["Analytical & Trace Storage"]
        ClickHouse[(ClickHouse Columnar DB: Logs & Metrics)]
        Tempo[(Grafana Tempo / Jaeger: Traces)]
        VectorDB[(Qdrant / Milvus: Incident Embeddings)]
    end

    subgraph SentinelWorkers ["SentinelRCA Engine"]
        StreamConsumer[Anomaly Detection Workers]
        Orchestrator[LangGraph RCA Workers]
    end

    AppA -->|gRPC / OTLP| OTelDaemon
    AppB -->|gRPC / OTLP| OTelDaemon
    AppC -->|gRPC / OTLP| OTelDaemon
    OTelDaemon -->|Batch Export| Kafka
    Kafka --> StreamConsumer
    Kafka --> ClickHouse
    Kafka --> Tempo
    StreamConsumer -->|Threshold Breach| Orchestrator
    Orchestrator -->|Vector Similarity Query| VectorDB
    Orchestrator -->|Historical Log Query| ClickHouse
```

### Components

1. **OpenTelemetry Collector DaemonSets**:
   - Runs on each Kubernetes node, capturing OTLP traces, metrics, and structured logs over gRPC/Protobuf.
   - Performs tail sampling to preserve 100% of error traces and anomalous latencies while sampling down redundant HTTP 200 health probes.

2. **Stream Ingestion (Kafka / Redpanda)**:
   - Partitioned by `service_id` and `trace_id`.
   - Guarantees ordered delivery and acts as a shock absorber during high-volume cascading outage events.

3. **ClickHouse Columnar Storage**:
   - Delivers sub-second query performance across billions of log lines and metric points.
   - Primary data engine queried by SentinelRCA's `LogInspector` and `MetricsInspector`.

---

## 2. Sliding Window Anomaly Detection at Scale

The production detection engine implements a multi-metric sliding window algorithm designed to eliminate false positives from transient network noise:

```mermaid
flowchart TD
    T[Incoming HTTP Telemetry Stream] --> W[Sliding Window: 30s Window, 5s Slide]
    W --> C1{Total Requests >= 20?}
    C1 -->|No| Suppress[Suppress Alert: Insufficient Sample Volume]
    C1 -->|Yes| C2{5xx Error Rate > 15%?}
    C2 -->|Yes| P1[Severity: CRITICAL / HIGH]
    C2 -->|No| C3{P95 Latency > SLA Threshold?}
    C3 -->|Yes| P2[Severity: HIGH - Latency Regression]
    C3 -->|No| Healthy[Status: HEALTHY]
    P1 --> Trigger[Trigger Incident & Dispatch RCA]
    P2 --> Trigger
```

### Mathematical Formulation

1. **Error Rate ($E_w$)**:
   $$\ E_w = \frac{\sum_{i=1}^{N_w} \mathbb{I}(\text{status}_i \ge 500)}{N_w} \$$
   Where $N_w$ is the total request count in window $w$. If $N_w < N_{\min}$ (e.g. 20 requests), the window is suppressed to prevent small-sample volatility.

2. **P95 Latency ($L_{95}$)**:
   Calculated using T-Digest or HdrHistogram over the sliding window for memory-efficient streaming quantile estimation.

3. **Dynamic Baselining**:
   Thresholds are continuously adjusted via seasonal decomposition ($Z = \frac{x - \mu_{\text{season}}}{\sigma_{\text{season}}}$) to prevent false alerts during predictable daily peak traffic surges.

---

## 3. High-Throughput LangGraph Orchestration & Concurrency

When a cluster experiences a massive cascading outage affecting dozens of services simultaneously, SentinelRCA enforces strict concurrency guardrails:

```mermaid
flowchart TD
    subgraph QueuePool ["Tenant Task Queue"]
        Q[Incident Priority Queue]
    end

    subgraph WorkerPool ["Worker Pool (Semaphore = 10)"]
        W1[Worker 1: LangGraph Run]
        W2[Worker 2: LangGraph Run]
        W3[Worker N: LangGraph Run]
    end

    subgraph CacheLayer ["Evidence & AST Cache"]
        RedisCache[(Redis Cache: Git Diffs & AST Graphs)]
    end

    Q -->|Pull Task| W1
    Q -->|Pull Task| W2
    Q -->|Pull Task| W3
    W1 <--> RedisCache
    W2 <--> RedisCache
```

### Concurrency Guarantees

1. **Async Bounded Concurrency**:
   - Worker execution is throttled via `asyncio.Semaphore(10)` to prevent LLM rate limit exhaustion (`429 Too Many Requests`).
2. **AST & Call-Graph Caching**:
   - Parsing Python ASTs across massive repositories is computationally expensive.
   - Abstract syntax trees are cached in Redis keyed by `(repo_path, commit_sha)`, reducing subsequent call-graph queries from 400ms to < 2ms.
3. **Hermetic State Checkpointing**:
   - Every agent node transition writes a checkpoint to PostgreSQL / DynamoDB using LangGraph's checkpointer interface.
   - If a worker crashes mid-investigation, a peer worker resumes from the exact last node without re-executing previously validated evidence checks.

---

## 4. Multi-Tenancy & Data Isolation

SentinelRCA separates enterprise customers using logical and cryptographic boundaries:

1. **Namespace Isolation**:
   - Telemetry logs, traces, and metrics are partitioned by `tenant_id` at the database index layer.
2. **Git Repository Credentials**:
   - OAuth and Personal Access Tokens (PATs) for GitHub/GitLab are stored encrypted using AWS KMS / HashiCorp Vault.
   - In-memory decrypted tokens are restricted to isolated ephemeral subprocess scopes and never logged or serialized into incident state.
3. **Worktree Sandboxing**:
   - Git worktrees are created in hermetic temporary filesystems (`/tmp/sandboxes/<incident_id>`) with strict POSIX permissions (`0700`).

---

## 5. Security & Access Control (RBAC)

Remediation actions in production require strict role-based access control:

| Role | View Incidents | Trigger RCA | Propose Fix | Approve Low-Risk Fix | Approve High-Risk Code Revert |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **Viewer** | ✅ | ❌ | ❌ | ❌ | ❌ |
| **On-Call SRE** | ✅ | ✅ | ✅ | ✅ | ❌ |
| **Staff SRE / Lead** | ✅ | ✅ | ✅ | ✅ | ✅ |

### Authorization Protocol

High-risk actions (e.g. reverting a core payment gateway commit) require dual-factor authorization or webhook approval from corporate Slack/PagerDuty before `approve_and_execute` is unlocked.
