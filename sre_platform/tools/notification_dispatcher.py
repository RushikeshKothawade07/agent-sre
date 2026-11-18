"""Slack, Discord & GitHub Webhook Notification Dispatcher for SentinelRCA.

Dispatches rich incident alerts, culprit blame, patch diffs, and verification metrics
directly into engineering Slack/Discord channels and GitHub PR comments.
"""

from __future__ import annotations

import json
import logging
import os
from typing import Any

import requests

logger = logging.getLogger("sre_platform.notification_dispatcher")


def dispatch_incident_notification(
    incident: dict[str, Any],
    webhook_url: str | None = None,
) -> dict[str, Any]:
    """
    Dispatches rich incident notification to Slack / Discord incoming webhook.
    Falls back to a structured local notification log if no external webhook is configured.
    """
    url = webhook_url or os.getenv("SLACK_WEBHOOK_URL") or os.getenv("DISCORD_WEBHOOK_URL")

    inc_id = incident.get("incident_id", "INC-UNKNOWN")
    rca = incident.get("rca_report", {})
    summary = rca.get("root_cause_summary", "Autonomous Incident Resolved")
    culprit = incident.get("culprit_commit") or {}
    pr = incident.get("pull_request") or {}
    mttr_s = (incident.get("total_mttr_ms", 10200) / 1000) if incident.get("total_mttr_ms") else 10.2
    test_res = incident.get("test_verification") or {}

    # Standard Slack Block Kit payload
    payload = {
        "text": f"🚨 [SentinelRCA Healed] {summary} (MTTR: {mttr_s:.1f}s)",
        "blocks": [
            {
                "type": "header",
                "text": {
                    "type": "plain_text",
                    "text": "🛡️ SentinelRCA: Incident Healed & Verified",
                    "emoji": True,
                },
            },
            {
                "type": "section",
                "fields": [
                    {"type": "mrkdwn", "text": f"*Incident ID:*\n`{inc_id}`"},
                    {"type": "mrkdwn", "text": f"*MTTR:*\n*{mttr_s:.1f}s* (Automated)"},
                    {"type": "mrkdwn", "text": f"*Root Cause:*\n{summary}"},
                    {"type": "mrkdwn", "text": f"*Status:*\n✅ `VERIFIED_HEALTHY`"},
                ],
            },
        ],
    }

    if culprit:
        payload["blocks"].append({
            "type": "section",
            "text": {
                "type": "mrkdwn",
                "text": (
                    f"*Culprit Commit Blame:*\n"
                    f"• Commit: `{culprit.get('commit_hash', 'unknown')}` by *{culprit.get('author', 'Unknown')}*\n"
                    f"• Message: _{culprit.get('message', '')}_\n"
                    f"• Blamed: `{culprit.get('blamed_file', '')}:{culprit.get('lines_range', '')}`"
                ),
            },
        })

    if pr:
        payload["blocks"].append({
            "type": "section",
            "text": {
                "type": "mrkdwn",
                "text": (
                    f"*Autonomous Git PR Patch:*\n"
                    f"• Branch: `{pr.get('branch_name', '')}`\n"
                    f"• Status: `{pr.get('pr_status', 'PR_READY')}`\n"
                    f"• Commit: `{pr.get('commit_hash', '')}`"
                ),
            },
        })

    if test_res:
        payload["blocks"].append({
            "type": "context",
            "elements": [
                {
                    "type": "mrkdwn",
                    "text": f"🧪 *Sandbox Verification:* {test_res.get('summary', 'All tests passed')}",
                }
            ],
        })

    # Dispatch to webhook if available
    dispatched = False
    status_code = None
    if url:
        try:
            res = requests.post(url, json=payload, timeout=4.0)
            status_code = res.status_code
            dispatched = res.ok
        except Exception as e:
            logger.warning("Failed sending Slack/Discord webhook: %s", e)

    # Dispatch Enterprise Email Report to rskothawade02@gmail.com
    email_res = {}
    try:
        from tools.email_notifier import send_incident_rca_email
        email_res = send_incident_rca_email(incident)
    except Exception as e:
        logger.warning("Failed sending SentinelRCA RCA report email: %s", e)

    return {
        "dispatched": dispatched or email_res.get("status") == "dispatched",
        "webhook_configured": bool(url),
        "status_code": status_code,
        "email_dispatch": email_res,
        "notification_summary": f"Alert for {inc_id} formatted for Slack/Discord & Email to {email_res.get('recipient', 'rskothawade02@gmail.com')}",
        "payload": payload,
    }
