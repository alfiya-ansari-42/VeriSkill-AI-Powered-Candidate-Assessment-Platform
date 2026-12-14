
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from app.services.assessment_store import get_assessment
from app.services.answer_evaluator import evaluate_answers


router = APIRouter(
    prefix="/evaluation",
    tags=["Answer Evaluation"]
)


class CandidateAnswer(BaseModel):
    question_id: str
    answer: str


class EvaluationRequest(BaseModel):
    assessment_id: str
    answers: list[CandidateAnswer]


@router.post("/submit")
async def submit_answers(request: EvaluationRequest):

    try:
        assessment = get_assessment(request.assessment_id)

        if assessment is None:
            raise HTTPException(
                status_code=404,
                detail=(
                    "Assessment not found or expired. "
                    "Generate a new assessment."
                ),
            )

        answer_data = [
            answer.model_dump()
            for answer in request.answers
        ]

        result = evaluate_answers(
            assessment=assessment,
            candidate_answers=answer_data,
        )

        return {
            "message": "Candidate answers evaluated successfully",
            "assessment_id": request.assessment_id,
            "evaluation_result": result,
        }

    except HTTPException:
        raise

    except ValueError as error:
        raise HTTPException(
            status_code=400,
            detail=str(error),
        )

    except Exception as error:
        raise HTTPException(
            status_code=500,
            detail=str(error),
        )
