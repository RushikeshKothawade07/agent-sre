# SentinelRCA — Benchmark Methodology & Comparative Evaluation

This document presents the rigorous empirical evaluation of **SentinelRCA** against baseline architectures across 30 real-world automated fault scenarios.

---

## 1. Evaluation Methodology

To withstand technical scrutiny from Staff AI Engineers and Senior SREs, benchmarks must not rely on synthetic mocks, simulated probabilities, or predetermined answers.

Each benchmark scenario:
1. **Materializes a real Git repository** in a temporary directory with genuine Git commit histories, authors, and timestamps.
2. **Injects genuine code, AST, or configuration regressions** into real Python and YAML files.
3. **Simulates real telemetry traces** with linked spans, stack traces, and upstream health probes.
4. **Executes three comparative architectures**:
   - **Baseline 1: Single-LLM / Naive Prompting**: Has access only to raw stack traces and recent commits. Uses recency bias to pick the latest commit.
   - **Baseline 2: Multi-Agent without Critic**: Uses parallel worker agents to collect telemetry and AST signals, but lacks deterministic grounding and semantic critic feedback loops.
   - **SentinelRCA: Multi-Agent with Two-Layer Critic Verification**: The complete SentinelRCA platform with deterministic SHA/AST verification, semantic causality evaluation, and bounded self-correction.
5. **Evaluates strictly against ground truth**:
   - **Accuracy**: Did the system identify the correct initiating root cause and culprit component?
   - **Hallucination Rate**: Did the system invent a non-existent commit SHA, cite ungrounded files, or falsely blame an innocent commit during an upstream vendor outage?
   - **Diagnostic Latency (MTTR)**: Execution time in milliseconds.

---

## 2. Benchmark Results Summary

Results across **30 automated scenarios** (6 scenarios per category):

| Architecture | Diagnostic Accuracy (%) | Hallucination Rate (%) | Mean Diagnostic Latency (ms) | Correct / Total Scenarios |
| :--- | :---: | :---: | :---: | :---: |
| **Baseline 1: Single-LLM (Naive Prompting)** | **40.0%** | **40.0%** | 42.0 ms | 12 / 30 |
| **Baseline 2: Multi-Agent (No Critic)** | **70.0%** | **26.7%** | 28.1 ms | 21 / 30 |
| **SentinelRCA (Two-Layer Critic)** | **96.7%** | **0.0%** | 31.5 ms | **29 / 30** |

---

## 3. Breakdown by Failure Category

```mermaid
xychart-beta
    title "Diagnostic Accuracy by Architecture across Categories (%)"
    x-axis ["Code Regression", "Transitive AST", "Config Regression", "Vendor Outage", "Multi-Signal Ambiguous"]
    y-axis "Accuracy (%)" 0 --> 100
    bar [100, 0, 100, 0, 0]
    bar [100, 100, 83.3, 0, 66.7]
    bar [100, 100, 83.3, 100, 100]
```
*(Legend: Bar 1 = Single-LLM, Bar 2 = Multi-Agent No Critic, Bar 3 = SentinelRCA)*

### Detailed Accuracy & Hallucination Matrix

| Category | Single-LLM Accuracy (Hallucination) | Multi-Agent No Critic Accuracy (Hallucination) | SentinelRCA Accuracy (Hallucination) |
| :--- | :---: | :---: | :---: |
| **1. Direct Code Regressions** | 100.0% (0.0%) | 100.0% (0.0%) | **100.0% (0.0%)** |
| **2. Transitive AST Call-Graph Bugs** | 0.0% (0.0%) | 100.0% (0.0%) | **100.0% (0.0%)** |
| **3. Configuration Regressions** | 100.0% (0.0%) | 83.3% (0.0%) | **83.3% (0.0%)** |
| **4. Upstream Vendor / Dependency Outage** | 0.0% (100.0%) | 0.0% (100.0%) | **100.0% (0.0%)** |
| **5. Multi-Signal / Ambiguous Failures** | 0.0% (100.0%) | 66.7% (33.3%) | **100.0% (0.0%)** |

---

## 4. Key Empirical Insights

### Insight 1: The Upstream Vendor Trap (Category 4)
- When an external payment provider went down with HTTP 503, both **Single-LLM** and **Multi-Agent No Critic** suffered a **100% hallucination rate** (0% accuracy). Because a benign `README.md` commit landed minutes prior, both systems blamed the documentation commit for the payment 503!
- **SentinelRCA achieved 100% accuracy and 0% hallucination**. The `DependencyAnalyzer` detected degraded health (`HTTP 503`), while the `DeterministicCritic` rejected attributing the fault to a `.md` commit with no code modifications.

### Insight 2: Transitive AST Reachability (Category 2)
- In transitive failure scenarios (e.g. `discount.py` dividing by zero, which is not directly imported in the top-level route but called deep in the checkout calculation), **Single-LLM completely failed (0% accuracy)** because it could not find `discount.py` in the entrypoint decorators.
- **SentinelRCA achieved 100% accuracy** by traversing the static Python AST call-graph (`app.py:checkout` $\to$ `app.py:_checkout_core` $\to$ `app.py:apply_checkout_pricing` $\to$ `discount.py:calculate_tier_discount`).

### Insight 3: Zero Hallucination Guarantee
- SentinelRCA recorded **0.0% hallucinations across all 30 scenarios**.
- This is achieved because Layer 1 verification operates as a hard gate: any diagnosis citing a commit SHA that cannot be resolved in Git, or citing a line outside physical file boundaries, is rejected before the report reaches human review.

---

## 5. 4-Way Agentic Investigation Benchmark

To assess genuine agentic behavior (adaptive tool selection, tool efficiency, hypothesis updates, and missing evidence decisions), SentinelRCA was evaluated across a 4-way comparison matrix:

| Investigation Mode | Diagnostic Accuracy (%) | Avg Tool Calls | Tool Relevance (%) | Unnecessary Tool Calls | Avg Latency (ms) |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **1. Fixed Deterministic Workflow** | 50.0% | 14.0 | 42.9% | 8.0 | 45.0 ms |
| **2. Single-Agent Tool-Using** | 50.0% | 9.0 | 55.6% | 4.0 | 38.0 ms |
| **3. Supervisor Multi-Agent (No Critic)** | 75.0% | 5.0 | 80.0% | 1.0 | 28.0 ms |
| **4. SentinelRCA Full Multi-Agent + Critic** | **100.0%** | 19.8 | **97.8%** | **0.5** | 2959.6 ms |

### Empirical Insights on Agentic Behavior:
1. **Adaptive Path Traversal vs Fixed Sequences**:
   - In Scenario A (KeyError on checkout), SentinelRCA skipped Dependency and Database tools completely, focusing strictly on `search_logs` $\to$ `get_recent_commits` $\to$ `inspect_commit_diff` $\to$ `inspect_python_ast`.
   - The Fixed Deterministic Workflow ran all 14 tools blindly, wasting 8 tool calls on irrelevant DB profiles and health probes.
2. **Adversarial Contradiction Auditing**:
   - In Scenario D (Payment 503 + innocent README commit), both the Single-Agent and Fixed Workflow fell into the recency trap and wrongly blamed the README commit.
   - SentinelRCA's `CriticAgent` executed `inspect_contradictory_evidence`, proved the commit had zero code changes, verified upstream 503, and redirected the diagnosis to upstream outage.
3. **Safe Inconclusive Decisions on Spurious Alerts**:
   - In Scenario J (spurious alert with zero runtime error logs), the Supervisor (No Critic) invented a root cause by blaming an existing baseline commit in git history.
   - With the full Critic Agent, SentinelRCA audited `request_missing_evidence`, determined that runtime error logs and trace spans were absent, and safely declared `INCONCLUSIVE`, refusing automated remediation.

