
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


def analyze_job_description(text: str) -> dict:
    """
    Analyze a job description and extract its requirements,
    skills, responsibilities and qualifications.
    Supports all professional domains.
    """

    if not text or not text.strip():
        raise ValueError("Job description is empty.")

    prompt = f"""
You are an expert recruitment and job description analysis system.

Analyze the complete job description.

Extract:
1. Job title
2. Seniority level
3. Professional domain
4. Minimum experience required
5. Required skills
6. Preferred skills
7. Main responsibilities
8. Required qualifications
9. Important tools and technologies

RULES:

- Support all professional industries.
- Do not use a predefined skill dictionary.
- Separate mandatory and preferred skills.
- Extract genuine professional skills.
- Avoid duplicate skills.
- Do not invent requirements.
- Keep skill names concise.
- Use null when information is unavailable.
- Use empty lists when no items are found.

For every skill, provide:
- skill
- category
- importance
- evidence

Return ONLY valid JSON in this structure:

{{
    "job_title": "Data Analyst",
    "seniority_level": "Mid-level",
    "domain": "Data Analytics",
    "minimum_experience_years": 2,
    "required_skills": [
        {{
            "skill": "Python",
            "category": "Programming Language",
            "importance": "Required",
            "evidence": "Must have experience using Python."
        }}
    ],
    "preferred_skills": [
        {{
            "skill": "Power BI",
            "category": "Business Intelligence Tool",
            "importance": "Preferred",
            "evidence": "Experience with Power BI is an advantage."
        }}
    ],
    "responsibilities": [],
    "qualifications": [],
    "tools_and_technologies": []
}}

JOB DESCRIPTION:

{text}
"""

    try:
        response = client.responses.create(
            model=MODEL,
            input=[
                {
                    "role": "system",
                    "content": (
                        "You are a precise recruitment "
                        "and job description analysis assistant. "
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
            raise ValueError("AI returned an empty response.")

        result = json.loads(content)

        required_fields = [
            "job_title",
            "seniority_level",
            "domain",
            "minimum_experience_years",
            "required_skills",
            "preferred_skills",
            "responsibilities",
            "qualifications",
            "tools_and_technologies",
        ]

        for field in required_fields:
            if field not in result:
                raise ValueError(
                    f"Missing field in AI response: {field}"
                )

        if not isinstance(result["required_skills"], list):
            raise ValueError("Invalid required_skills structure.")

        if not isinstance(result["preferred_skills"], list):
            raise ValueError("Invalid preferred_skills structure.")

        return result

    except json.JSONDecodeError as error:
        raise ValueError(
            "AI returned invalid JSON during job analysis."
        ) from error

    except Exception as error:
        raise RuntimeError(
            f"Job description analysis failed: {error}"
        ) from error
