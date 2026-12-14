from datetime import datetime, timezone
from typing import Any

VOICE_INTERVIEW_STORE: dict[str, dict[str, Any]] = {}


def save_voice_interview(session: dict) -> None:
    session_id = session.get("session_id")
    if not session_id:
        raise ValueError("Voice interview must contain a session_id.")
    VOICE_INTERVIEW_STORE[session_id] = session


def get_voice_interview(session_id: str) -> dict | None:
    return VOICE_INTERVIEW_STORE.get(session_id)


def update_voice_interview(session_id: str, updates: dict) -> dict | None:
    session = VOICE_INTERVIEW_STORE.get(session_id)
    if session is None:
        return None
    session.update(updates)
    session["updated_at"] = datetime.now(timezone.utc).isoformat()
    return session
