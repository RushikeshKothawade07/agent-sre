"""Topology Graph Builder and ChromaDB Runbook / Code Vector Indexer."""

from __future__ import annotations

import json
import logging
import os
import re
from pathlib import Path
from typing import Any

import networkx as nx
from networkx.readwrite import json_graph

from onboarding.ast_parser import RepoTopology, parse_target_repository

logger = logging.getLogger("sre_platform.graph_builder")


def build_topology_graph(topology: RepoTopology) -> nx.DiGraph:
    """
    Construct a directed graph of Services, Endpoints, Functions, and Infrastructure.
    Edges represent: DEPENDS_ON, EXPOSES, CALLS, READS_WRITE.
    """
    G = nx.DiGraph()

    # 1. Add Service and Infrastructure Nodes
    for svc in topology.services:
        G.add_node(
            svc.service_name,
            node_id=svc.service_name,
            label=svc.service_name,
            node_type=svc.service_type,
            container_name=svc.container_name,
            ports=svc.ports,
            status="healthy",
        )

    # Add docker-compose dependencies
    for svc in topology.services:
        for dep in svc.depends_on:
            if G.has_node(dep):
                G.add_edge(svc.service_name, dep, relation="DEPENDS_ON")

    # Explicit fallback edges if compose didn't list them
    if G.has_node("target-frontend") and G.has_node("target-backend"):
        G.add_edge("target-frontend", "target-backend", relation="DEPENDS_ON")
    if G.has_node("target-backend") and G.has_node("target-postgres"):
        G.add_edge("target-backend", "target-postgres", relation="DEPENDS_ON")
    if G.has_node("target-backend") and G.has_node("target-redis"):
        G.add_edge("target-backend", "target-redis", relation="DEPENDS_ON")

    # 2. Add Endpoint Nodes and EXPOSES edges
    for ep in topology.endpoints:
        ep_id = f"endpoint:{ep.http_method} {ep.route_path}"
        ep_label = f"{ep.http_method} {ep.route_path}"
        G.add_node(
            ep_id,
            node_id=ep_id,
            label=ep_label,
            node_type="endpoint",
            method=ep.http_method,
            path=ep.route_path,
            status="healthy",
        )
        # Link from backend service
        if G.has_node("target-backend"):
            G.add_edge("target-backend", ep_id, relation="EXPOSES")

        # 3. Add Function Node
        fn_id = f"fn:{ep.file_path}:{ep.name}"
        G.add_node(
            fn_id,
            node_id=fn_id,
            label=f"{ep.name}()",
            node_type="function",
            file_path=ep.file_path,
            lines=f"{ep.start_line}-{ep.end_line}",
            status="healthy",
        )
        G.add_edge(ep_id, fn_id, relation="CALLS")

        # Link function to infrastructure
        for infra in ep.infra_calls:
            target_node = "target-postgres" if infra == "database" else ("target-redis" if infra == "cache" else None)
            if target_node and G.has_node(target_node):
                G.add_edge(fn_id, target_node, relation="READS_WRITE")

    # 4. Add non-endpoint functions (e.g. chaos or database utils)
    for fn in topology.functions:
        if not fn.is_endpoint:
            fn_id = f"fn:{fn.file_path}:{fn.name}"
            if not G.has_node(fn_id):
                G.add_node(
                    fn_id,
                    node_id=fn_id,
                    label=f"{fn.name}()",
                    node_type="function",
                    file_path=fn.file_path,
                    lines=f"{fn.start_line}-{fn.end_line}",
                    status="healthy",
                )
            for infra in fn.infra_calls:
                target_node = "target-postgres" if infra == "database" else ("target-redis" if infra == "cache" else None)
                if target_node and G.has_node(target_node):
                    G.add_edge(fn_id, target_node, relation="READS_WRITE")

    return G


def save_topology_graph(G: nx.DiGraph, output_path: Path | str) -> str:
    """Save graph as JSON node-link format for fast UI and agent querying."""
    out = Path(output_path).resolve()
    out.parent.mkdir(parents=True, exist_ok=True)
    data = json_graph.node_link_data(G)
    with out.open("w", encoding="utf-8") as f:
        json.dump(data, f, indent=2)
    return str(out)


def load_topology_graph(graph_path: Path | str) -> nx.DiGraph:
    """Load graph from JSON node-link format."""
    path = Path(graph_path).resolve()
    if not path.exists():
        return nx.DiGraph()
    with path.open("r", encoding="utf-8") as f:
        data = json.load(f)
    return json_graph.node_link_graph(data)


def parse_runbooks_markdown(runbooks_path: Path) -> list[dict[str, Any]]:
    """Parse runbooks.md into structured operational documents for vector embedding."""
    if not runbooks_path.exists():
        return []
    content = runbooks_path.read_text(encoding="utf-8")
    sections = re.split(r"\n##\s+", content)
    runbooks: list[dict[str, Any]] = []

    for idx, sec in enumerate(sections):
        if not sec.strip() or sec.startswith("#"):
            continue
        lines = sec.strip().splitlines()
        title = lines[0].strip()
        body = "\n".join(lines[1:]).strip()

        # Infer category and keywords
        category = "general"
        if "pool" in title.lower() or "database" in title.lower():
            category = "database_pool_exhaustion"
        elif "redis" in title.lower() or "cache" in title.lower():
            category = "redis_corruption"
        elif "timeout" in title.lower() or "latency" in title.lower():
            category = "bad_config_latency"

        runbooks.append({
            "id": f"rb_{idx}_{category}",
            "title": title,
            "category": category,
            "content": f"Title: {title}\nCategory: {category}\n\n{body}",
            "source": str(runbooks_path.name),
        })
    return runbooks


def index_knowledge_base(
    topology: RepoTopology,
    runbooks_path: Path | str,
    chroma_db_dir: Path | str,
) -> dict[str, int]:
    """
    Index runbooks and code functions into local JSON store and ChromaDB.
    Writes local JSON knowledge index immediately (2ms) for non-blocking sub-second onboarding,
    and dispatches ChromaDB vector embeddings asynchronously in a background worker.
    """
    import threading
    db_path = Path(chroma_db_dir).resolve()
    db_path.mkdir(parents=True, exist_ok=True)
    rb_path = Path(runbooks_path).resolve()

    runbook_docs = parse_runbooks_markdown(rb_path)

    # 1. Fast, immediate local JSON knowledge index (< 5ms)
    json_index = {
        "runbooks": runbook_docs,
        "functions": [f.model_dump() for f in topology.functions],
    }
    try:
        with open(db_path / "knowledge_index.json", "w", encoding="utf-8") as f:
            json.dump(json_index, f, indent=2)
    except Exception as e:
        logger.warning("Could not write knowledge_index.json: %s", e)

    # 2. Asynchronous background thread for heavy ChromaDB vector embeddings
    def _async_chroma_worker():
        try:
            import chromadb
            client = chromadb.PersistentClient(path=str(db_path))

            # Runbooks Collection
            rb_collection = client.get_or_create_collection(
                name="sre_runbooks",
                metadata={"description": "Operational Runbooks for incident mitigation"},
            )
            if runbook_docs:
                rb_collection.upsert(
                    ids=[r["id"] for r in runbook_docs],
                    documents=[r["content"] for r in runbook_docs],
                    metadatas=[{"category": r["category"], "title": r["title"]} for r in runbook_docs],
                )

            # Code Functions Collection
            code_collection = client.get_or_create_collection(
                name="code_functions",
                metadata={"description": "AST parsed codebase functions and endpoints"},
            )
            func_docs = []
            func_ids = []
            func_meta = []
            for fn in topology.functions:
                fn_id = f"fn_{fn.file_path}_{fn.name}_{fn.start_line}".replace("/", "_").replace("\\", "_")
                doc = (
                    f"Function: {fn.name}\nFile: {fn.file_path}:{fn.start_line}-{fn.end_line}\n"
                    f"Endpoint: {fn.http_method} {fn.route_path if fn.is_endpoint else 'Internal'}\n"
                    f"Docstring: {fn.docstring}\nCalls: {', '.join(fn.calls)}\nInfra: {', '.join(fn.infra_calls)}\n\n"
                    f"Code:\n{fn.code_snippet}"
                )
                func_docs.append(doc)
                func_ids.append(fn_id)
                func_meta.append({
                    "function_name": fn.name,
                    "file_path": fn.file_path,
                    "is_endpoint": str(fn.is_endpoint),
                    "route_path": fn.route_path or "",
                })

            if func_docs:
                code_collection.upsert(
                    ids=func_ids,
                    documents=func_docs,
                    metadatas=func_meta,
                )
        except Exception as exc:
            logger.warning("ChromaDB background embedding completed with fallback: %s", exc)

    threading.Thread(target=_async_chroma_worker, daemon=True).start()

    return {
        "runbooks_indexed": len(runbook_docs),
        "code_functions_indexed": len(topology.functions),
    }


def query_knowledge_base(
    query_text: str,
    chroma_db_dir: Path | str,
    top_k: int = 3,
) -> dict[str, list[dict[str, Any]]]:
    """Query ChromaDB for relevant runbooks and code functions matching the incident symptom."""
    db_path = Path(chroma_db_dir).resolve()
    results = {"runbooks": [], "code_functions": []}

    try:
        import chromadb
        client = chromadb.PersistentClient(path=str(db_path))

        # Query runbooks
        try:
            rb_col = client.get_collection(name="sre_runbooks")
            rb_res = rb_col.query(query_texts=[query_text], n_results=min(top_k, max(1, rb_col.count())))
            if rb_res and "documents" in rb_res and rb_res["documents"]:
                for doc, meta in zip(rb_res["documents"][0], rb_res["metadatas"][0]):
                    results["runbooks"].append({"content": doc, "metadata": meta})
        except Exception:
            pass

        # Query code functions
        try:
            code_col = client.get_collection(name="code_functions")
            code_res = code_col.query(query_texts=[query_text], n_results=min(top_k, max(1, code_col.count())))
            if code_res and "documents" in code_res and code_res["documents"]:
                for doc, meta in zip(code_res["documents"][0], code_res["metadatas"][0]):
                    results["code_functions"].append({"content": doc, "metadata": meta})
        except Exception:
            pass

    except Exception:
        # Fallback keyword matching on local JSON
        index_file = db_path / "knowledge_index.json"
        if index_file.exists():
            with open(index_file, "r", encoding="utf-8") as f:
                data = json.load(f)
            q_lower = query_text.lower()
            for rb in data.get("runbooks", []):
                if any(w in rb["content"].lower() for w in q_lower.split() if len(w) > 3):
                    results["runbooks"].append({"content": rb["content"], "metadata": {"title": rb["title"]}})
            for fn in data.get("functions", []):
                snippet = fn.get("code_snippet", "").lower()
                name = fn.get("name", "").lower()
                if any(w in snippet or w in name for w in q_lower.split() if len(w) > 3):
                    results["code_functions"].append({
                        "content": f"Function: {fn.get('name')}\nFile: {fn.get('file_path')}\n{fn.get('code_snippet')}",
                        "metadata": {"function_name": fn.get("name"), "file_path": fn.get("file_path")},
                    })

    return results
