"""In-memory storage for company-created interview invitations.

No database or external persistence is used. Invitations remain available only
for the lifetime of the running backend process and are cleared on restart.
"""
from __future__ import annotations

import secrets
from datetime import datetime, timedelta, timezone
from typing import Any

_INVITATIONS: dict[str, dict[str, Any]] = {}


def create_invitation(*, job_title: str, job_description: str,
                      job_analysis: dict[str, Any], filename: str, interview_config: dict[str, Any] | None = None) -> dict[str, Any]:
    code = f"VS-{secrets.token_hex(3).upper()}"
    created = datetime.now(timezone.utc)
    expires = created + timedelta(days=30)
    _INVITATIONS[code] = {
        "job_title": job_title,
        "job_description": job_description,
        "job_analysis": job_analysis,
        "filename": filename,
        "interview_config": interview_config or {"question_count": 12, "technical_level": "Intermediate", "weights": {"technical": 30, "coding": 25, "project": 25, "case_study": 20}},
        "created_at": created.isoformat(),
        "expires_at": expires.isoformat(),
    }
    return {"code": code, "job_title": job_title, "expires_at": expires.isoformat()}


def verify_invitation(code: str) -> dict[str, Any] | None:
    normalized_code = (code or "").strip().upper()
    invitation = _INVITATIONS.get(normalized_code)
    if invitation is None:
        return None
    if datetime.fromisoformat(invitation["expires_at"]) < datetime.now(timezone.utc):
        _INVITATIONS.pop(normalized_code, None)
        return None
    return {
        "job_title": invitation["job_title"],
        "job_description": invitation["job_description"],
        "job_analysis": invitation["job_analysis"],
        "filename": invitation["filename"],
        "interview_config": invitation.get("interview_config") or {"question_count": 12, "technical_level": "Intermediate", "weights": {"technical": 30, "coding": 25, "project": 25, "case_study": 20}},
    }
