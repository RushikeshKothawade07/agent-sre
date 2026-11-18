"""LangGraph specialized agent nodes for Autonomous RCA, Remediation, and Verification."""

from __future__ import annotations

import json
import logging
import os
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from dotenv import load_dotenv

load_dotenv()

from agents.state import IncidentState
from onboarding.graph_builder import load_topology_graph, query_knowledge_base
from telemetry.collector import collector
from tools.remediation_tools import (
    flush_redis_cache,
    reset_db_pool,
    restart_container,
    revert_bad_config,
)

logger = logging.getLogger("sre_platform.nodes")

TOPOLOGY_GRAPH_PATH = os.getenv("TOPOLOGY_GRAPH_PATH", "./data/topology_graph.json")
CHROMA_DB_PATH = os.getenv("CHROMA_DB_PATH", "./data/chroma_db")


def _get_llm():
    """Resolve configured LLM provider (Groq, Ollama, or deterministic fallback)."""
    provider = os.getenv("LLM_PROVIDER", "groq").lower()

    if provider == "groq":
        api_key = os.getenv("GROQ_API_KEY")
        if api_key and not api_key.startswith("your_"):
            try:
                from langchain_groq import ChatGroq
                model = os.getenv("GROQ_MODEL", "llama-3.3-70b-versatile")
                return ChatGroq(api_key=api_key, model=model, temperature=0.1)
            except Exception as e:
                logger.warning("Failed initializing Groq Chat model: %s", e)

    if provider == "ollama":
        try:
            from langchain_ollama import ChatOllama
            base_url = os.getenv("OLLAMA_BASE_URL", "http://localhost:11434")
            model = os.getenv("OLLAMA_MODEL", "llama3.1")
            return ChatOllama(base_url=base_url, model=model, temperature=0.1)
        except Exception as e:
            logger.warning("Failed initializing Ollama Chat model: %s", e)

    return None


def triage_node(state: IncidentState) -> dict[str, Any]:
    """
    TriageAgent Node:
    Summarizes the active anomaly window, identifies failing endpoints, and collects trace_ids.
    """
    t0 = time.perf_counter()
    incident_id = state.get("incident_id") or f"INC-{int(time.time())}"
    anomalies = state.get("anomalies", [])

    # Gather recent window telemetry
    err_count, trace_ids, endpoints = collector.get_window_error_count(seconds=20)
    if not trace_ids and anomalies:
        for a in anomalies:
            trace_ids.extend(a.get("sample_trace_ids", []))
            endpoints.extend(a.get("failing_endpoints", []))

    trace_ids = sorted(list(set(trace_ids)))
    endpoints = sorted(list(set(endpoints)))

    thought = {
        "agent": "TriageAgent",
        "action": "evaluate_anomaly_window",
        "output": f"Triaged incident {incident_id}. Found {err_count} recent 5xx errors across endpoints: {endpoints}. Extracted {len(trace_ids)} trace_ids.",
        "duration_ms": round((time.perf_counter() - t0) * 1000, 2),
    }

    return {
        "incident_id": incident_id,
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "trace_ids": trace_ids,
        "failing_endpoints": endpoints,
        "agent_thoughts": [thought],
    }


def trace_and_log_hunter_node(state: IncidentState) -> dict[str, Any]:
    """
    TraceLogHunter Node:
    Queries rolling ring buffer using extracted trace_ids to correlate cross-service failures.
    """
    t0 = time.perf_counter()
    trace_ids = state.get("trace_ids", [])
    correlated_chain: list[dict[str, Any]] = []

    # If trace_ids present, collect cross-container logs matching trace_ids
    if trace_ids:
        for t_id in trace_ids[:5]:
            chain_logs = collector.get_logs_by_trace_id(t_id)
            correlated_chain.extend(chain_logs)

    # Fallback to recent ERROR logs if no trace matches
    if not correlated_chain:
        correlated_chain = collector.get_recent_logs(limit=25, level="ERROR")

    # Sort chronologically
    correlated_chain = sorted(correlated_chain, key=lambda x: x.get("ts", ""))

    services_involved = sorted({l.get("service") for l in correlated_chain if l.get("service")})
    errors_detected = [l.get("msg", "") for l in correlated_chain if l.get("level") == "ERROR"]

    thought = {
        "agent": "TraceLogHunter",
        "action": "reconstruct_distributed_trace",
        "output": (
            f"Correlated {len(correlated_chain)} log lines across services: {services_involved}. "
            f"Key failure signatures: {errors_detected[:3]}"
        ),
        "duration_ms": round((time.perf_counter() - t0) * 1000, 2),
    }

    current_thoughts = list(state.get("agent_thoughts", []))
    current_thoughts.append(thought)

    return {
        "cross_service_trace": correlated_chain,
        "agent_thoughts": current_thoughts,
    }


def graph_topology_node(state: IncidentState) -> dict[str, Any]:
    """
    GraphTopologyAgent Node:
    Traverses NetworkX graph to identify deeper root-cause nodes and eliminate cascade noise.
    """
    t0 = time.perf_counter()
    G = load_topology_graph(TOPOLOGY_GRAPH_PATH)

    failing_endpoints = state.get("failing_endpoints", [])
    cross_logs = state.get("cross_service_trace", [])

    # Identify candidate root cause service based on deepest downstream failure
    log_text = " ".join([l.get("msg", "") for l in cross_logs])

    suspect_node = "target-backend"
    blast_radius: list[str] = []

    if "QueuePool" in log_text or "TimeoutError" in log_text or "database" in log_text.lower():
        suspect_node = "target-postgres"
        blast_radius = ["target-postgres", "target-backend", "target-frontend"]
    elif "JSONDecodeError" in log_text or "redis" in log_text.lower():
        suspect_node = "target-redis"
        blast_radius = ["target-redis", "target-backend", "target-frontend"]
    elif "PAYMENT_GATEWAY_TIMEOUT" in log_text or "504" in log_text or "latency" in log_text.lower():
        suspect_node = "target-backend"
        blast_radius = ["target-backend", "target-frontend"]
    else:
        # Topology fallback: examine upstream/downstream of failing endpoints
        if G.number_of_nodes() > 0:
            blast_radius = list(G.nodes)[:4]

    # Query ChromaDB for suspect functions
    query_text = f"{suspect_node} {' '.join(failing_endpoints)} {log_text[:200]}"
    kb_results = query_knowledge_base(query_text, CHROMA_DB_PATH, top_k=3)

    graph_context = {
        "suspect_root_node": suspect_node,
        "blast_radius": blast_radius,
        "isolated_cascade_noise": ["target-frontend"] if suspect_node != "target-frontend" else [],
        "total_topology_nodes": G.number_of_nodes(),
        "total_topology_edges": G.number_of_edges(),
    }

    thought = {
        "agent": "GraphTopologyAgent",
        "action": "isolate_root_cause_node",
        "output": (
            f"Identified suspect node '{suspect_node}' in topology. "
            f"Suppressed upstream frontend cascade noise. Blast radius: {blast_radius}."
        ),
        "duration_ms": round((time.perf_counter() - t0) * 1000, 2),
    }

    current_thoughts = list(state.get("agent_thoughts", []))
    current_thoughts.append(thought)

    return {
        "graph_context": graph_context,
        "suspect_code_chunks": kb_results.get("code_functions", []),
        "agent_thoughts": current_thoughts,
    }


def runbook_rag_node(state: IncidentState) -> dict[str, Any]:
    """
    RunbookRAGAgent Node:
    Retrieves matching operational runbooks and mitigation procedures from ChromaDB.
    """
    t0 = time.perf_counter()
    cross_logs = state.get("cross_service_trace", [])
    log_text = " ".join([l.get("msg", "") for l in cross_logs[:15]])
    suspect_node = state.get("graph_context", {}).get("suspect_root_node", "target-backend")

    query_str = f"{suspect_node} {log_text[:300]}"
    kb_res = query_knowledge_base(query_str, CHROMA_DB_PATH, top_k=2)
    matched_rbs = kb_res.get("runbooks", [])

    thought = {
        "agent": "RunbookRAGAgent",
        "action": "query_incident_runbooks",
        "output": f"Retrieved {len(matched_rbs)} matching operational runbooks for signature: '{query_str[:80]}...'",
        "duration_ms": round((time.perf_counter() - t0) * 1000, 2),
    }

    current_thoughts = list(state.get("agent_thoughts", []))
    current_thoughts.append(thought)

    return {
        "matched_runbooks": matched_rbs,
        "agent_thoughts": current_thoughts,
    }


def rca_synthesizer_node(state: IncidentState) -> dict[str, Any]:
    """
    RootCauseSynthesizer Node:
    Synthesizes multi-source evidence into a structured RCA and recommends an approved remediation tool.
    """
    t0 = time.perf_counter()
    cross_logs = state.get("cross_service_trace", [])
    log_summary = "\n".join([f"[{l.get('service')}] {l.get('level')}: {l.get('msg')}" for l in cross_logs[-8:]])
    suspect_node = state.get("graph_context", {}).get("suspect_root_node", "target-backend")
    runbooks = state.get("matched_runbooks", [])
    rb_text = "\n\n".join([r.get("content", "") for r in runbooks])

    llm = _get_llm()
    rca_data: dict[str, Any] = {}

    if llm:
        system_prompt = (
            "You are a Principal SRE Root Cause Synthesizer. Analyze the incident evidence, "
            "identify the root cause service, function, and prescribe an exact safe remediation tool.\n"
            "Allowed tools strictly: 'reset_db_pool', 'flush_redis_cache', 'revert_bad_config', 'restart_container'.\n"
            "Return valid JSON with keys: 'root_cause_service', 'root_cause_summary', 'confidence_score' (0.0-1.0), "
            "'recommended_tool', 'tool_args' (object), 'risk_level' ('LOW' or 'HIGH')."
        )
        user_prompt = (
            f"Suspect Node: {suspect_node}\n\n"
            f"Logs:\n{log_summary}\n\n"
            f"Runbooks:\n{rb_text}\n"
        )
        try:
            resp = llm.invoke([("system", system_prompt), ("human", user_prompt)])
            raw_text = resp.content if hasattr(resp, "content") else str(resp)
            # Extract JSON block
            if "{" in raw_text and "}" in raw_text:
                json_str = raw_text[raw_text.find("{") : raw_text.rfind("}") + 1]
                rca_data = json.loads(json_str)
        except Exception as e:
            logger.warning("LLM synthesis error (%s), using deterministic synthesis engine", e)

    # Deterministic Expert Synthesis Engine (100% offline fallback)
    if not rca_data or "recommended_tool" not in rca_data:
        full_text = (log_summary + " " + suspect_node).lower()
        if "queuepool" in full_text or "timeout" in full_text and "pool" in full_text or suspect_node == "target-postgres":
            rca_data = {
                "root_cause_service": "target-postgres",
                "root_cause_summary": "SQLAlchemy connection pool exhausted (QueuePool limit reached) due to connection leaks on /orders endpoint.",
                "confidence_score": 0.95,
                "recommended_tool": "reset_db_pool",
                "tool_args": {},
                "risk_level": "LOW",
            }
        elif "jsondecodeerror" in full_text or "redis" in full_text or suspect_node == "target-redis":
            rca_data = {
                "root_cause_service": "target-redis",
                "root_cause_summary": "Redis cache payload corrupted in key 'cache:products' with invalid JSON bytes causing json.loads failure.",
                "confidence_score": 0.96,
                "recommended_tool": "flush_redis_cache",
                "tool_args": {},
                "risk_level": "LOW",
            }
        elif "bad-config" in full_text or "gateway" in full_text or "payment_gateway_timeout" in full_text:
            rca_data = {
                "root_cause_service": "target-backend",
                "root_cause_summary": "Runtime configuration regression: PAYMENT_GATEWAY_TIMEOUT reduced to 1ms causing cascading 504 timeouts.",
                "confidence_score": 0.92,
                "recommended_tool": "revert_bad_config",
                "tool_args": {},
                "risk_level": "HIGH",
            }
        else:
            rca_data = {
                "root_cause_service": suspect_node,
                "root_cause_summary": f"Unspecified crash or communication failure on {suspect_node}.",
                "confidence_score": 0.85,
                "recommended_tool": "restart_container",
                "tool_args": {"container_name": suspect_node},
                "risk_level": "HIGH",
            }

    confidence = float(rca_data.get("confidence_score", 0.85))
    risk_level = rca_data.get("risk_level", "LOW")

    # HITL Gate condition: High risk or confidence < 0.80 requires approval
    requires_approval = (risk_level == "HIGH") or (confidence < 0.80)

    thought = {
        "agent": "RootCauseSynthesizer",
        "action": "synthesize_root_cause_and_plan",
        "output": (
            f"RCA: {rca_data.get('root_cause_summary')}. Prescribed tool '{rca_data.get('recommended_tool')}'. "
            f"Confidence: {confidence:.2f}, Risk: {risk_level}, Requires Human Approval: {requires_approval}."
        ),
        "duration_ms": round((time.perf_counter() - t0) * 1000, 2),
    }

    current_thoughts = list(state.get("agent_thoughts", []))
    current_thoughts.append(thought)

    return {
        "rca_report": rca_data,
        "confidence": confidence,
        "proposed_action": {
            "tool": rca_data.get("recommended_tool"),
            "args": rca_data.get("tool_args", {}),
            "risk_level": risk_level,
        },
        "requires_approval": requires_approval,
        "approval_status": "PENDING" if requires_approval else "APPROVED",
        "agent_thoughts": current_thoughts,
    }


def remediation_node(state: IncidentState) -> dict[str, Any]:
    """
    RemediationExecutor Node:
    Executes ONLY strictly typed, safe remediation tools.
    """
    t0 = time.perf_counter()
    action = state.get("proposed_action", {})
    tool_name = action.get("tool", "")
    args = action.get("args", {})

    logger.info("Executing remediation tool: %s with args: %s", tool_name, args)
    result: dict[str, Any] = {}

    if tool_name == "reset_db_pool":
        result = reset_db_pool()
    elif tool_name == "flush_redis_cache":
        result = flush_redis_cache()
    elif tool_name == "revert_bad_config":
        result = revert_bad_config()
    elif tool_name == "restart_container":
        c_name = args.get("container_name", "target-backend")
        result = restart_container(c_name)
    else:
        result = {"status": "error", "error": f"Unknown or unauthorized tool '{tool_name}'"}

    thought = {
        "agent": "RemediationExecutor",
        "action": f"execute_{tool_name}",
        "output": f"Executed remediation tool '{tool_name}'. Outcome: {result.get('status')}.",
        "duration_ms": round((time.perf_counter() - t0) * 1000, 2),
    }

    current_thoughts = list(state.get("agent_thoughts", []))
    current_thoughts.append(thought)

    return {
        "remediation_result": result,
        "agent_thoughts": current_thoughts,
    }


def verification_node(state: IncidentState) -> dict[str, Any]:
    """
    VerificationAgent Node:
    Verifies error rate drops to 0%. Generates Post-Mortem Report.
    """
    t0 = time.perf_counter()
    # In live system, wait for recovery window
    time.sleep(2.0)

    # Check live 5xx error rate from collector
    err_count, _, _ = collector.get_window_error_count(seconds=10)
    is_recovered = (err_count == 0)

    retry_count = int(state.get("retry_count", 0))
    status = "VERIFIED_HEALTHY" if is_recovered else "VERIFICATION_FAILED"

    # Build comprehensive Markdown Post-Mortem Report
    incident_id = state.get("incident_id", "INC-000")
    rca = state.get("rca_report", {})
    action = state.get("proposed_action", {})
    blast = state.get("graph_context", {}).get("blast_radius", [])

    post_mortem = f"""# Incident Post-Mortem Report — {incident_id}

- **Date / Timestamp:** {datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M:%S UTC')}
- **Root Cause Service:** `{rca.get('root_cause_service', 'unknown')}`
- **Verification Status:** **{status}**
- **Confidence Score:** `{state.get('confidence', 0.9):.2f}`
- **Remediation Action Executed:** `{action.get('tool', 'N/A')}`

---

### 1. Executive Summary
{rca.get('root_cause_summary', 'No summary available.')}

### 2. Blast Radius & Topology Impact
- **Impacted Topology Nodes:** {', '.join([f'`{b}`' for b in blast]) if blast else 'None'}
- **Failing Endpoints:** {', '.join([f'`{e}`' for e in state.get('failing_endpoints', [])]) or 'None'}

### 3. Investigation Evidence Trail
- **Correlated Trace IDs:** {', '.join([f'`{t}`' for t in state.get('trace_ids', [])[:5]]) or 'None'}
- **Remediation Outcome:** `{state.get('remediation_result', {}).get('status', 'executed')}`
- **Post-Remediation 5xx Rate:** `{err_count} errors`

### 4. Preventive Action Items
1. Enforce connection pool timeout alerts and auto-recycle thresholds.
2. Add schema validation gate to Redis serialization layers.
3. Validate configuration canary deployments with strict linting.
"""

    thought = {
        "agent": "VerificationAgent",
        "action": "verify_recovery_and_generate_post_mortem",
        "output": f"Post-remediation verification: {status} (Errors in window: {err_count}). Generated Post-Mortem Report.",
        "duration_ms": round((time.perf_counter() - t0) * 1000, 2),
    }

    current_thoughts = list(state.get("agent_thoughts", []))
    current_thoughts.append(thought)

    return {
        "verification_status": status,
        "retry_count": retry_count + (0 if is_recovered else 1),
        "post_mortem_report": post_mortem,
        "agent_thoughts": current_thoughts,
    }
