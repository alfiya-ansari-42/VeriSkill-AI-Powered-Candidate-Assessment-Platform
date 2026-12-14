
# Temporary in-memory assessment storage.
# Data is lost when the backend restarts.

ASSESSMENT_STORE: dict[str, dict] = {}


def save_assessment(assessment: dict) -> None:
    """Store the complete assessment, including private evaluation data."""
    assessment_id = assessment.get("assessment_id")

    if not assessment_id:
        raise ValueError("Assessment must contain an assessment_id.")

    ASSESSMENT_STORE[assessment_id] = assessment


def get_assessment(assessment_id: str) -> dict | None:
    """Retrieve a stored assessment by its ID."""
    return ASSESSMENT_STORE.get(assessment_id)


def delete_assessment(assessment_id: str) -> bool:
    """Delete an assessment. Returns True if it existed."""
    return ASSESSMENT_STORE.pop(assessment_id, None) is not None
