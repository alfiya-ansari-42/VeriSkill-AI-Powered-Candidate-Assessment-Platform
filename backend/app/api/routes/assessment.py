
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from app.services.assessment_generator import generate_assessment


router = APIRouter(
    prefix="/assessment",
    tags=["Assessment Generation"]
)


class AssessmentRequest(BaseModel):
    candidate_skills: list[dict]
    job_requirements: dict
    matching_result: dict
    number_of_questions: int = Field(default=10, ge=5, le=20)


@router.post("/generate")
async def create_assessment(request: AssessmentRequest):

    try:
        assessment = generate_assessment(
            candidate_skills=request.candidate_skills,
            job_requirements=request.job_requirements,
            matching_result=request.matching_result,
            number_of_questions=request.number_of_questions,
        )

        # Remove private evaluation information from candidate response.
        public_questions = []

        for question in assessment["questions"]:
            public_questions.append({
                key: value
                for key, value in question.items()
                if key not in [
                    "expected_answer_points",
                    "evaluation_criteria",
                ]
            })

        public_assessment = {
            key: value
            for key, value in assessment.items()
            if key != "questions"
        }

        public_assessment["questions"] = public_questions

        return {
            "message": "Assessment generated successfully",
            "assessment": public_assessment,
        }

    except ValueError as error:
        raise HTTPException(status_code=400, detail=str(error))

    except Exception as error:
        raise HTTPException(status_code=500, detail=str(error))
