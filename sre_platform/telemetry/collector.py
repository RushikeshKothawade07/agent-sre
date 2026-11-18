"""Real-time Docker log streamer, metrics poller, and ring buffer collector."""

from __future__ import annotations

import collections
import json
import logging
import os
import threading
import time
from datetime import datetime, timezone
from typing import Any

import requests

logger = logging.getLogger("sre_platform.collector")

CONTAINER_NAMES = ["target-frontend", "target-backend", "target-postgres", "target-redis"]


class TelemetryCollector:
    """Thread-safe rolling telemetry aggregator supporting Docker SDK and local log fallback."""

    def __init__(
        self,
        ring_buffer_size: int = 2000,
        backend_metrics_url: str = "http://localhost:8000/metrics",
        log_dir: str = "target_app/logs",
    ):
        self.ring_buffer: collections.deque[dict[str, Any]] = collections.deque(maxlen=ring_buffer_size)
        self.metrics_history: collections.deque[dict[str, Any]] = collections.deque(maxlen=300)
        self.backend_metrics_url = backend_metrics_url
        self.log_dir = log_dir
        self._lock = threading.Lock()
        self._running = False
        self._threads: list[threading.Thread] = []
        self._docker_client = None
        self._init_docker()

    def _init_docker(self):
        try:
            import docker
            self._docker_client = docker.from_env(timeout=2)
            self._docker_client.ping()
            logger.info("Docker daemon connected successfully.")
        except Exception as e:
            logger.warning("Docker SDK unavailable (%s). Telemetry collector using local logfile streams.", e)
            self._docker_client = None

    def start(self):
        """Start background threads for streaming logs and polling metrics."""
        if self._running:
            return
        self._running = True

        # 1. Start Docker log streamer or file tailer
        if self._docker_client:
            for c_name in CONTAINER_NAMES:
                t = threading.Thread(target=self._stream_docker_logs, args=(c_name,), daemon=True, name=f"log-{c_name}")
                t.start()
                self._threads.append(t)
        else:
            t = threading.Thread(target=self._stream_file_logs, daemon=True, name="logfile-tailer")
            t.start()
            self._threads.append(t)

        # 2. Start Prometheus metrics poller
        m_thread = threading.Thread(target=self._poll_metrics_loop, daemon=True, name="metrics-poller")
        m_thread.start()
        self._threads.append(m_thread)

    def stop(self):
        self._running = False

    def ingest_log_line(self, raw_line: str, service_hint: str = "unknown"):
        """Parse raw log line, extract JSON fields or wrap plain text, and append to ring buffer."""
        clean = raw_line.strip()
        if not clean:
            return

        entry: dict[str, Any] = {}
        try:
            parsed = json.loads(clean)
            if isinstance(parsed, dict):
                entry = parsed
                if "service" not in entry:
                    entry["service"] = service_hint
                if "ts" not in entry:
                    entry["ts"] = datetime.now(timezone.utc).isoformat()
        except Exception:
            # Plain text fallback
            lvl = "ERROR" if ("error" in clean.lower() or "exception" in clean.lower() or "500" in clean) else "INFO"
            entry = {
                "ts": datetime.now(timezone.utc).isoformat(),
                "level": lvl,
                "service": service_hint,
                "trace_id": "N/A",
                "msg": clean,
            }

        with self._lock:
            self.ring_buffer.append(entry)

    def _stream_docker_logs(self, container_name: str):
        """Stream logs from a Docker container."""
        while self._running:
            try:
                container = self._docker_client.containers.get(container_name)
                # Tail last 50 lines then follow
                for chunk in container.logs(stream=True, tail=50, follow=True):
                    if not self._running:
                        break
                    line = chunk.decode("utf-8", errors="replace")
                    for sub in line.splitlines():
                        self.ingest_log_line(sub, service_hint=container_name)
            except Exception as e:
                time.sleep(3.0)

    def _stream_file_logs(self):
        """Tail local shared log files if Docker daemon is not active."""
        possible_dirs = [
            self.log_dir,
            "target_app/backend/logs",
            "D:/RCA/agentic-sre-platform/target_app/backend/logs",
            "D:/RCA/agentic-sre-platform/logs",
            "./logs",
        ]
        target_dir = None
        for d in possible_dirs:
            if os.path.exists(d):
                target_dir = d
                break
        if not target_dir:
            target_dir = "./logs"
            os.makedirs(target_dir, exist_ok=True)

        file_positions: dict[str, int] = {}
        while self._running:
            try:
                for fname in os.listdir(target_dir):
                    if fname.endswith(".log"):
                        fpath = os.path.join(target_dir, fname)
                        svc_hint = fname.replace(".log", "").replace("_", "-")
                        pos = file_positions.get(fpath, 0)
                        if os.path.exists(fpath):
                            size = os.path.getsize(fpath)
                            if size > pos:
                                with open(fpath, "r", encoding="utf-8", errors="replace") as f:
                                    f.seek(pos)
                                    lines = f.readlines()
                                    file_positions[fpath] = f.tell()
                                for ln in lines:
                                    self.ingest_log_line(ln, service_hint=svc_hint)
            except Exception:
                pass
            time.sleep(0.5)

    def _poll_metrics_loop(self):
        """Periodically scrape /metrics and record latency & error snapshots."""
        while self._running:
            metrics_snapshot: dict[str, Any] = {
                "ts": datetime.now(timezone.utc).isoformat(),
                "http_5xx_rate": 0.0,
                "active_connections": 0,
                "latency_p99_ms": 0.0,
                "cpu_percent": 0.0,
                "memory_mb": 0.0,
            }
            try:
                r = requests.get(self.backend_metrics_url, timeout=1.5)
                if r.status_code == 200:
                    text = r.text
                    for line in text.splitlines():
                        if "http_requests_total" in line and 'status="500"' in line:
                            parts = line.split()
                            if len(parts) >= 2:
                                metrics_snapshot["http_5xx_rate"] = float(parts[-1])
            except Exception:
                pass

            # Gather docker stats if available
            if self._docker_client:
                try:
                    for c_name in ("target-backend", "target-frontend"):
                        c = self._docker_client.containers.get(c_name)
                        st = c.stats(stream=False)
                        mem_usage = st.get("memory_stats", {}).get("usage", 0) / (1024 * 1024)
                        metrics_snapshot["memory_mb"] = max(metrics_snapshot["memory_mb"], round(mem_usage, 2))
                except Exception:
                    pass

            with self._lock:
                self.metrics_history.append(metrics_snapshot)
            time.sleep(3.0)

    def get_recent_logs(self, limit: int = 100, service: str | None = None, level: str | None = None) -> list[dict[str, Any]]:
        """Retrieve recent structured logs with optional filtering."""
        with self._lock:
            logs = list(self.ring_buffer)
        if service:
            logs = [l for l in logs if l.get("service") == service]
        if level:
            logs = [l for l in logs if l.get("level") == level.upper()]
        return logs[-limit:]

    def get_logs_by_trace_id(self, trace_id: str) -> list[dict[str, Any]]:
        """Reconstruct cross-service call chain by tracing exact trace_id."""
        if not trace_id or trace_id == "N/A":
            return []
        with self._lock:
            return [l for l in self.ring_buffer if l.get("trace_id") == trace_id]

    def get_recent_metrics(self, limit: int = 60) -> list[dict[str, Any]]:
        """Retrieve metrics history."""
        with self._lock:
            return list(self.metrics_history)[-limit:]

    def get_window_error_count(self, seconds: int = 15) -> tuple[int, list[str], list[str]]:
        """Calculate count of 5xx errors and unique trace_ids in the last N seconds."""
        cutoff = time.time() - seconds
        err_count = 0
        trace_ids: set[str] = set()
        endpoints: set[str] = set()

        with self._lock:
            for l in reversed(self.ring_buffer):
                ts_str = l.get("ts", "")
                try:
                    # Parse iso timestamp
                    t_val = datetime.fromisoformat(ts_str.replace("Z", "+00:00")).timestamp()
                except Exception:
                    t_val = time.time()
                if t_val < cutoff:
                    break

                lvl = l.get("level", "INFO")
                status = l.get("status_code", 200)
                if lvl == "ERROR" or (isinstance(status, int) and status >= 500):
                    err_count += 1
                    t_id = l.get("trace_id")
                    if t_id and t_id != "N/A":
                        trace_ids.add(t_id)
                    ep = l.get("endpoint")
                    if ep:
                        endpoints.add(ep)

        return err_count, sorted(trace_ids), sorted(endpoints)


# Global singleton collector instance
collector = TelemetryCollector()
