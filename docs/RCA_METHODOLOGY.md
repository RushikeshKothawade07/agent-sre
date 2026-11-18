# SentinelRCA — Root-Cause Analysis Methodology & Verification Guardrails

This document details the scientific and engineering methodology underpinning **SentinelRCA**'s incident investigation engine.

---

## 1. The Failure Modes of Naive LLM Incident Assistants

Standard AI coding assistants and single-prompt LLM agents suffer from well-documented, catastrophic failure modes when applied to complex distributed systems incidents:

### Failure Mode 1: Recency Bias & The "Innocent Commit" Trap
- **The Problem**: Naive LLMs naturally assume the most recent Git commit caused the failure.
- **The Trap (Scenario D)**: An upstream third-party payment provider goes down with HTTP 503. Minutes earlier, an engineer committed a benign typo fix to `README.md`. A naive LLM blames the `README.md` commit for the payment outage because it was the most recent change.
- **SentinelRCA Solution**: The `ChangeAnalyzer` and `TemporalCorrelator` verify whether the commit touches any file in the traceback or any function connected via the static AST call graph. If the commit is disconnected, it is formally disqualified as the root cause.

### Failure Mode 2: Evidence Hallucination & Plausible Fiction
- **The Problem**: When prompted with partial stack traces, LLMs frequently fabricate commit SHAs (e.g. `c0ffee1`), out-of-bounds line numbers (e.g. line 950 in a 200-line file), or non-existent configuration keys.
- **SentinelRCA Solution**: **Layer 1 Deterministic Critic**. Before any diagnostic conclusion is accepted, SentinelRCA programmatically validates every cited commit against the actual local Git object database, opens the cited file on disk, verifies the line range, and confirms trace span existence. Any hallucinated reference triggers an immediate, non-negotiable rejection.

### Failure Mode 3: Confusing Initiating Causes with Downstream Symptoms
- **The Problem**: In a cascading failure, downstream services log the vast majority of error traces. A naive LLM blames the service emitting the most error logs.
- **The Trap (Scenario E)**: Upstream payment latency causes checkout connection pools to time out. The database pool throws 500 errors. A naive LLM concludes "The database is broken."
- **SentinelRCA Solution**: The `DependencyAnalyzer` and `RuntimeAnalyzer` reconstruct the temporal sequence of distributed spans, identifying that the payment span slowed down *prior* to the database pool acquisition timeouts.

### Failure Mode 4: Compulsive Fabrication (Never Saying "I Don't Know")
- **The Problem**: Standard LLMs are trained to provide helpful answers even when evidence is completely ambiguous or missing, leading to confident, fabricated root causes.
- **SentinelRCA Solution**: Explicit `INCONCLUSIVE` state governance. When telemetry lacks stack traces, commits are absent, and dependencies report healthy (Scenario J), SentinelRCA deliberately returns `status: INCONCLUSIVE`, confidence $\le 0.35$, and enumerates the missing evidence required for human investigation.

---

## 2. The Two-Layer Verification Engine

SentinelRCA separates verification into two distinct, decoupled architectural layers:

```mermaid
flowchart TD
    Draft[Synthesized Draft RCA Report] --> L1{Layer 1: Deterministic Validator}
    
    subgraph Layer1 ["Layer 1: Deterministic Python Programmatic Checks"]
        C1[Commit SHA Exists in Local Git Log?]
        C2[File Path Exists on Physical Disk?]
        C3[Line Number Within Actual File Bounds?]
        C4[Trace ID & Span ID Exist in live_traces.jsonl?]
        C5[Changed File AST-Reachable from Entrypoint?]
    end

    L1 --> C1
    C1 -->|Pass| C2
    C2 -->|Pass| C3
    C3 -->|Pass| C4
    C4 -->|Pass| C5
    C5 -->|All Passed| L2{Layer 2: Semantic Critic}
    C1 -->|Fail| RejectL1[Reject Draft: Cite Hallucination Error]
    C2 -->|Fail| RejectL1
    C3 -->|Fail| RejectL1
    C4 -->|Fail| RejectL1
    C5 -->|Fail| RejectL1

    subgraph Layer2 ["Layer 2: Semantic Causal Evaluation"]
        S1[Symptom vs. Initiating Cause Discrimination]
        S2[Innocent Documentation Commit Protection]
        S3[Confidence vs. Evidence Volume Calibration]
    end

    L2 --> S1
    S1 -->|Pass| S2
    S2 -->|Pass| S3
    S3 -->|Pass| Accept[Accept & Publish Final RCA Report]
    S1 -->|Fail| RejectL2[Reject Draft: Bounded Revision Loop]
    S2 -->|Fail| RejectL2
    S3 -->|Fail| RejectL2

    RejectL1 --> Loop{Retry Count < 2?}
    RejectL2 --> Loop
    Loop -->|Yes: Increment Retry| ReSynthesize[Re-Synthesize with Rejection Feedback]
    Loop -->|No: Max Retries Exceeded| Inconclusive[Force INCONCLUSIVE Report]
```

---

## 3. Evidence Aggregation & Transparent Confidence Scoring

Confidence is never an arbitrary number pulled from an LLM prompt. SentinelRCA calculates a deterministic confidence score based on physical evidence corroboration:

### Confidence Formula

$$\ C = \min\left(1.0, \; w_{\text{cat}} \cdot \left[ b + \sum_{i=1}^{k} \alpha_i \cdot r_i - \sum_{j=1}^{m} \beta_j \right]\right) \$$

Where:
- $\ b = 0.30 \$ (base prior for observed anomaly).
- $\ \alpha_i \$ is the weight for supporting evidence item $i$ (e.g. stack trace = 0.25, AST reachability = 0.20, config differ = 0.30, dependency probe = 0.25).
- $\ r_i \$ is the reliability score (`high` = 1.0, `medium` = 0.7, `low` = 0.4).
- $\ \beta_j \$ is the penalty for contradicting evidence or missing telemetry.
- $\ w_{\text{cat}} \$ is a category-specific scaling factor (forced $\le 0.35$ for `insufficient_evidence`).

### Output Structure

Every verified report contains:
1. **Primary Root Cause**: Grounded statement citing physical file, line, or upstream service.
2. **Initiating Component**: First component in the failure propagation sequence.
3. **Evidence Citations**: Array of verifiable `Evidence` objects with source references (`git:9b33dae`, `file:checkout/app.py#L226`, `otel_span:00f067aa0ba902b7`).
4. **Alternative Hypotheses**: Ranked competing hypotheses explaining why alternative causes were ruled out.
5. **Confidence Explanation**: Plain-English breakdown of supporting signals and remaining uncertainties.
6. **Recommended Remediation**: Allowlisted safe action (`revert_commit`, `restore_config`, `reset_fault`).
