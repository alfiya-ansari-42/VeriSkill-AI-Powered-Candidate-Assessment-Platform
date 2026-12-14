
import json
import os
from collections import defaultdict

from dotenv import load_dotenv
from openai import OpenAI


# --------------------------------------------------
# CONFIGURATION
# --------------------------------------------------

load_dotenv()

MODEL = os.getenv("OPENAI_MODEL", "gpt-6-luna")

API_KEY = os.getenv("OPENAI_API_KEY")

if not API_KEY:
    raise ValueError(
        "OPENAI_API_KEY is missing from backend/.env"
    )

client = OpenAI(api_key=API_KEY)


# --------------------------------------------------
# SKILL EXTRACTION PROMPT
# --------------------------------------------------

def build_extraction_prompt(resume_text: str) -> str:

    return f"""
You are an expert professional skill extraction engine
used by an AI-powered recruitment platform.

Your task is to identify genuine, distinct professional
skills from the candidate's complete resume.

The system must work across ALL industries and professions.

Examples of supported domains:
- Software Development
- Data Science and Artificial Intelligence
- Finance and Accounting
- Marketing
- Healthcare
- Engineering
- Human Resources
- Business Administration
- Sales
- Education
- Project Management
- Cybersecurity
- Customer Support
- Other professional domains

IMPORTANT EXTRACTION RULES:

1. ANALYZE THE COMPLETE RESUME

Examine:
- Professional Summary
- Technical Skills
- Professional Skills
- Work Experience
- Projects
- Education
- Certifications

2. EXTRACT GENUINE SKILLS

Identify:
- Technical skills
- Tools and technologies
- Programming languages
- Professional methodologies
- Domain knowledge
- Analytical skills
- Communication skills
- Leadership skills
- Management skills
- Other relevant professional competencies

3. AVOID DUPLICATES

If the same skill appears multiple times, include it once.

For example:
- Python mentioned in Skills and Experience = Python once.
- SQL mentioned in Skills and Projects = SQL once.

4. AVOID OVERLAPPING SKILLS

Do not create multiple skills for essentially the same
capability unless they represent genuinely distinct skills.

For example:
- Data analysis and exploratory data analysis should not
  automatically become two separate skills.
- Data validation and data quality assurance should not
  automatically become two separate skills.

Choose the more specific, well-supported skill when appropriate.

5. DO NOT TURN EVERY RESPONSIBILITY INTO A SKILL

Do not extract ordinary activities, job responsibilities,
achievements, business outcomes or generic phrases as skills.

For example:
- "Improved operational decisions" is not automatically
  a professional skill.
- "Worked with different teams" is not automatically
  a professional skill.
- "Reduced reporting time" is an achievement, not a skill.

However, explicitly demonstrated capabilities such as
cross-functional collaboration may be extracted when
supported by meaningful evidence.

6. AVOID OVERLY LONG SKILL NAMES

Each skill should have a concise, recognizable name.

For example:
- "Precision, recall, and F1-score evaluation" should
  be represented as "Model Evaluation" if supported.
- "Developed automated reporting workflows" may support
  "Workflow Automation".

7. DO NOT INVENT SKILLS

Only extract skills supported by the resume.

Do not infer expertise merely because a candidate
mentions a technology or holds a job title.

8. CATEGORY ASSIGNMENT

Assign each skill an appropriate category.

Use meaningful categories such as:
- Programming Language
- Technical Tool
- Professional Methodology
- Domain Knowledge
- Analytical Skill
- Communication Skill
- Leadership Skill
- Management Skill
- Other Professional Skill

Choose categories according to the actual skill.
Do not force every skill into the same category.

9. EVIDENCE

For every skill, provide a short quotation or close
excerpt from the resume that supports the skill.

10. SOURCE SECTION

Identify where the evidence comes from:
- Professional Summary
- Technical Skills
- Professional Skills
- Professional Experience
- Projects
- Education
- Certifications

If the evidence appears in multiple sections, choose
the strongest supporting section.

11. EXTRACTION QUALITY

Prioritize precision over quantity.

It is better to extract 15 accurate skills than
40 overlapping or weakly supported skills.

RETURN FORMAT:

Return ONLY valid JSON using this structure:

{{
    "skills": [
        {{
            "skill": "Python",
            "category": "Programming Language",
            "source_section": "Technical Skills",
            "evidence": "Programming Python, SQL, JavaScript"
        }}
    ]
}}

If no valid skills are found, return:

{{
    "skills": []
}}

RESUME:

{resume_text}
"""


# --------------------------------------------------
# SKILL EXTRACTION
# --------------------------------------------------

def extract_skills(text: str) -> dict:
    """
    Extract distinct, evidence-supported skills from
    the complete resume using an LLM.

    Supports all professional domains.
    """

    if not text or not text.strip():
        raise ValueError("Resume text is empty.")

    prompt = build_extraction_prompt(text)

    try:

        response = client.responses.create(
            model=MODEL,
            input=[
                {
                    "role": "system",
                    "content": (
                        "You are a precise and reliable "
                        "professional skill extraction engine. "
                        "Follow the requested JSON structure."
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

        response_content = response.output_text

        if not response_content:
            raise ValueError(
                "AI returned an empty extraction response."
            )

        result = json.loads(response_content)

        raw_skills = result.get("skills", [])

        if not isinstance(raw_skills, list):
            raise ValueError(
                "Invalid skill extraction response."
            )

        # ------------------------------------------
        # NORMALIZE AND REMOVE EXACT DUPLICATES
        # ------------------------------------------

        extracted = {}

        for item in raw_skills:

            if not isinstance(item, dict):
                continue

            skill = str(
                item.get("skill", "")
            ).strip()

            category = str(
                item.get("category", "Other Professional Skill")
            ).strip()

            source_section = str(
                item.get("source_section", "Unknown")
            ).strip()

            evidence = str(
                item.get("evidence", "")
            ).strip()

            if not skill:
                continue

            key = skill.casefold()

            if key not in extracted:

                extracted[key] = {
                    "skill": skill,
                    "category": (
                        category or "Other Professional Skill"
                    ),
                    "source_section": (
                        source_section or "Unknown"
                    ),
                    "evidence": evidence,
                }

        skills = list(extracted.values())

        # ------------------------------------------
        # GROUP SKILLS BY CATEGORY
        # ------------------------------------------

        categories = defaultdict(list)

        for item in skills:

            categories[item["category"]].append(
                item["skill"]
            )

        # ------------------------------------------
        # FINAL RESPONSE
        # ------------------------------------------

        return {
            "total_skills": len(skills),
            "categories": dict(categories),
            "skills": skills,
        }

    except json.JSONDecodeError as error:

        raise ValueError(
            "AI returned invalid JSON during skill extraction."
        ) from error

    except Exception as error:

        raise RuntimeError(
            f"AI skill extraction failed: {error}"
        ) from error
