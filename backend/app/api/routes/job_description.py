
from fastapi import APIRouter, UploadFile, File, HTTPException
from pathlib import Path
import tempfile

from app.services.resume_parser import parse_resume
from app.services.job_description_analyzer import analyze_job_description


router = APIRouter(
    prefix="/job-description",
    tags=["Job Description"]
)


@router.post("/upload")
async def upload_job_description(
    file: UploadFile = File(...)
):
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

        document = parse_resume(temp_path)

        analysis = analyze_job_description(
            document["extracted_text"]
        )

        return {
            "message": "Job description analyzed successfully",
            "job_description": {
                "filename": file.filename,
                "file_type": extension,
                "extracted_text": document["extracted_text"],
                "analysis": analysis
            }
        }

    except (ValueError, FileNotFoundError) as error:
        raise HTTPException(
            status_code=400,
            detail=str(error)
        )

    except Exception as error:
        raise HTTPException(
            status_code=500,
            detail=str(error)
        )

    finally:
        if temp_path and Path(temp_path).exists():
            Path(temp_path).unlink()
