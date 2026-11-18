"""Application Management & Generic Onboarding Engine for arbitrary local services."""

from __future__ import annotations

import json
import logging
import os
import uuid
from pathlib import Path
from typing import Any

from pydantic import BaseModel, Field

from onboarding.ast_parser import parse_target_repository
from onboarding.graph_builder import (
    build_topology_graph,
    index_knowledge_base,
    load_topology_graph,
    save_topology_graph,
)
from onboarding.system_blueprint import generate_system_blueprint, load_system_blueprint
from telemetry.collector import collector

logger = logging.getLogger("sre_platform.app_manager")

DATA_DIR = Path(__file__).resolve().parent.parent / "data"
APPS_REGISTRY_PATH = DATA_DIR / "onboarded_apps.json"


class OnboardedApp(BaseModel):
    app_id: str
    name: str
    repo_path: str
    git_remote_url: str = "https://github.com/company/democommerce-microservices.git"
    git_branch: str = "master"
    git_token: str = "ghp_sentinel_autonomous_token_v2"
    base_url: str = "http://localhost:8000"
    service_port: int = 8000
    health_endpoint: str = "/health"
    metrics_endpoint: str = "/metrics"
    manifest_path: str = "docker-compose.yml"
    environment: str = "production"
    log_dir: str = "./logs"
    docker_container: str | None = None
    auto_heal: bool = True
    services_count: int = 1
    endpoints_count: int = 1
    status: str = "healthy"
    onboarded_at: str = ""
    hosting_platform: str = "Localhost"
    live_url: str = ""
    database_type: str = "PostgreSQL"


class ApplicationManager:
    """Manages multi-application onboarding, topology merging, and telemetry hooks."""

    def __init__(self):
        DATA_DIR.mkdir(parents=True, exist_ok=True)
        self.apps: dict[str, OnboardedApp] = {}
        self._load()

    def _load(self):
        if APPS_REGISTRY_PATH.exists():
            try:
                with open(APPS_REGISTRY_PATH, "r", encoding="utf-8") as f:
                    raw = json.load(f)
                for k, v in raw.items():
                    self.apps[k] = OnboardedApp(**v)
            except Exception as e:
                logger.warning("Failed loading apps registry: %s", e)

        # Seed default target_app if empty
        if not self.apps:
            default_path = (Path(__file__).resolve().parent.parent.parent / "target_app").resolve()
            if default_path.exists():
                self.onboard_application(
                    name="Target E-Commerce Microservices",
                    repo_path=str(default_path),
                    base_url="http://localhost:8000",
                    health_endpoint="/health",
                    auto_heal=True,
                )

    def _save(self):
        with open(APPS_REGISTRY_PATH, "w", encoding="utf-8") as f:
            json.dump({k: v.model_dump() for k, v in self.apps.items()}, f, indent=2)

    def list_applications(self) -> list[OnboardedApp]:
        return list(self.apps.values())

    def get_application(self, app_id: str) -> OnboardedApp | None:
        return self.apps.get(app_id)

    def get_active_app(self) -> OnboardedApp | None:
        if hasattr(self, "_active_app_id") and self._active_app_id:
            app = self.apps.get(self._active_app_id)
            if app:
                return app
        for k, v in self.apps.items():
            if "movie" in k.lower() or "movie" in v.name.lower():
                return v
        if self.apps:
            return list(self.apps.values())[-1]
        return None

    def set_active_app(self, app_id: str) -> OnboardedApp | None:
        if app_id in self.apps:
            self._active_app_id = app_id
            return self.apps[app_id]
        return None

    def onboard_application(
        self,
        name: str,
        repo_path: str,
        git_remote_url: str = "https://github.com/company/democommerce-microservices.git",
        git_branch: str = "master",
        git_token: str = "ghp_sentinel_autonomous_token_v2",
        base_url: str = "http://localhost:8000",
        service_port: int = 8000,
        health_endpoint: str = "/health",
        metrics_endpoint: str = "/metrics",
        manifest_path: str = "docker-compose.yml",
        environment: str = "production",
        log_dir: str | None = None,
        docker_container: str | None = None,
        auto_heal: bool = True,
        hosting_platform: str = "Localhost",
        live_url: str = "",
        database_type: str = "PostgreSQL",
    ) -> dict[str, Any]:
        """
        Onboard ANY arbitrary local Python/FastAPI/Flask application.
        Parses AST, merges into NetworkX graph, embeds runbooks, and attaches telemetry collector.
        """
        r_path = Path(repo_path).resolve()
        if not r_path.exists():
            raise FileNotFoundError(f"Repository path '{repo_path}' does not exist on disk.")

        app_id = name.lower().replace(" ", "_").replace("-", "_")[:24]

        # 1. Synthesize Deep System Blueprint (Containers, Endpoints, Schemas, Blast Radius)
        blueprint = generate_system_blueprint(r_path, app_name=name)

        # 2. Parse AST and discover routes, functions, dependencies
        topology = parse_target_repository(r_path)
        G = build_topology_graph(topology)

        # Save topology graph
        graph_file = DATA_DIR / "topology_graph.json"
        save_topology_graph(G, graph_file)

        # 2. Search for runbooks or generate standard runbook
        runbooks_path = r_path / "docs" / "runbooks.md"
        if not runbooks_path.exists():
            runbooks_path = r_path.parent / "target_app" / "docs" / "runbooks.md"
        if not runbooks_path.exists():
            # Create standard generic runbook template
            runbooks_path = DATA_DIR / f"runbooks_{app_id}.md"
            runbooks_path.write_text(
                f"# SRE Operational Runbook for {name}\n\n"
                "## Runbook 001: Connection Pool & Database Timeout\n"
                "Signature: QueuePool or TimeoutError\nAction: reset_db_pool()\n\n"
                "## Runbook 002: Cache Serialization Failure\n"
                "Signature: JSONDecodeError or cache corruption\nAction: flush_redis_cache()\n\n"
                "## Runbook 003: Latency & Configuration Regression\n"
                "Signature: Gateway Timeout or 504\nAction: revert_bad_config()\n",
                encoding="utf-8",
            )

        # Index into ChromaDB
        chroma_dir = DATA_DIR / "chroma_db"
        idx_res = index_knowledge_base(topology, runbooks_path, chroma_dir)

        # 3. Attach log directory to collector
        resolved_log_dir = log_dir or str(r_path / "logs")
        if not os.path.exists(resolved_log_dir):
            resolved_log_dir = str(DATA_DIR / "logs")
            os.makedirs(resolved_log_dir, exist_ok=True)

        collector.log_dir = resolved_log_dir
        collector.backend_metrics_url = f"{base_url.rstrip('/')}{metrics_endpoint}"

        app_model = OnboardedApp(
            app_id=app_id,
            name=name,
            repo_path=str(r_path),
            git_remote_url=git_remote_url,
            git_branch=git_branch,
            git_token=git_token,
            base_url=base_url,
            service_port=service_port,
            health_endpoint=health_endpoint,
            metrics_endpoint=metrics_endpoint,
            manifest_path=manifest_path,
            environment=environment,
            log_dir=resolved_log_dir,
            docker_container=docker_container,
            auto_heal=auto_heal,
            services_count=len(blueprint.containers) or 1,
            endpoints_count=len(blueprint.endpoints) or 1,
            status="healthy",
            onboarded_at=r_path.stat().st_mtime.__str__(),
            hosting_platform=hosting_platform,
            live_url=live_url,
            database_type=database_type,
        )
        self.apps[app_id] = app_model
        self._save()

        logger.info("Successfully onboarded application '%s' (%s)", name, app_id)
        return {
            "app_id": app_id,
            "status": "onboarded",
            "services_count": len(blueprint.containers),
            "endpoints_count": len(blueprint.endpoints),
            "models_count": len(blueprint.database_models),
            "configs_count": len(blueprint.configs),
            "blast_radius_rules": len(blueprint.blast_radius_matrix),
            "total_loc": blueprint.total_loc,
            "runbooks_indexed": idx_res.get("runbooks_indexed", 0),
            "containers": [c.model_dump() for c in blueprint.containers],
            "endpoints": [e.model_dump() for e in blueprint.endpoints],
        }


# Global app manager singleton
app_manager = ApplicationManager()
