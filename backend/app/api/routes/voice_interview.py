import os
import tempfile
from pathlib import Path

from fastapi import APIRouter, File, HTTPException, UploadFile
from pydantic import BaseModel, Field
from dotenv import load_dotenv
from openai import OpenAI

from app.services.voice_interview_service import (
    start_voice_interview,
    submit_voice_answer,
    finish_voice_interview,
)

load_dotenv()

router = APIRouter(
    prefix="/voice-interview",
    tags=["AI Voice Interviews"],
)

client = OpenAI(api_key=os.getenv("OPENAI_API_KEY"))
TRANSCRIPTION_MODEL = os.getenv(
    "TRANSCRIPTION_MODEL",
    "gpt-4o-mini-transcribe",
)

MAX_AUDIO_BYTES = 20 * 1024 * 1024
ALLOWED_AUDIO_EXTENSIONS = {
    ".webm", ".wav", ".mp3", ".m4a", ".mp4", ".mpeg", ".mpga"
}


class VoiceInterviewStartRequest(BaseModel):
    mode: str
    candidate_name: str = "Candidate"
    resume_text: str = Field(min_length=20, max_length=14000)
    job_title: str = Field(min_length=2, max_length=200)
    job_description: str = Field(default="", max_length=10000)
    candidate_skills: list = Field(default_factory=list)
    self_assessment: dict[str, str] = Field(default_factory=dict)
    matching_summary: dict = Field(default_factory=dict)
    invitation_code: str = Field(default="", max_length=32)


class VoiceAnswerRequest(BaseModel):
    answer_text: str = Field(min_length=1, max_length=12000)


@router.post("/start")
async def start_interview(request: VoiceInterviewStartRequest):
    try:
        return start_voice_interview(
            mode=request.mode,
            candidate_name=request.candidate_name,
            resume_text=request.resume_text,
            job_title=request.job_title,
            job_description=request.job_description,
            candidate_skills=request.candidate_skills,
            self_assessment=request.self_assessment,
            matching_summary=request.matching_summary,
            invitation_code=request.invitation_code,
        )
    except ValueError as error:
        raise HTTPException(status_code=400, detail=str(error))
    except Exception as error:
        raise HTTPException(status_code=500, detail=f"Could not start interview: {error}")


@router.post("/transcribe")
async def transcribe_audio(audio: UploadFile = File(...)):
    extension = Path(audio.filename or "recording.webm").suffix.lower()

    if extension not in ALLOWED_AUDIO_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail="Unsupported audio format. Record using WebM, WAV, MP3 or M4A.",
        )

    content = await audio.read()

    if not content:
        raise HTTPException(status_code=400, detail="Audio recording is empty.")

    if len(content) > MAX_AUDIO_BYTES:
        raise HTTPException(
            status_code=413,
            detail="Audio recording exceeds the 20 MB limit.",
        )

    temp_path = None

    try:
        with tempfile.NamedTemporaryFile(
            suffix=extension,
            delete=False,
        ) as temp_file:
            temp_file.write(content)
            temp_path = temp_file.name

        with open(temp_path, "rb") as audio_file:
            transcription = client.audio.transcriptions.create(
                model=TRANSCRIPTION_MODEL,
                file=audio_file,
            )

        text = (
            transcription
            if isinstance(transcription, str)
            else getattr(transcription, "text", "")
        )

        if not text or not text.strip():
            raise ValueError("No speech could be transcribed from this recording.")

        return {"transcript": text.strip()}

    except ValueError as error:
        raise HTTPException(status_code=422, detail=str(error))
    except Exception as error:
        raise HTTPException(
            status_code=500,
            detail=f"Speech transcription failed: {error}",
        )
    finally:
        if temp_path and os.path.exists(temp_path):
            os.remove(temp_path)


@router.post("/{session_id}/answer")
async def answer_interview_question(
    session_id: str,
    request: VoiceAnswerRequest,
):
    try:
        return submit_voice_answer(session_id, request.answer_text)
    except ValueError as error:
        raise HTTPException(status_code=400, detail=str(error))
    except Exception as error:
        raise HTTPException(
            status_code=500,
            detail=f"Could not process interview answer: {error}",
        )


@router.post("/{session_id}/finish")
async def finish_interview(session_id: str):
    try:
        return finish_voice_interview(session_id)
    except ValueError as error:
        raise HTTPException(status_code=400, detail=str(error))
    except Exception as error:
        raise HTTPException(
            status_code=500,
            detail=f"Could not finish interview: {error}",
        )
