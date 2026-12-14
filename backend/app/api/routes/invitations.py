from fastapi import APIRouter, Header, HTTPException
from pydantic import BaseModel, Field

from app.services.invitation_store import create_invitation, verify_invitation

router = APIRouter(prefix="/invitations", tags=["Interview Invitations"])


class CreateInvitationRequest(BaseModel):
    job_title: str = Field(min_length=2, max_length=200)
    job_description: str = Field(min_length=20, max_length=30000)
    job_analysis: dict = Field(default_factory=dict)
    filename: str = Field(default="Job description", max_length=255)
    interview_config: dict = Field(default_factory=dict)


class VerifyInvitationRequest(BaseModel):
    code: str = Field(min_length=4, max_length=32)


@router.post("/create")
def create(request: CreateInvitationRequest, x_company_identifier: str | None = Header(default=None)):
    # Creating interview opportunities is a company-only action.
    if x_company_identifier != "4242":
        raise HTTPException(status_code=401, detail="Company verification is required to create an invitation.")
    config = request.interview_config or {}
    question_count = config.get("question_count", 12)
    if question_count not in {10, 12, 15, 20, 25, 30}:
        raise HTTPException(status_code=422, detail="Question count must be 10, 12, 15, 20, 25 or 30.")
    if config.get("technical_level", "Intermediate") not in {"Beginner", "Intermediate", "Advanced"}:
        raise HTTPException(status_code=422, detail="Technical level must be Beginner, Intermediate or Advanced.")
    weights = config.get("weights") or {}
    keys = ("technical", "coding", "project", "case_study")
    if set(weights) != set(keys) or any(isinstance(weights[k], bool) or not isinstance(weights[k], (int, float)) or weights[k] < 0 for k in keys) or sum(weights.values()) != 100:
        raise HTTPException(status_code=422, detail="Assessment weights must be non-negative and total exactly 100%.")
    config = {"question_count": question_count, "technical_level": config.get("technical_level", "Intermediate"), "weights": {k: int(weights[k]) for k in keys}}
    try:
        return {"message": "Invitation created", **create_invitation(
            job_title=request.job_title,
            job_description=request.job_description,
            job_analysis=request.job_analysis,
            filename=request.filename,
            interview_config=config,
        )}
    except Exception as error:
        raise HTTPException(status_code=500, detail=f"Could not create invitation: {error}")


@router.post("/verify")
def verify(request: VerifyInvitationRequest):
    invitation = verify_invitation(request.code)
    if invitation is None:
        raise HTTPException(status_code=404, detail="Invitation code is invalid or expired.")
    return {"message": "Invitation verified", "code": request.code.strip().upper(), "invitation": invitation}
