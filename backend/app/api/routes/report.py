
from fastapi import APIRouter, HTTPException
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from typing import Any
from io import BytesIO

from app.services.assessment_store import get_assessment
from app.services.report_generator import create_competency_report


router = APIRouter(
    prefix="/report",
    tags=["Competency Report"]
)


class ReportRequest(BaseModel):
    assessment_id: str
    candidate_name: str = "Candidate"
    candidate_email: str = ""
    company_name: str = ""
    job_title: str = "Not provided"

    resume_analysis: dict[str, Any] = Field(default_factory=dict)
    matching_result: dict[str, Any] = Field(default_factory=dict)
    evaluation_result: dict[str, Any]


@router.post("/generate")
def generate_report(request: ReportRequest):

    assessment = get_assessment(request.assessment_id)

    if not assessment:
        raise HTTPException(
            status_code=404,
            detail=(
                "Assessment not found or expired. "
                "Generate a new assessment before creating the report."
            )
        )

    if not request.evaluation_result.get("evaluations"):
        raise HTTPException(
            status_code=400,
            detail="Evaluation results are missing."
        )

    try:
        pdf_buffer = create_competency_report(
            candidate_name=request.candidate_name,
            candidate_email=request.candidate_email,
            company_name=request.company_name,
            job_title=request.job_title,
            resume_analysis=request.resume_analysis,
            matching_result=request.matching_result,
            assessment=assessment,
            evaluation_result=request.evaluation_result
        )

        filename = (
            f"VeriSkill_Competency_Report_"
            f"{request.assessment_id[:8]}.pdf"
        )

        return StreamingResponse(
            BytesIO(pdf_buffer.getvalue()),
            media_type="application/pdf",
            headers={
                "Content-Disposition": (
                    f'attachment; filename="{filename}"'
                )
            }
        )

    except Exception as error:
        raise HTTPException(
            status_code=500,
            detail=f"Could not generate competency report: {str(error)}"
        )
