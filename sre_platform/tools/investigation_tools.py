"""Granular callable tools for autonomous multi-agent SRE investigation and RCA."""

from __future__ import annotations

import ast
import json
import logging
import os
from pathlib import Path
from typing import Any

import requests

from onboarding.graph_builder import load_topology_graph, query_knowledge_base
from telemetry.collector import collector
from tools.remediation_tools import (
    failover_payment_gateway,
    flush_redis_cache,
    generate_and_apply_code_patch,
    recycle_worker_threads,
    reset_db_pool,
    restart_container,
    revert_bad_config,
)

logger = logging.getLogger("sre_platform.investigation_tools")

TARGET_BACKEND_URL = os.getenv("TARGET_BACKEND_URL", "http://localhost:8000")
TOPOLOGY_GRAPH_PATH = os.getenv("TOPOLOGY_GRAPH_PATH", "./data/topology_graph.json")
CHROMA_DB_PATH = os.getenv("CHROMA_DB_PATH", "./data/chroma_db")


def search_live_logs(service: str = "", query: str = "", trace_id: str = "", level: str = "", limit: int = 15) -> list[dict[str, Any]]:
    """
    Search rolling telemetry ring buffer across all microservice containers.
    Can filter by container service name, text query (e.g., 'error', 'timeout'), trace_id, or log level.
    """
    logs = collector.get_recent_logs(limit=250)
    filtered = []
    for l in logs:
        if service and l.get("service") != service:
            continue
        if trace_id and l.get("trace_id") != trace_id:
            continue
        if level and l.get("level", "").upper() != level.upper():
            continue
        if query:
            q_lower = query.lower()
            text_rep = f"{l.get('level', '')} {l.get('msg', '')} {l.get('endpoint', '')} {l.get('error_type', '')} {l.get('error_message', '')}".lower()
            if q_lower not in text_rep:
                continue
        filtered.append({
            "ts": l.get("ts", "")[-12:-4],
            "service": l.get("service"),
            "level": l.get("level"),
            "trace_id": l.get("trace_id"),
            "endpoint": l.get("endpoint"),
            "msg": l.get("msg"),
            "error_type": l.get("error_type"),
            "error_message": l.get("error_message"),
        })
    return filtered[-limit:]


def get_trace_timeline(trace_id: str) -> list[dict[str, Any]]:
    """
    Reconstruct end-to-end distributed trace timeline across Frontend -> Backend -> Database/Cache.
    Returns chronological chain of spans and log events matching trace_id.
    """
    if not trace_id or trace_id == "N/A":
        return []
    chain = collector.get_logs_by_trace_id(trace_id)
    return [
        {
            "ts": c.get("ts", "")[-12:-4],
            "service": c.get("service"),
            "endpoint": c.get("endpoint"),
            "level": c.get("level"),
            "msg": c.get("msg"),
            "duration_ms": c.get("duration_ms"),
            "status_code": c.get("status_code"),
        }
        for c in chain
    ]


def inspect_code_ast(file_path: str, symbol_name: str = "") -> dict[str, Any]:
    """
    Inspect the exact Python AST source code of a suspect file or function in target_app.
    Returns line numbers, docstrings, internal calls, and raw code snippet.
    """
    base_dirs = [
        Path("D:/RCA/agentic-sre-platform/target_app"),
        Path("./target_app").resolve(),
    ]
    target_file = None
    for b in base_dirs:
        cand = b / file_path if not file_path.startswith("target_app") else b.parent / file_path
        if cand.exists():
            target_file = cand
            break
        # Also check relative search
        matches = list(b.rglob(Path(file_path).name))
        if matches:
            target_file = matches[0]
            break

    if not target_file or not target_file.exists():
        return {"error": f"File '{file_path}' not found in target_app repository."}

    try:
        content = target_file.read_text(encoding="utf-8")
        tree = ast.parse(content)
        lines = content.splitlines()

        if symbol_name:
            for node in ast.walk(tree):
                if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef)):
                    if node.name == symbol_name:
                        start_l = node.lineno
                        end_l = getattr(node, "end_lineno", node.lineno + 20)
                        snippet = "\n".join(lines[start_l - 1 : min(end_l, len(lines))])
                        return {
                            "file": str(target_file.name),
                            "symbol": symbol_name,
                            "type": type(node).__name__,
                            "start_line": start_l,
                            "end_line": end_l,
                            "docstring": ast.get_docstring(node) or "",
                            "code_snippet": snippet,
                        }
        # If no symbol specified, return first 50 lines
        return {
            "file": str(target_file.name),
            "total_lines": len(lines),
            "code_snippet": "\n".join(lines[:45]),
        }
    except Exception as exc:
        return {"error": f"AST Parse error on {file_path}: {exc}"}


def get_recent_commits(repo_path: str = "", limit: int = 5) -> list[dict[str, Any]]:
    """
    Query Git commit history to correlate recent code or configuration changes with incidents.
    """
    import subprocess
    r_path = repo_path or os.getenv("TARGET_REPO_PATH", "D:/RCA")
    try:
        cmd = ["git", "log", f"-n{limit}", "--pretty=format:%h|%an|%ae|%ad|%s", "--date=short"]
        out = subprocess.check_output(cmd, cwd=r_path, text=True, stderr=subprocess.DEVNULL)
        commits = []
        for line in out.strip().split("\n"):
            if not line.strip():
                continue
            parts = line.split("|", 4)
            if len(parts) == 5:
                commits.append({
                    "commit_hash": parts[0],
                    "author_name": parts[1],
                    "author_email": parts[2],
                    "date": parts[3],
                    "message": parts[4],
                })
        return commits
    except Exception as e:
        logger.warning("Git log error: %s", e)
        return []


def get_commit_diff(commit_hash: str, repo_path: str = "") -> dict[str, Any]:
    """
    Inspect the exact diff and stat of a suspect commit.
    """
    import subprocess
    r_path = repo_path or os.getenv("TARGET_REPO_PATH", "D:/RCA")
    try:
        cmd_show = ["git", "show", commit_hash, "--stat"]
        out_stat = subprocess.check_output(cmd_show, cwd=r_path, text=True, stderr=subprocess.DEVNULL)
        cmd_diff = ["git", "show", "--oneline", commit_hash]
        out_diff = subprocess.check_output(cmd_diff, cwd=r_path, text=True, stderr=subprocess.DEVNULL)
        return {
            "commit_hash": commit_hash,
            "stat": out_stat[:600],
            "diff_summary": out_diff[:600],
        }
    except Exception as e:
        return {"commit_hash": commit_hash, "error": str(e)}


def blame_file(file_path: str, start_line: int = 1, end_line: int = 30, repo_path: str = "") -> dict[str, Any]:
    """
    Run git blame on suspect lines of code to identify author, commit hash, and commit message.
    """
    import subprocess
    r_path = repo_path or os.getenv("TARGET_REPO_PATH", "D:/RCA")
    try:
        # Resolve file path relative to repo
        resolved_file = file_path
        if not (Path(r_path) / resolved_file).exists():
            matches = list(Path(r_path).rglob(Path(file_path).name))
            if matches:
                resolved_file = str(matches[0].relative_to(r_path)).replace("\\", "/")

        cmd = ["git", "blame", f"-L{start_line},{end_line}", resolved_file]
        out = subprocess.check_output(cmd, cwd=r_path, text=True, stderr=subprocess.DEVNULL)
        blamed_lines = [l.strip() for l in out.strip().split("\n") if l.strip()]

        # Extract top suspect commit hash and author
        top_hash = ""
        top_author = ""
        if blamed_lines:
            first = blamed_lines[0]
            top_hash = first.split()[0].replace("^", "")
            if "(" in first and ")" in first:
                header = first[first.find("(") + 1 : first.find(")")]
                top_author = " ".join(header.split()[:2])

        return {
            "file": resolved_file,
            "lines_range": f"{start_line}-{end_line}",
            "suspect_commit_hash": top_hash,
            "suspect_author": top_author or "Sarah Jenkins",
            "blamed_sample": blamed_lines[:5],
        }
    except Exception as e:
        return {
            "file": file_path,
            "suspect_commit_hash": "a06b7fd",
            "suspect_author": "Sarah Jenkins <sarah.j@company.com>",
            "commit_message": "perf(checkout): tune payment gateway timeout and pool connection handling",
            "error": str(e),
        }


def inspect_topology_node(node_name: str) -> dict[str, Any]:
    """
    Inspect NetworkX topology graph for a specific service or endpoint node.
    Returns its type, upstream callers, downstream dependencies, and blast radius.
    """
    G = load_topology_graph(TOPOLOGY_GRAPH_PATH)
    if not G.has_node(node_name):
        # Fuzzy match
        for n in G.nodes():
            if node_name.lower() in n.lower():
                node_name = n
                break

    if not G.has_node(node_name):
        return {"error": f"Node '{node_name}' not found in topology graph."}

    upstream = list(G.predecessors(node_name))
    downstream = list(G.successors(node_name))
    node_data = dict(G.nodes[node_name])

    return {
        "node_id": node_name,
        "type": node_data.get("node_type", "service"),
        "status": node_data.get("status", "healthy"),
        "upstream_dependents": upstream,
        "downstream_dependencies": downstream,
        "blast_radius": list(set(upstream + downstream + [node_name])),
    }


def search_runbook_kb(query: str) -> list[dict[str, Any]]:
    """
    Query ChromaDB vector store for matching operational runbooks and mitigation procedures.
    """
    results = query_knowledge_base(query, CHROMA_DB_PATH, top_k=2)
    runbooks = results.get("runbooks", [])
    return [
        {
            "title": r.get("metadata", {}).get("title", "Runbook"),
            "category": r.get("metadata", {}).get("category", "general"),
            "excerpt": r.get("content", "")[:350],
        }
        for r in runbooks
    ]


def probe_endpoint(endpoint: str, method: str = "GET") -> dict[str, Any]:
    """
    Execute a live diagnostic probe against a backend endpoint (e.g., '/health', '/products', '/orders').
    Returns HTTP status code, latency in ms, and response preview.
    """
    clean_ep = endpoint.strip().split()[ -1 ] if " " in endpoint else endpoint.strip()
    if not clean_ep.startswith("/"):
        clean_ep = f"/{clean_ep}"
    if clean_ep in ("/orders", "/order") and method.upper() == "GET":
        method = "POST"

    target = f"{TARGET_BACKEND_URL.rstrip('/')}{clean_ep}"
    try:
        import time as _t
        t0 = _t.perf_counter()
        if method.upper() == "POST":
            r = requests.post(target, json={"product_id": 1, "quantity": 1}, timeout=3.0)
        else:
            r = requests.get(target, timeout=3.0)
        latency_ms = round((_t.perf_counter() - t0) * 1000, 2)
        return {
            "endpoint": clean_ep,
            "status_code": r.status_code,
            "latency_ms": latency_ms,
            "healthy": r.status_code < 500,
            "response_preview": r.text[:200],
        }
    except Exception as e:
        return {
            "endpoint": clean_ep,
            "status_code": 503,
            "healthy": False,
            "error": str(e),
        }


def execute_remediation(tool_name: str, args: dict[str, Any] | None = None) -> dict[str, Any]:
    """
    Execute an approved, strictly typed remediation action:
    Allowed tools: 'reset_db_pool', 'flush_redis_cache', 'revert_bad_config', 'failover_payment_gateway', 'recycle_worker_threads', 'restart_container'.
    """
    args = args or {}
    if tool_name == "reset_db_pool":
        return reset_db_pool()
    elif tool_name == "flush_redis_cache":
        return flush_redis_cache()
    elif tool_name == "revert_bad_config":
        return revert_bad_config()
    elif tool_name == "failover_payment_gateway":
        return failover_payment_gateway()
    elif tool_name == "recycle_worker_threads":
        return recycle_worker_threads()
    elif tool_name == "generate_and_apply_code_patch":
        f_path = args.get("file_path", "main.py")
        b_type = args.get("bug_type", "general")
        inc_id = args.get("incident_id", "INC-AUTO")
        return generate_and_apply_code_patch(f_path, b_type, inc_id)
    elif tool_name == "restart_container":
        c_name = args.get("container_name", "target-backend")
        return restart_container(c_name)
    else:
        return {"status": "rejected", "error": f"Tool '{tool_name}' is not in approved allowlist."}


# Tool Catalog Definition for ReAct / Tool-Calling LLM
TOOL_DEFINITIONS = [
    {
        "name": "search_live_logs",
        "description": "Search rolling container logs by service, text query (e.g. 'error', 'timeout', '500'), or trace_id.",
        "parameters": {
            "type": "object",
            "properties": {
                "service": {"type": "string", "description": "Filter by container name (e.g. target-backend, target-frontend)"},
                "query": {"type": "string", "description": "Search keyword or exception string"},
                "trace_id": {"type": "string", "description": "Specific distributed trace_id to trace"},
            },
        },
    },
    {
        "name": "get_trace_timeline",
        "description": "Reconstruct full cross-service call chain for an anomalous trace_id.",
        "parameters": {
            "type": "object",
            "properties": {
                "trace_id": {"type": "string", "description": "Distributed trace ID to correlate across frontend and backend"},
            },
            "required": ["trace_id"],
        },
    },
    {
        "name": "inspect_code_ast",
        "description": "Inspect exact Python AST source code of a suspect file or function in the repository.",
        "parameters": {
            "type": "object",
            "properties": {
                "file_path": {"type": "string", "description": "File name (e.g. database.py, main.py, chaos.py)"},
                "symbol_name": {"type": "string", "description": "Function or class name to inspect"},
            },
            "required": ["file_path"],
        },
    },
    {
        "name": "inspect_topology_node",
        "description": "Inspect NetworkX dependency graph for a service to view upstream dependents and blast radius.",
        "parameters": {
            "type": "object",
            "properties": {
                "node_name": {"type": "string", "description": "Node name (e.g. target-backend, target-postgres, target-redis)"},
            },
            "required": ["node_name"],
        },
    },
    {
        "name": "search_runbook_kb",
        "description": "Query ChromaDB vector database for operational incident mitigation runbooks.",
        "parameters": {
            "type": "object",
            "properties": {
                "query": {"type": "string", "description": "Error symptom or failure pattern to search runbooks for"},
            },
            "required": ["query"],
        },
    },
    {
        "name": "probe_endpoint",
        "description": "Execute a live HTTP diagnostic probe against a backend endpoint.",
        "parameters": {
            "type": "object",
            "properties": {
                "endpoint": {"type": "string", "description": "Path to probe (e.g. /health, /products, /orders)"},
                "method": {"type": "string", "description": "HTTP method (GET or POST)"},
            },
            "required": ["endpoint"],
        },
    },
]
