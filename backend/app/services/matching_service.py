
import json
import os

from dotenv import load_dotenv
from openai import OpenAI


load_dotenv()

MODEL = os.getenv("OPENAI_MODEL", "gpt-6-luna")
API_KEY = os.getenv("OPENAI_API_KEY")

if not API_KEY:
    raise ValueError("OPENAI_API_KEY is missing from backend/.env")

client = OpenAI(api_key=API_KEY)


def compare_skills(
    candidate_skills: list,
    job_requirements: dict
) -> dict:
    """
    Compare candidate skills against job requirements.

    Required skill scoring:
        Matched          = 1 point
        Partially Matched = 0.5 points
        Missing          = 0 points

    The final percentage is calculated in Python.
    """

    if not isinstance(candidate_skills, list) or not candidate_skills:
        raise ValueError("Candidate skills are required.")

    if not isinstance(job_requirements, dict):
        raise ValueError("Job requirements must be an object.")

    required_skills = job_requirements.get("required_skills", [])
    preferred_skills = job_requirements.get("preferred_skills", [])

    if not isinstance(required_skills, list):
        raise ValueError("Required skills must be a list.")

    if not isinstance(preferred_skills, list):
        raise ValueError("Preferred skills must be a list.")

    if not required_skills and not preferred_skills:
        raise ValueError("No job skills are available for matching.")

    prompt = f"""
You are an evidence-based recruitment skill matching system.

Compare the candidate's resume skills against the job requirements.

CANDIDATE SKILLS:
{json.dumps(candidate_skills, ensure_ascii=False)}

REQUIRED JOB SKILLS:
{json.dumps(required_skills, ensure_ascii=False)}

PREFERRED JOB SKILLS:
{json.dumps(preferred_skills, ensure_ascii=False)}

MATCHING RULES:

1. Evaluate every required and preferred job skill.
2. Use semantic matching, not just exact word matching.
3. Consider equivalent technologies and closely related
   capabilities when justified by evidence.
4. MATCHED:
   Clear evidence demonstrates the requested skill.
5. PARTIALLY MATCHED:
   Related evidence exists, but does not fully demonstrate
   the requested skill.
6. MISSING:
   No supporting evidence exists in the candidate resume.
7. Do not invent candidate experience.
8. Do not assume proficiency from a skill mention alone.
9. Preserve the original job skill name in each result.
10. Include candidate evidence whenever available.
11. Do not classify a skill as matched simply because
    it is related to another skill.

Return ONLY valid JSON in this structure:

{{
    "matched_skills": [],
    "partially_matched_skills": [],
    "missing_skills": [],
    "matched_preferred_skills": [],
    "partially_matched_preferred_skills": [],
    "missing_preferred_skills": [],
    "additional_candidate_skills": [],
    "summary": "Brief evidence-based assessment."
}}

Each skill item must use this structure:

{{
    "skill": "Python",
    "match_status": "Matched",
    "job_importance": "Required",
    "candidate_evidence": "Developed Python workflows.",
    "explanation": "The resume directly demonstrates Python usage."
}}

For additional candidate skills, use:

{{
    "skill": "JavaScript",
    "category": "Programming Language",
    "candidate_evidence": "Listed in the candidate's technical skills."
}}

IMPORTANT:
- Include every job skill in exactly one appropriate result list.
- Do not omit any required or preferred job skill.
- Additional candidate skills must not duplicate job requirements.
- Do not calculate the match percentage. The application calculates it.

"""


    try:
        response = client.responses.create(
            model=MODEL,
            input=[
                {
                    "role": "system",
                    "content": (
                        "You are a precise, evidence-based "
                        "recruitment skill matching assistant. "
                        "Return valid JSON only."
                    ),
                },
                {
                    "role": "user",
                    "content": prompt,
                },
            ],
            text={
                "format": {
                    "type": "json_object"
                }
            },
        )

        content = response.output_text

        if not content:
            raise ValueError("AI returned an empty matching response.")

        result = json.loads(content)

        result_fields = [
            "matched_skills",
            "partially_matched_skills",
            "missing_skills",
            "matched_preferred_skills",
            "partially_matched_preferred_skills",
            "missing_preferred_skills",
            "additional_candidate_skills",
        ]

        for field in result_fields:
            if not isinstance(result.get(field), list):
                raise ValueError(
                    f"Invalid matching response: {field}"
                )

        # Calculate score using required skills only.
        matched_count = len(result["matched_skills"])
        partial_count = len(result["partially_matched_skills"])
        missing_count = len(result["missing_skills"])

        total_required = (
            matched_count + partial_count + missing_count
        )

        if total_required:
            score = (
                (matched_count + partial_count * 0.5)
                / total_required
            ) * 100

            score = round(score, 2)
        else:
            score = None

        result["overall_match_percentage"] = score

        result["scoring"] = {
            "matched": matched_count,
            "partially_matched": partial_count,
            "missing": missing_count,
            "total_required_skills": total_required,
        }

        return result

    except json.JSONDecodeError as error:
        raise ValueError(
            "AI returned invalid JSON during skill matching."
        ) from error

    except Exception as error:
        raise RuntimeError(
            f"Skill matching failed: {error}"
        ) from error
