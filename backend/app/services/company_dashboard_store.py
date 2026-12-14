"""In-memory registry for completed candidate interviews.

No database or external persistence is used. Candidate results and reports are
available only while this backend process is running and are cleared on restart.
"""
from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

_CANDIDATES: dict[str, dict[str, Any]] = {}


def save_completed_candidate(session: dict[str, Any]) -> None:
    evaluation = session.get("evaluation") or {}
    invitation_code = (session.get("invitation_code") or "").strip().upper()
    # Only company-invited candidates appear in the company dashboard.
    if not invitation_code or not evaluation:
        return

    completed_at = session.get("completed_at") or datetime.now(timezone.utc).isoformat()
    _CANDIDATES[session["session_id"]] = {
        "session_id": session["session_id"],
        "invitation_code": invitation_code,
        "candidate_name": session.get("candidate_name") or "Candidate",
        "job_title": session.get("job_title") or "Not provided",
        "score": float(evaluation.get("overall_score") or 0),
        "completed_at": completed_at,
        "evaluation": evaluation,
        "transcript": evaluation.get("transcript") or session.get("conversation") or [],
    }


def list_candidates() -> list[dict[str, Any]]:
    ordered = sorted(
        _CANDIDATES.values(),
        key=lambda item: (-float(item.get("score", 0)), item.get("completed_at", "")),
    )
    return [{**item_summary, "rank": rank} for rank, item_summary in enumerate(
        ({key: value for key, value in item.items()
         if key not in {"evaluation", "transcript"}} for item in ordered),
        start=1,
    )]


def get_candidate(session_id: str) -> dict[str, Any] | None:
    candidate = _CANDIDATES.get(session_id)
    return dict(candidate) if candidate is not None else None
