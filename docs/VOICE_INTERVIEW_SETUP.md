# Unified candidate assessment and AI voice interview

The **Assessments** screen contains the entire candidate workflow in one page.

## Workflow

1. Upload a candidate resume and job description.
2. Select **Analyze candidate profile**. The frontend calls the resume parser, job-description analyzer, and skill-matching API.
3. Review the overall match percentage, matched skills, partially matched skills, missing required skills, preferred skills, and additional candidate skills.
4. Obtain candidate consent before starting the interview.
5. Start the staged AI interview. Questions progress from introduction and experience to technical discussion and workplace scenarios.
6. The candidate can record an answer or type/edit the transcript before submitting it.
7. Review the evidence-based evaluation when the interview is complete.

## Models

- `OPENAI_MODEL` / `LLM_MODEL`: configured language model for interview generation and evaluation.
- `TRANSCRIPTION_MODEL`: dedicated audio transcription model. It must support the transcription endpoint; do not set it to a text-only language model.

## API endpoints

- `POST /api/resume/upload`
- `POST /api/job-description/upload`
- `POST /api/matching/compare`
- `POST /api/voice-interview/start`
- `POST /api/voice-interview/transcribe`
- `POST /api/voice-interview/{session_id}/answer`
- `POST /api/voice-interview/{session_id}/finish`

## Notes

The interview currently uses browser recording plus server-side transcription, not a continuous real-time voice conversation. The candidate may review/edit the transcript before submitting an answer. Communication evaluation is based on answer clarity, relevance, and structure—not accent or vocal characteristics.
