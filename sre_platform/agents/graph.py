"""LangGraph State Machine compiling cyclic Multi-Agent RCA & Self-Healing Pipeline."""

from __future__ import annotations

import logging
from typing import Any

from langgraph.checkpoint.memory import MemorySaver
from langgraph.graph import END, START, StateGraph

from agents.nodes import (
    graph_topology_node,
    rca_synthesizer_node,
    remediation_node,
    runbook_rag_node,
    trace_and_log_hunter_node,
    triage_node,
    verification_node,
)
from agents.state import IncidentState

logger = logging.getLogger("sre_platform.graph")


def route_after_rca_synthesizer(state: IncidentState) -> str:
    """
    Route based on confidence and risk level:
    - If low risk and high confidence -> proceed to remediation
    - If high risk or low confidence and not yet approved -> pause/wait for approval
    """
    approval = state.get("approval_status", "PENDING")
    requires_approval = state.get("requires_approval", False)

    if requires_approval and approval != "APPROVED":
        # Pauses workflow at human gate
        return "await_approval"
    return "remediation"


def route_after_verification(state: IncidentState) -> str:
    """
    Check if recovery verified or if retry is warranted:
    - If verified healthy -> END
    - If verification failed and retries remain -> loop back to rca_synthesizer
    - Else -> END
    """
    status = state.get("verification_status", "UNVERIFIED")
    retries = int(state.get("retry_count", 0))

    if status == "VERIFIED_HEALTHY":
        return END

    if retries < 2:
        logger.warning("Verification failed. Retrying RCA pass (attempt %d/2)...", retries + 1)
        return "rca_synthesizer"

    return END


def build_sre_graph(enable_interrupt: bool = True):
    """
    Construct and compile the LangGraph workflow.
    `interrupt_before=['remediation']` enforces human approval when configured.
    """
    workflow = StateGraph(IncidentState)

    # 1. Add agent nodes
    workflow.add_node("triage", triage_node)
    workflow.add_node("trace_and_log_hunter", trace_and_log_hunter_node)
    workflow.add_node("graph_topology", graph_topology_node)
    workflow.add_node("runbook_rag", runbook_rag_node)
    workflow.add_node("rca_synthesizer", rca_synthesizer_node)
    workflow.add_node("remediation", remediation_node)
    workflow.add_node("verification", verification_node)

    # 2. Add sequential investigation edges
    workflow.add_edge(START, "triage")
    workflow.add_edge("triage", "trace_and_log_hunter")
    workflow.add_edge("trace_and_log_hunter", "graph_topology")
    workflow.add_edge("graph_topology", "runbook_rag")
    workflow.add_edge("runbook_rag", "rca_synthesizer")

    # 3. Conditional routing: Auto-remediate vs HITL gate
    workflow.add_conditional_edges(
        "rca_synthesizer",
        route_after_rca_synthesizer,
        {
            "remediation": "remediation",
            "await_approval": "remediation",  # In graph execution, interrupted before this node if interrupt_before is set
        },
    )

    # 4. Remediation to verification
    workflow.add_edge("remediation", "verification")

    # 5. Conditional retry loop or termination
    workflow.add_conditional_edges(
        "verification",
        route_after_verification,
        {
            END: END,
            "rca_synthesizer": "rca_synthesizer",
        },
    )

    checkpointer = MemorySaver() if enable_interrupt else None
    interrupts = ["remediation"] if enable_interrupt else []

    app = workflow.compile(
        checkpointer=checkpointer,
        interrupt_before=interrupts,
    )
    return app


# Compiled graph instances
sre_agent_graph_hitl = build_sre_graph(enable_interrupt=True)
sre_agent_graph_autonomous = build_sre_graph(enable_interrupt=False)


def run_investigation_sync(initial_state: IncidentState, autonomous: bool = False) -> IncidentState:
    """Helper to run investigation end-to-end synchronously."""
    graph = sre_agent_graph_autonomous if autonomous else sre_agent_graph_hitl
    config = {"configurable": {"thread_id": initial_state.get("incident_id", "default_thread")}}

    final_state = graph.invoke(initial_state, config=config)
    return final_state
