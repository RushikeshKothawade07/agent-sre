"""TypedDict State Definition for Stateful LangGraph Incident Investigation."""

from __future__ import annotations

from typing import Any, TypedDict


class IncidentState(TypedDict, total=False):
    incident_id: str
    timestamp: str
    anomalies: list[dict[str, Any]]
    trace_ids: list[str]
    failing_endpoints: list[str]
    cross_service_trace: list[dict[str, Any]]
    graph_context: dict[str, Any]
    suspect_code_chunks: list[dict[str, Any]]
    matched_runbooks: list[dict[str, Any]]
    rca_report: dict[str, Any]
    confidence: float
    proposed_action: dict[str, Any]
    requires_approval: bool
    approval_status: str  # 'PENDING', 'APPROVED', 'REJECTED', 'AUTONOMOUS'
    remediation_result: dict[str, Any]
    verification_status: str  # 'UNVERIFIED', 'VERIFIED_HEALTHY', 'VERIFICATION_FAILED'
    retry_count: int
    post_mortem_report: str
    agent_thoughts: list[dict[str, Any]]
