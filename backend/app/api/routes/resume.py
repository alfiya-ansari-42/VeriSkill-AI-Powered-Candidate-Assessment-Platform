
from fastapi import APIRouter, UploadFile, File, HTTPException
from pathlib import Path
import tempfile

from app.services.resume_parser import parse_resume
from app.services.skill_extractor import extract_skills

router = APIRouter(prefix="/resume", tags=["Resume"])


@router.post("/upload")
async def upload_resume(file: UploadFile = File(...)):

    extension = Path(file.filename or "").suffix.lower()

    if extension not in [".pdf", ".docx"]:
        raise HTTPException(
            status_code=400,
            detail="Only PDF and DOCX files are supported."
        )

    content = await file.read()

    if not content:
        raise HTTPException(
            status_code=400,
            detail="Empty file."
        )

    if len(content) > 5 * 1024 * 1024:
        raise HTTPException(
            status_code=413,
            detail="File exceeds 5 MB."
        )

    temp_path = None

    try:
        with tempfile.NamedTemporaryFile(
            suffix=extension,
            delete=False
        ) as temp_file:

            temp_file.write(content)
            temp_path = temp_file.name

        # Step 1: Extract resume text
        resume_data = parse_resume(temp_path)

        # Step 2: Extract technical skills
        skill_data = extract_skills(
            resume_data["extracted_text"]
        )

        return {
            "message": "Resume processed successfully",
            "resume": {
                **resume_data,
                "skills": skill_data
            }
        }

    except (ValueError, FileNotFoundError) as error:
        raise HTTPException(
            status_code=400,
            detail=str(error)
        )

    finally:
        if temp_path and Path(temp_path).exists():
            Path(temp_path).unlink()
