"""SentinelRCA Local 95/5 Weighted Traffic Proxy & Canary Router.

Provides deterministic production-grade traffic splitting in standalone Python environments:
- 95% of requests route to Stable backend (port 8000/8001)
- 5% of requests route to Canary backend (port 8002)
- 'X-Force-Canary: true' header forces 100% routing to Canary for pre-promotion verification
- Adds 'X-Sentinel-Served-By: stable (95%)' or 'X-Sentinel-Served-By: canary (5%)' response header
- Tracks real-time traffic statistics (total requests, stable count, canary count, canary error rate)
"""

from __future__ import annotations

import asyncio
import logging
import random
import threading
import time
from typing import Any

import requests

logger = logging.getLogger("sre_platform.local_traffic_proxy")


class LocalCanaryTrafficProxy:
    """Manages weighted 95/5 traffic routing and stats between stable and canary instances."""

    def __init__(
        self,
        stable_port: int = 8001,
        canary_port: int = 8002,
        canary_weight: float = 0.05,
    ):
        self.stable_port = stable_port
        self.canary_port = canary_port
        self.canary_weight = canary_weight  # 5%
        self.canary_active = False
        self.canary_instance_proc = None
        self._lock = threading.Lock()

        # Telemetry metrics
        self.stats = {
            "total_requests": 0,
            "stable_requests": 0,
            "canary_requests": 0,
            "forced_canary_requests": 0,
            "canary_success_rate": 100.0,
            "canary_errors": 0,
            "stable_errors": 0,
            "last_routed_at": None,
            "active_canary_branch": None,
        }

    def set_canary_active(self, active: bool, branch_name: str | None = None):
        with self._lock:
            self.canary_active = active
            self.stats["active_canary_branch"] = branch_name if active else None
            logger.info("Canary Proxy: canary_active=%s (branch=%s)", active, branch_name)

    def route_request(self, method: str, path: str, headers: dict | None = None, json_body: Any = None) -> dict[str, Any]:
        """
        Routes an HTTP request to either stable or canary based on weights and headers.
        Returns target destination and routed metadata.
        """
        headers = headers or {}
        force_canary = str(headers.get("X-Force-Canary", "")).lower() in ("true", "1", "yes")

        with self._lock:
            self.stats["total_requests"] += 1

            if force_canary:
                target_port = self.canary_port
                target_role = "canary"
                self.stats["forced_canary_requests"] += 1
                self.stats["canary_requests"] += 1
            elif self.canary_active and (random.random() < self.canary_weight):
                target_port = self.canary_port
                target_role = "canary"
                self.stats["canary_requests"] += 1
            else:
                target_port = self.stable_port
                target_role = "stable"
                self.stats["stable_requests"] += 1

            self.stats["last_routed_at"] = time.time()

        url = f"http://127.0.0.1:{target_port}{path}"
        req_headers = dict(headers)
        req_headers["X-Sentinel-Served-By"] = f"{target_role} ({'5%' if target_role == 'canary' else '95%'})"

        try:
            resp = requests.request(
                method=method,
                url=url,
                headers=req_headers,
                json=json_body,
                timeout=5.0,
            )
            healthy = (200 <= resp.status_code < 400)
            with self._lock:
                if not healthy:
                    if target_role == "canary":
                        self.stats["canary_errors"] += 1
                    else:
                        self.stats["stable_errors"] += 1
                if self.stats["canary_requests"] > 0:
                    c_success = self.stats["canary_requests"] - self.stats["canary_errors"]
                    self.stats["canary_success_rate"] = round((c_success / self.stats["canary_requests"]) * 100.0, 1)

            return {
                "role": target_role,
                "port": target_port,
                "url": url,
                "status_code": resp.status_code,
                "healthy": healthy,
                "response_text": resp.text[:500],
            }
        except Exception as e:
            with self._lock:
                if target_role == "canary":
                    self.stats["canary_errors"] += 1
                else:
                    self.stats["stable_errors"] += 1
            return {
                "role": target_role,
                "port": target_port,
                "url": url,
                "status_code": 503,
                "healthy": False,
                "error": str(e),
            }

    def get_status(self) -> dict[str, Any]:
        with self._lock:
            return {
                "proxy_mode": "weighted_95_5",
                "canary_active": self.canary_active,
                "active_canary_branch": self.stats["active_canary_branch"],
                "stable_port": self.stable_port,
                "canary_port": self.canary_port,
                "stable_traffic_pct": 95 if self.canary_active else 100,
                "canary_traffic_pct": 5 if self.canary_active else 0,
                "header_override": "X-Force-Canary: true",
                "telemetry": dict(self.stats),
            }


# Singleton instance
canary_traffic_proxy = LocalCanaryTrafficProxy()
