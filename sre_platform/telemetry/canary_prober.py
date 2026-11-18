"""Continuous Synthetic Canary Prober Engine for SentinelRCA.



Periodically executes synthetic health probes across all application endpoints

(default: every 15s, configurable from UI). If any endpoint returns 5xx or fails

due to a code change, it immediately fires an anomaly alert to trigger SentinelRCA.

"""



from __future__ import annotations



import logging

import threading

import time

from datetime import datetime, timezone

from typing import Any



import requests



logger = logging.getLogger("sre_platform.canary_prober")



DEFAULT_INTERVAL_SECONDS = 15





class SyntheticCanaryProber:

    """Continuous synthetic blackbox health monitor probing client endpoints."""



    def __init__(self, interval_seconds: int = DEFAULT_INTERVAL_SECONDS):

        self.interval_seconds = interval_seconds

        self.enabled = True

        self._running = False

        self._thread: threading.Thread | None = None

        self._lock = threading.Lock()

        self.last_probed_at: str = ""

        self.last_results: list[dict[str, Any]] = []

        self.total_probes_run = 0

        self.total_failures_caught = 0



    def start(self):

        """Starts continuous background synthetic canary prober."""

        if self._running:

            return

        self._running = True

        self._thread = threading.Thread(target=self._run_loop, daemon=True, name="canary-prober")

        self._thread.start()

        logger.info("Continuous Synthetic Canary Prober started (Interval: %ss)", self.interval_seconds)



    def stop(self):

        self._running = False



    def set_interval(self, seconds: int):

        """Update probe interval dynamically from UI."""

        self.interval_seconds = max(3, min(300, int(seconds)))

        logger.info("Canary probe interval updated to %ss", self.interval_seconds)



    def set_enabled(self, enabled: bool):

        """Toggle canary probing on/off."""

        self.enabled = bool(enabled)

        logger.info("Canary probing enabled set to %s", self.enabled)



    def get_endpoints_for_active_app(self) -> tuple[str, list[dict[str, Any]]]:

        """Resolves target base URL and comprehensive endpoints to probe based on active onboarded application."""

        try:

            from onboarding.app_manager import app_manager

            active_app = app_manager.get_active_app()

        except Exception:

            active_app = None



        if active_app:

            base_url = active_app.base_url.rstrip("/")

            port = active_app.service_port

            app_name = active_app.name

        else:

            base_url = "http://localhost:8001"

            port = 8001

            app_name = "Movie Recommendation (BollyWise)"



        # Use 127.0.0.1 for local probing to prevent Windows IPv6 localhost DNS resolution latency

        probe_base_url = base_url.replace("localhost", "127.0.0.1")



        if port == 8001 or "movie" in app_name.lower():

            # Comprehensive list of all 8 core endpoints, 6 shorter aliases, and 3 documentation routes

            endpoints = [

                # --- 8 Core Application Endpoints ---

                {"path": "/health", "display_path": "/health", "method": "GET", "name": "System Healthcheck", "category": "core", "payload": None},

                {"path": "/metrics", "display_path": "/metrics", "method": "GET", "name": "Prometheus Telemetry", "category": "core", "payload": None},

                {"path": "/api/verify-dev-password", "display_path": "/api/verify-dev-password", "method": "POST", "name": "Dev Password Verification", "category": "core", "payload": {"password": "dev"}},

                {"path": "/api/curated-onboarding-movies", "display_path": "/api/curated-onboarding-movies", "method": "GET", "name": "Curated Onboarding Catalog", "category": "core", "payload": None},

                {"path": "/api/system/metrics", "display_path": "/api/system/metrics", "method": "GET", "name": "System & Architecture Telemetry", "category": "core", "payload": None},

                {"path": "/api/custom-user/recommend", "display_path": "/api/custom-user/recommend", "method": "POST", "name": "Two-Stage Recommendation Engine", "category": "core", "payload": {"liked_movie_ids": [1], "selected_genres": ["Drama"], "top_k": 3}},

                {"path": "/api/movie/1/similar?top_k=3", "display_path": "/api/movie/{item_id}/similar", "method": "GET", "name": "Item-to-Item Similarity Engine", "category": "core", "payload": None},

                {"path": "/api/catalog?limit=5", "display_path": "/api/catalog", "method": "GET", "name": "Searchable Movie Catalog", "category": "core", "payload": None},



                # --- 6 Shorter Non-/api Aliases ---

                {"path": "/verify-dev-password", "display_path": "/verify-dev-password", "method": "POST", "name": "Dev Password (Alias)", "category": "alias", "payload": {"password": "dev"}},

                {"path": "/curated-onboarding-movies", "display_path": "/curated-onboarding-movies", "method": "GET", "name": "Curated Catalog (Alias)", "category": "alias", "payload": None},

                {"path": "/system/metrics", "display_path": "/system/metrics", "method": "GET", "name": "System Metrics (Alias)", "category": "alias", "payload": None},

                {"path": "/custom-user/recommend", "display_path": "/custom-user/recommend", "method": "POST", "name": "Recommendation (Alias)", "category": "alias", "payload": {"liked_movie_ids": [1], "selected_genres": ["Drama"], "top_k": 3}},

                {"path": "/movie/1/similar?top_k=3", "display_path": "/movie/{item_id}/similar", "method": "GET", "name": "Movie Similar (Alias)", "category": "alias", "payload": None},

                {"path": "/catalog?limit=5", "display_path": "/catalog", "method": "GET", "name": "Catalog (Alias)", "category": "alias", "payload": None},



                # --- 3 FastAPI Documentation & Schema Routes ---

                {"path": "/docs", "display_path": "/docs", "method": "GET", "name": "Swagger UI Documentation", "category": "docs", "payload": None},

                {"path": "/redoc", "display_path": "/redoc", "method": "GET", "name": "ReDoc Interactive API", "category": "docs", "payload": None},

                {"path": "/openapi.json", "display_path": "/openapi.json", "method": "GET", "name": "OpenAPI 3.0 Specification", "category": "docs", "payload": None},

            ]

        else:

            endpoints = [

                {"path": "/health", "display_path": "/health", "method": "GET", "name": "System Health Probe", "category": "core", "payload": None},

                {"path": "/metrics", "display_path": "/metrics", "method": "GET", "name": "Prometheus Telemetry", "category": "core", "payload": None},

                {"path": "/products", "display_path": "/products", "method": "GET", "name": "Product Catalog API", "category": "core", "payload": None},

                {"path": "/orders", "display_path": "/orders", "method": "POST", "name": "Checkout Order Placement", "category": "core", "payload": {"product_id": 1, "quantity": 1}},

                {"path": "/docs", "display_path": "/docs", "method": "GET", "name": "Swagger UI Documentation", "category": "docs", "payload": None},

                {"path": "/openapi.json", "display_path": "/openapi.json", "method": "GET", "name": "OpenAPI 3.0 Specification", "category": "docs", "payload": None},

            ]



        return probe_base_url, endpoints



    def probe_all_endpoints(self) -> list[dict[str, Any]]:

        """Executes a full sweep across all active endpoints and checks health."""

        base_url, endpoints = self.get_endpoints_for_active_app()

        timestamp = datetime.now(timezone.utc).isoformat()

        results = []

        any_failed = False

        failure_details = []



        for ep in endpoints:

            url = f"{base_url}{ep['path']}"

            t0 = time.perf_counter()

            status_code = 0

            healthy = False

            error_msg = ""

            latency_ms = 0.0



            try:

                if ep["method"] == "POST":

                    r = requests.post(url, json=ep.get("payload") or {}, timeout=2.5)

                else:

                    r = requests.get(url, timeout=2.5)



                latency_ms = round((time.perf_counter() - t0) * 1000, 2)

                status_code = r.status_code

                healthy = 200 <= status_code < 400

                if not healthy:

                    error_msg = f"HTTP {status_code} Error: {r.text[:120]}"

            except requests.exceptions.Timeout:

                latency_ms = round((time.perf_counter() - t0) * 1000, 2)

                status_code = 504

                healthy = False

                error_msg = "Request timed out (>2.5s)"

            except Exception as e:

                latency_ms = round((time.perf_counter() - t0) * 1000, 2)

                status_code = 503

                healthy = False

                error_msg = f"Connection error: {str(e)[:100]}"



            record = {

                                "display_path": ep.get("display_path", ep["path"]),
                "category": ep.get("category", "core"),
"name": ep["name"],

                "path": ep["path"],

                "method": ep["method"],

                "url": url,

                "status_code": status_code,

                "healthy": healthy,

                "latency_ms": latency_ms,

                "error": error_msg,

                "checked_at": timestamp,

            }

            results.append(record)



            if not healthy:

                any_failed = True

                failure_details.append(f"{ep['method']} {ep['path']} -> {status_code} ({error_msg})")



        with self._lock:

            self.last_probed_at = timestamp

            self.last_results = results

            self.total_probes_run += len(results)



        # Ingest failure into telemetry stream & notify SRE daemon immediately

        if any_failed:

            self.total_failures_caught += 1

            summary_err = "; ".join(failure_details)

            logger.warning("[CANARY FAILURE DETECTED] %s", summary_err)



            try:

                from telemetry.collector import collector

                for f_item in results:

                    if not f_item["healthy"]:

                        collector.ingest_log_line(

                            f'{{"ts": "{timestamp}", "level": "ERROR", "service": "synthetic-canary", "endpoint": "{f_item["path"]}", "status_code": {f_item["status_code"]}, "msg": "Canary Probe Failure: {f_item["error"]}"}}'

                        )

            except Exception as e:

                logger.error("Could not ingest canary log: %s", e)



            # Trigger immediate autonomous SRE investigation

            try:

                from daemon.sre_daemon import sre_daemon

                is_busy = False

                if sre_daemon.active_incident:

                    is_busy = sre_daemon.active_incident.get("verification_status") in ("INVESTIGATING", "TRIAGING")

                if sre_daemon._running and not is_busy:

                    threading.Thread(

                        target=sre_daemon._on_anomaly_detected_from_canary,

                        args=(summary_err, results),

                        daemon=True,

                    ).start()

            except Exception as e:

                logger.debug("Daemon notification skipped: %s", e)



        return results



    def _run_loop(self):

        """Background continuous execution loop."""

        time.sleep(2.0)  # Grace period on startup

        while self._running:

            try:

                if self.enabled:

                    self.probe_all_endpoints()

            except Exception as e:

                logger.warning("Canary probe sweep encountered exception: %s", e)



            # Sleep in 1-second chunks to allow responsive configuration changes

            for _ in range(self.interval_seconds):

                if not self._running:

                    break

                time.sleep(1.0)





# Global singleton instance

canary_prober = SyntheticCanaryProber(interval_seconds=15)

