
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes import resume
from app.api.routes import job_description
from app.api.routes import matching
from app.api.routes import assessment
from app.api.routes import evaluation
from app.api.routes import voice_interview
from app.api.routes import invitations
from app.api.routes import company

app = FastAPI(
    title="VeriSkill API",
    description="AI-Powered Competency Verification Platform",
    version="1.0.0"
)

# Allow the React frontend to communicate with FastAPI
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173"
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Register API routes
app.include_router(resume.router, prefix="/api")
app.include_router(job_description.router, prefix="/api")
app.include_router(matching.router, prefix="/api")
app.include_router(assessment.router, prefix="/api")
app.include_router(evaluation.router, prefix="/api")
app.include_router(voice_interview.router, prefix="/api")
app.include_router(invitations.router, prefix="/api")
app.include_router(company.router, prefix="/api")

@app.get("/")
def home():
    return {
        "message": "Welcome to VeriSkill!",
        "status": "API is running successfully"
    }

@app.get("/health")
def health_check():
    return {"status": "healthy"}
