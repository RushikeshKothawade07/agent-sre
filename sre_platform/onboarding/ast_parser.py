"""AST Code & Infrastructure Topology Parser for Target Microservices."""

from __future__ import annotations

import ast
import os
from pathlib import Path
from typing import Any

import yaml
from pydantic import BaseModel, Field


class DiscoveredService(BaseModel):
    service_name: str
    container_name: str
    ports: list[str] = Field(default_factory=list)
    depends_on: list[str] = Field(default_factory=list)
    environment: dict[str, str] = Field(default_factory=dict)
    service_type: str = "service"  # 'app', 'database', 'cache'


class DiscoveredFunction(BaseModel):
    name: str
    file_path: str
    start_line: int
    end_line: int
    docstring: str = ""
    is_endpoint: bool = False
    http_method: str | None = None
    route_path: str | None = None
    calls: list[str] = Field(default_factory=list)
    infra_calls: list[str] = Field(default_factory=list)  # 'database', 'redis', 'http'
    code_snippet: str = ""


class RepoTopology(BaseModel):
    repo_path: str
    services: list[DiscoveredService] = Field(default_factory=list)
    functions: list[DiscoveredFunction] = Field(default_factory=list)
    endpoints: list[DiscoveredFunction] = Field(default_factory=list)
    infra_nodes: list[str] = Field(default_factory=list)


def parse_docker_compose(compose_path: Path) -> list[DiscoveredService]:
    """Parse docker-compose.yml to extract services, containers, and dependency edges."""
    if not compose_path.exists():
        # Fallback to parent dir or default
        parent_compose = compose_path.parent.parent / "docker-compose.yml"
        if parent_compose.exists():
            compose_path = parent_compose
        else:
            return [
                DiscoveredService(service_name="target-frontend", container_name="target-frontend", ports=["8501:8501"], depends_on=["target-backend"], service_type="app"),
                DiscoveredService(service_name="target-backend", container_name="target-backend", ports=["8000:8000"], depends_on=["target-postgres", "target-redis"], service_type="app"),
                DiscoveredService(service_name="target-postgres", container_name="target-postgres", ports=["5432:5432"], service_type="database"),
                DiscoveredService(service_name="target-redis", container_name="target-redis", ports=["6379:6379"], service_type="cache"),
            ]

    try:
        content = compose_path.read_text(encoding="utf-8")
        data = yaml.safe_load(content) or {}
        services_dict = data.get("services", {})
        discovered: list[DiscoveredService] = []

        for name, cfg in services_dict.items():
            c_name = cfg.get("container_name", name)
            ports = [str(p) for p in cfg.get("ports", [])]
            raw_deps = cfg.get("depends_on", [])
            if isinstance(raw_deps, dict):
                depends_on = list(raw_deps.keys())
            elif isinstance(raw_deps, list):
                depends_on = [str(d) for d in raw_deps]
            else:
                depends_on = []

            # Infer type
            if "postgres" in name.lower() or "db" in name.lower():
                s_type = "database"
            elif "redis" in name.lower() or "cache" in name.lower():
                s_type = "cache"
            else:
                s_type = "app"

            env_raw = cfg.get("environment", {})
            env_map = {}
            if isinstance(env_raw, list):
                for item in env_raw:
                    if "=" in item:
                        k, v = item.split("=", 1)
                        env_map[k] = v
            elif isinstance(env_raw, dict):
                env_map = {k: str(v) for k, v in env_raw.items()}

            discovered.append(
                DiscoveredService(
                    service_name=name,
                    container_name=c_name,
                    ports=ports,
                    depends_on=depends_on,
                    environment=env_map,
                    service_type=s_type,
                )
            )
        return discovered
    except Exception:
        return []


def _detect_infra_calls(node: ast.AST) -> list[str]:
    """Scan an AST node for database (SQLAlchemy), Redis, or HTTP calls."""
    infra: set[str] = set()
    for child in ast.walk(node):
        if isinstance(child, ast.Call):
            # Check attribute calls e.g. db.query, redis_client.get
            if isinstance(child.func, ast.Attribute):
                attr_name = child.func.attr.lower()
                caller_name = ""
                if isinstance(child.func.value, ast.Name):
                    caller_name = child.func.value.id.lower()

                if caller_name in ("db", "session", "sessionlocal") or attr_name in ("query", "add", "commit", "rollback", "dispose"):
                    infra.add("database")
                elif caller_name in ("redis", "redis_client") or attr_name in ("get", "set", "setex", "flushdb", "delete"):
                    infra.add("cache")
                elif caller_name in ("requests", "httpx", "client") or attr_name in ("get", "post", "put", "delete"):
                    infra.add("http")
            elif isinstance(child.func, ast.Name):
                fn_name = child.func.id.lower()
                if "db" in fn_name or "query" in fn_name:
                    infra.add("database")
                elif "redis" in fn_name:
                    infra.add("cache")
    return sorted(infra)


def _detect_function_calls(node: ast.AST) -> list[str]:
    """Scan function calls made within an AST function node."""
    calls: set[str] = set()
    for child in ast.walk(node):
        if isinstance(child, ast.Call):
            if isinstance(child.func, ast.Name):
                calls.add(child.func.id)
            elif isinstance(child.func, ast.Attribute):
                calls.add(child.func.attr)
    return sorted(calls)


def parse_python_file(py_path: Path, base_dir: Path) -> list[DiscoveredFunction]:
    """Parse a single Python file into detailed function and endpoint models."""
    if not py_path.exists():
        return []

    try:
        source_code = py_path.read_text(encoding="utf-8")
        tree = ast.parse(source_code, filename=str(py_path))
    except Exception:
        return []

    lines = source_code.splitlines()
    rel_path = py_path.relative_to(base_dir).as_posix() if py_path.is_relative_to(base_dir) else py_path.name
    results: list[DiscoveredFunction] = []

    for node in ast.walk(tree):
        if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
            is_endpoint = False
            http_method = None
            route_path = None

            # Inspect decorators
            for dec in node.decorator_list:
                if isinstance(dec, ast.Call) and isinstance(dec.func, ast.Attribute):
                    m = dec.func.attr.upper()
                    if m in ("GET", "POST", "PUT", "DELETE", "PATCH"):
                        is_endpoint = True
                        http_method = m
                        if dec.args and isinstance(dec.args[0], ast.Constant) and isinstance(dec.args[0].value, str):
                            route_path = dec.args[0].value
                        else:
                            kw_path = next((kw.value for kw in dec.keywords if kw.arg in ("path", "rule")), None)
                            if isinstance(kw_path, ast.Constant) and isinstance(kw_path.value, str):
                                route_path = kw_path.value

            start_l = node.lineno
            end_l = getattr(node, "end_lineno", node.lineno + 10)
            code_snippet = "\n".join(lines[start_l - 1 : min(end_l, len(lines))])
            doc = ast.get_docstring(node) or ""

            results.append(
                DiscoveredFunction(
                    name=node.name,
                    file_path=rel_path,
                    start_line=start_l,
                    end_line=end_l,
                    docstring=doc.strip(),
                    is_endpoint=is_endpoint,
                    http_method=http_method,
                    route_path=route_path,
                    calls=_detect_function_calls(node),
                    infra_calls=_detect_infra_calls(node),
                    code_snippet=code_snippet,
                )
            )

    return results


def parse_target_repository(repo_path: str | Path) -> RepoTopology:
    """Scan and discover complete topology across target_app."""
    root = Path(repo_path).resolve()
    if not root.exists():
        root = Path("D:/RCA/agentic-sre-platform/target_app").resolve()

    compose_file = root.parent / "docker-compose.yml"
    if not compose_file.exists():
        compose_file = root / "docker-compose.yml"

    services = parse_docker_compose(compose_file)

    IGNORED_DIRS = {"venv", ".venv", "env", "dmml2", "site-packages", "node_modules", "Lib", "Include", ".pytest_cache", "__pycache__", ".git", "dist", "build"}
    all_functions: list[DiscoveredFunction] = []
    for py_file in root.rglob("*.py"):
        # Ignore virtual environments, package bundles, and caches
        if any(part in py_file.parts for part in IGNORED_DIRS):
            continue
        funcs = parse_python_file(py_file, base_dir=root)
        all_functions.extend(funcs)

    endpoints = [f for f in all_functions if f.is_endpoint]

    infra_nodes = ["target-postgres", "target-redis"]

    return RepoTopology(
        repo_path=str(root),
        services=services,
        functions=all_functions,
        endpoints=endpoints,
        infra_nodes=infra_nodes,
    )
