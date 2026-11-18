"""Sliding-Window Anomaly Detector monitoring 5xx error spikes and error log bursts."""

from __future__ import annotations

import logging
import threading
import time
from datetime import datetime, timezone
from typing import Any, Callable

from pydantic import BaseModel, Field

from telemetry.collector import TelemetryCollector, collector

logger = logging.getLogger("sre_platform.anomaly_detector")


class AnomalyAlert(BaseModel):
    alert_id: str
    timestamp: str
    error_count: int
    window_seconds: int
    trigger_reason: str
    sample_trace_ids: list[str] = Field(default_factory=list)
    failing_endpoints: list[str] = Field(default_factory=list)
    impacted_services: list[str] = Field(default_factory=list)
    active_anomaly: bool = True


class SlidingWindowAnomalyDetector:
    """Monitors telemetry collector for error spikes exceeding threshold within window."""

    def __init__(
        self,
        telemetry_collector: TelemetryCollector = collector,
        window_seconds: int = 15,
        error_threshold: int = 3,
        poll_interval: float = 1.0,
    ):
        self.collector = telemetry_collector
        self.window_seconds = window_seconds
        self.error_threshold = error_threshold
        self.poll_interval = poll_interval
        self._running = False
        self._thread: threading.Thread | None = None
        self._subscribers: list[Callable[[AnomalyAlert], None]] = []
        self._last_alert_time = 0.0
        self._cooldown_seconds = 6.0  # Fast recovery cooldown for demo responsiveness
        self.recent_alerts: list[AnomalyAlert] = []

    def subscribe(self, callback: Callable[[AnomalyAlert], None]):
        """Register a callback for when an anomaly is detected."""
        self._subscribers.append(callback)

    def start(self):
        """Start background anomaly detector thread."""
        if self._running:
            return
        self._running = True
        self._thread = threading.Thread(target=self._detection_loop, daemon=True, name="anomaly-detector")
        self._thread.start()
        logger.info("SlidingWindowAnomalyDetector started (window=%ds, threshold=%d)", self.window_seconds, self.error_threshold)

    def stop(self):
        self._running = False

    def evaluate_once(self) -> AnomalyAlert | None:
        """Perform a synchronous evaluation of the current rolling telemetry window."""
        err_count, trace_ids, endpoints = self.collector.get_window_error_count(self.window_seconds)

        if err_count >= self.error_threshold:
            # Determine impacted services from recent error logs
            recent_err_logs = self.collector.get_recent_logs(limit=30, level="ERROR")
            impacted = sorted({l.get("service", "unknown") for l in recent_err_logs if l.get("service")})
            if not impacted:
                impacted = ["target-backend"]

            alert = AnomalyAlert(
                alert_id=f"alert-{int(time.time())}",
                timestamp=datetime.now(timezone.utc).isoformat(),
                error_count=err_count,
                window_seconds=self.window_seconds,
                trigger_reason=f"HTTP 5xx error threshold breached ({err_count} >= {self.error_threshold} in {self.window_seconds}s window)",
                sample_trace_ids=trace_ids[:5],
                failing_endpoints=endpoints,
                impacted_services=impacted,
                active_anomaly=True,
            )
            return alert
        return None

    def _detection_loop(self):
        while self._running:
            try:
                alert = self.evaluate_once()
                now = time.time()
                if alert and (now - self._last_alert_time) > self._cooldown_seconds:
                    self._last_alert_time = now
                    self.recent_alerts.append(alert)
                    logger.warning("ANOMALY DETECTED: %s", alert.trigger_reason)
                    for cb in self._subscribers:
                        try:
                            cb(alert)
                        except Exception as e:
                            logger.error("Error invoking anomaly subscriber: %s", e)
            except Exception as e:
                logger.error("Error in anomaly detection loop: %s", e)
            time.sleep(self.poll_interval)


# Global singleton detector instance
anomaly_detector = SlidingWindowAnomalyDetector()
