
import json
import os
import uuid

from datetime import datetime, timezone

from dotenv import load_dotenv
from openai import OpenAI

from app.services.assessment_store import save_assessment


load_dotenv()

MODEL = os.getenv("OPENAI_MODEL", "gpt-6-luna")
API_KEY = os.getenv("OPENAI_API_KEY")

if not API_KEY:
    raise ValueError("OPENAI_API_KEY is missing from backend/.env")

client = OpenAI(api_key=API_KEY)


ALLOWED_QUESTION_TYPES = {
    "mcq",
    "coding",
    "case_study",
}

ALLOWED_DIFFICULTIES = {
    "easy",
    "medium",
    "hard",
}

ALLOWED_PROFICIENCY_LEVELS = {
    "beginner",
    "intermediate",
    "advanced",
}


def _validate_self_assessment(self_assessment: dict | None) -> dict:
    """
    Validate and normalize candidate-declared skill levels.

    Expected format:
    {
        "Python": "Intermediate",
        "SQL": "Advanced"
    }
    """
    if self_assessment is None:
        return {}

    if not isinstance(self_assessment, dict):
        raise ValueError("Self-assessment must be a dictionary.")

    normalized = {}

    for skill, level in self_assessment.items():
        if not isinstance(skill, str) or not skill.strip():
            raise ValueError("Self-assessment contains an invalid skill.")

        if not isinstance(level, str):
            raise ValueError(
                f"Invalid proficiency level for {skill}."
            )

        normalized_level = level.strip().lower()

        if normalized_level not in ALLOWED_PROFICIENCY_LEVELS:
            raise ValueError(
                f"Invalid proficiency level for {skill}. "
                "Choose Beginner, Intermediate or Advanced."
            )

        normalized[skill.strip()] = normalized_level.capitalize()

    return normalized


def _validate_question(question: dict, index: int) -> None:
    """Validate common and question-type-specific fields."""

    if not isinstance(question, dict):
        raise ValueError(f"Invalid question Q{index}.")

    required_fields = [
        "skill",
        "question_type",
        "difficulty",
        "question",
        "expected_answer_points",
        "evaluation_criteria",
        "maximum_score",
    ]

    for field in required_fields:
        if field not in question:
            raise ValueError(
                f"Question Q{index} is missing {field}."
            )

    question_type = str(question["question_type"]).strip().lower()

    if question_type not in ALLOWED_QUESTION_TYPES:
        raise ValueError(
            f"Question Q{index} has unsupported type: {question_type}."
        )

    question["question_type"] = question_type

    difficulty = str(question["difficulty"]).strip().lower()

    if difficulty not in ALLOWED_DIFFICULTIES:
        raise ValueError(
            f"Question Q{index} has an invalid difficulty."
        )

    question["difficulty"] = difficulty.capitalize()

    if not isinstance(question["skill"], str) or not question["skill"].strip():
        raise ValueError(f"Invalid skill in Q{index}.")

    if not isinstance(question["question"], str) or not question["question"].strip():
        raise ValueError(f"Invalid question text in Q{index}.")

    if not isinstance(question["expected_answer_points"], list):
        raise ValueError(f"Invalid answer points in Q{index}.")

    if not isinstance(question["evaluation_criteria"], list):
        raise ValueError(f"Invalid evaluation criteria in Q{index}.")

    if question["maximum_score"] != 10:
        raise ValueError(f"Q{index} must be worth 10 points.")

    if question_type == "mcq":
        options = question.get("options")
        correct_answer_index = question.get("correct_answer_index")

        if not isinstance(options, list) or len(options) < 2:
            raise ValueError(
                f"MCQ Q{index} must contain at least two options."
            )

        if not all(isinstance(option, str) for option in options):
            raise ValueError(f"Invalid options in Q{index}.")

        if (
            not isinstance(correct_answer_index, int)
            or isinstance(correct_answer_index, bool)
            or not 0 <= correct_answer_index < len(options)
        ):
            raise ValueError(
                f"Invalid correct answer index in Q{index}."
            )

    elif question_type == "coding":
        if not isinstance(question.get("language"), str):
            raise ValueError(
                f"Coding Q{index} must specify a programming language."
            )

        if not isinstance(question.get("starter_code", ""), str):
            raise ValueError(
                f"Invalid starter code in Q{index}."
            )

        test_cases = question.get("test_cases")

        if not isinstance(test_cases, list) or not test_cases:
            raise ValueError(
                f"Coding Q{index} must contain test cases."
            )

        for test_case in test_cases:
            if not isinstance(test_case, dict):
                raise ValueError(
                    f"Invalid test case in coding Q{index}."
                )

            if "input" not in test_case or "expected_output" not in test_case:
                raise ValueError(
                    f"Test cases in Q{index} need input and expected_output."
                )

    elif question_type == "case_study":
        if not isinstance(question.get("scenario"), str):
            raise ValueError(
                f"Case study Q{index} must contain a scenario."
            )

        tasks = question.get("tasks")

        if not isinstance(tasks, list) or not tasks:
            raise ValueError(
                f"Case study Q{index} must contain at least one task."
            )


def generate_assessment(
    candidate_skills: list,
    job_requirements: dict,
    matching_result: dict,
    number_of_questions: int = 10,
    candidate_self_assessment: dict | None = None,
) -> dict:
    """
    Generate a personalized assessment using AI-selected question types.

    Supported question types:
    - mcq
    - coding
    - case_study

    Private answer keys, test cases and evaluation rubrics are stored
    with the assessment and must not be returned to the candidate.
    """

    if not candidate_skills:
        raise ValueError("Candidate skills are required.")

    if not job_requirements:
        raise ValueError("Job requirements are required.")

    if not matching_result:
        raise ValueError("Skill matching results are required.")

    if not isinstance(number_of_questions, int) or isinstance(number_of_questions, bool):
        raise ValueError("Question count must be an integer.")

    if not 5 <= number_of_questions <= 20:
        raise ValueError("Question count must be between 5 and 20.")

    declared_levels = _validate_self_assessment(
        candidate_self_assessment
    )

    prompt = f"""
You are an expert professional competency assessment designer.

Create exactly {number_of_questions} assessment questions for a
candidate applying for the job described below.

CANDIDATE SKILLS:
{json.dumps(candidate_skills, ensure_ascii=False)}

JOB REQUIREMENTS:
{json.dumps(job_requirements, ensure_ascii=False)}

SKILL MATCHING RESULTS:
{json.dumps(matching_result, ensure_ascii=False)}

CANDIDATE SELF-ASSESSMENT:
{json.dumps(declared_levels, ensure_ascii=False)}

QUESTION TYPE SELECTION:

You must choose the most appropriate question type for each skill.
Do not use a fixed distribution. Select question formats based on
the actual requirements of the role and the skill being assessed.

Supported formats:

1. mcq
   - Use for conceptual knowledge, terminology, principles,
     technical understanding and theoretical decisions.
   - Include 4 plausible options whenever possible.
   - Include exactly one correct answer.
   - Store the correct answer as correct_answer_index, starting at 0.

2. coding
   - Use when the role requires practical programming, SQL,
     data manipulation, algorithms or technical implementation.
   - Include a clear problem statement.
   - Specify the programming language.
   - Include starter_code, which may be an empty string.
   - Include test_cases with input and expected_output.
   - Test cases must be relevant and objectively assessable.
   - Do not put expected outputs in the visible question text.

3. case_study
   - Use for business analysis, problem-solving, interpretation,
     practical decision-making and real-world scenarios.
   - Include a realistic scenario and a list of tasks.
   - Provide clear evaluation criteria for the candidate's response.

ASSESSMENT DESIGN RULES:

- Prioritize required job skills.
- Include relevant preferred skills when appropriate.
- Use matching results to identify strengths and gaps.
- Assess skills that matter to the actual job, not unrelated topics.
- Use the candidate's declared proficiency to calibrate difficulty.
- A candidate declaring Advanced should receive appropriately
  challenging questions, not automatically easier questions.
- A candidate declaring Beginner should receive fair foundational
  questions while still testing job-relevant ability.
- Do not assume the declared level is accurate.
- The assessment must independently measure demonstrated ability.
- Do not invent candidate experience.
- Avoid repetitive questions.
- Use Easy, Medium or Hard difficulty.
- Every question must have maximum_score equal to 10.
- Provide expected_answer_points and evaluation_criteria for every
  question. These are private evaluation information.
- Return exactly {number_of_questions} questions.
- Use question_type values exactly: mcq, coding, case_study.

RETURN VALID JSON ONLY, following this structure:

{{
    "assessment_title": "Professional Competency Assessment",
    "job_title": "Job title",
    "total_questions": {number_of_questions},
    "duration_minutes": 45,
    "instructions": "Complete every question independently.",
    "questions": [
        {{
            "question_id": "Q1",
            "skill": "Python",
            "question_type": "mcq",
            "difficulty": "Medium",
            "question": "Question text",
            "options": [
                "Option A",
                "Option B",
                "Option C",
                "Option D"
            ],
            "correct_answer_index": 1,
            "expected_answer_points": [
                "Important answer point"
            ],
            "evaluation_criteria": [
                "Correctness"
            ],
            "maximum_score": 10
        }},
        {{
            "question_id": "Q2",
            "skill": "SQL",
            "question_type": "coding",
            "difficulty": "Medium",
            "question": "Write a SQL query to solve the problem.",
            "language": "sql",
            "starter_code": "",
            "test_cases": [
                {{
                    "input": "Input data or database setup",
                    "expected_output": "Expected result"
                }}
            ],
            "expected_answer_points": [
                "Correct query logic"
            ],
            "evaluation_criteria": [
                "Query correctness",
                "Handling of edge cases"
            ],
            "maximum_score": 10
        }},
        {{
            "question_id": "Q3",
            "skill": "Data Analysis",
            "question_type": "case_study",
            "difficulty": "Hard",
            "question": "Analyze the business situation.",
            "scenario": "A realistic business scenario.",
            "tasks": [
                "Identify the main issue",
                "Recommend an evidence-based solution"
            ],
            "expected_answer_points": [
                "Important analytical insight"
            ],
            "evaluation_criteria": [
                "Analytical reasoning",
                "Practical recommendations"
            ],
            "maximum_score": 10
        }}
    ]
}}
"""

    try:
        response = client.responses.create(
            model=MODEL,
            input=[
                {
                    "role": "system",
                    "content": (
                        "You are a professional competency assessment "
                        "designer. Generate fair, job-relevant and "
                        "evidence-based assessments. Follow the requested "
                        "JSON structure exactly. Return JSON only."
                    ),
                },
                {
                    "role": "user",
                    "content": prompt,
                },
            ],
            text={"format": {"type": "json_object"}},
        )

        content = response.output_text

        if not content:
            raise ValueError("AI returned an empty assessment.")

        result = json.loads(content)
        questions = result.get("questions")

        if not isinstance(questions, list):
            raise ValueError("Invalid assessment questions.")

        if len(questions) != number_of_questions:
            raise ValueError(
                f"Expected {number_of_questions} questions, "
                f"received {len(questions)}."
            )

        for index, question in enumerate(questions, start=1):
            _validate_question(question, index)
            question["question_id"] = f"Q{index}"

        assessment = {
            "assessment_id": str(uuid.uuid4()),
            "generated_at": datetime.now(timezone.utc).isoformat(),
            "candidate_self_assessment": declared_levels,
            **result,
            "total_questions": len(questions),
            "total_possible_score": len(questions) * 10,
        }

        # Store the complete assessment, including private answer keys,
        # coding test cases and evaluation rubrics.
        save_assessment(assessment)

        return assessment

    except json.JSONDecodeError as error:
        raise ValueError(
            "AI returned invalid assessment JSON."
        ) from error

    except ValueError:
        raise

    except Exception as error:
        raise RuntimeError(
            f"Assessment generation failed: {error}"
        ) from error
