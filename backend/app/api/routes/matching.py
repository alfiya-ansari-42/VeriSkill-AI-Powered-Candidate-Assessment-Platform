
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from app.services.matching_service import compare_skills


router = APIRouter(
    prefix="/matching",
    tags=["Skill Matching"]
)


class MatchingRequest(BaseModel):
    candidate_skills: list[dict] = Field(
        ...,
        description="Skills extracted from the candidate resume."
    )

    job_requirements: dict = Field(
        ...,
        description="Analysis returned by the job description endpoint."
    )


@router.post("/compare")
async def match_candidate(request: MatchingRequest):

    try:
        result = compare_skills(
            candidate_skills=request.candidate_skills,
            job_requirements=request.job_requirements
        )

        return {
            "message": "Candidate skill matching completed successfully",
            "matching_result": result
        }

    except ValueError as error:
        raise HTTPException(
            status_code=400,
            detail=str(error)
        )

    except Exception as error:
        raise HTTPException(
            status_code=500,
            detail=str(error)
        )
