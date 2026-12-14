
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


def _evaluate_mcq(question: dict, answer: str) -> dict:
    """Evaluate an MCQ deterministically using its private answer key."""

    correct_index = question.get("correct_answer_index")
    options = question.get("options", [])

    try:
        selected_index = int(answer)
    except (ValueError, TypeError):
        selected_index = None

    is_correct = (
        isinstance(selected_index, int)
        and 0 <= selected_index < len(options)
        and selected_index == correct_index
    )

    score = 10 if is_correct else 0

    if selected_index is None or not 0 <= selected_index < len(options):
        feedback = "No valid option was selected."
    elif is_correct:
        feedback = "Correct answer. You demonstrated understanding of this concept."
    else:
        feedback = (
            "Incorrect answer. Review the underlying concept "
            "and the reasoning behind the correct choice."
        )

    correct_option = (
        options[correct_index]
        if isinstance(correct_index, int)
        and 0 <= correct_index < len(options)
        else None
    )

    return {
        "question_id": question["question_id"],
        "skill": question["skill"],
        "question_type": "mcq",
        "score": score,
        "maximum_score": question["maximum_score"],
        "feedback": feedback,
        "strengths": (
            ["Selected the correct answer."]
            if is_correct else []
        ),
        "improvements": (
            []
            if is_correct
            else ["Review the relevant concept and its practical application."]
        ),
        "skill_assessment": (
            "Correct conceptual response."
            if is_correct
            else "The correct concept was not demonstrated in this question."
        ),
        "evaluation_method": "automatic",
        "correct_answer": correct_option,
    }


def _evaluate_open_questions(
    assessment: dict,
    questions: list,
    answer_map: dict,
) -> dict:
    """Use AI to evaluate coding and case-study responses."""

    evaluation_input = []

    for question in questions:
        question_type = question["question_type"]

        item = {
            "question_id": question["question_id"],
            "skill": question["skill"],
            "question_type": question_type,
            "difficulty": question["difficulty"],
            "question": question["question"],
            "candidate_answer": answer_map[question["question_id"]],
            "expected_answer_points": question["expected_answer_points"],
            "evaluation_criteria": question["evaluation_criteria"],
            "maximum_score": question["maximum_score"],
        }

        if question_type == "coding":
            item["language"] = question.get("language")
            item["starter_code"] = question.get("starter_code", "")

            # These are private assessment details. They are never
            # returned to the candidate through the public API.
            item["private_test_cases"] = question.get("test_cases", [])

        elif question_type == "case_study":
            item["scenario"] = question.get("scenario", "")
            item["tasks"] = question.get("tasks", [])

        evaluation_input.append(item)

    prompt = f"""
You are an objective professional competency evaluator.

Evaluate the candidate's coding and case-study responses.

ASSESSMENT RESPONSES:
{json.dumps(evaluation_input, ensure_ascii=False)}

RULES:

GENERAL:
1. Evaluate every supplied response.
2. Award partial credit where appropriate.
3. Do not award points for unsupported claims.
4. Accept valid alternative approaches.
5. Do not invent candidate experience.
6. Evaluate correctness, reasoning and practical understanding.
7. Blank answers receive zero.
8. Scores must be between 0 and 10.
9. Provide specific feedback, strengths and improvements.
10. Do not penalize grammar unless communication is assessed.

CODING:
1. Review the submitted code against the problem and rubric.
2. Assess code correctness, logic, readability and edge cases.
3. Consider the supplied private test cases as reference material.
4. Do NOT claim that code was executed.
5. Do NOT claim that any test case passed or failed.
6. Do NOT fabricate runtime results.
7. Evaluate only what can reasonably be assessed through code review.
8. The result is a preliminary AI code review, not verified execution.

CASE STUDIES:
1. Evaluate analytical reasoning and understanding of the scenario.
2. Assess whether the candidate addresses the requested tasks.
3. Consider practical feasibility and evidence-based recommendations.
4. Award partial credit for reasonable approaches.

Return valid JSON only:

{{
    "evaluations": [
        {{
            "question_id": "Q2",
            "score": 8,
            "feedback": "Specific evaluation feedback.",
            "strengths": [
                "Demonstrates sound reasoning."
            ],
            "improvements": [
                "Explain how edge cases are handled."
            ],
            "skill_assessment": "Good practical understanding."
        }}
    ],
    "overall_feedback": "General assessment feedback."
}}

Return exactly one evaluation for every supplied question.
Do not calculate the final total score.
"""

    try:
        response = client.responses.create(
            model=MODEL,
            input=[
                {
                    "role": "system",
                    "content": (
                        "You are a fair and consistent professional "
                        "competency evaluator. Return valid JSON only. "
                        "Never claim code execution when no execution "
                        "environment has been provided."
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
            raise ValueError("AI returned an empty evaluation.")

        result = json.loads(content)
        evaluations = result.get("evaluations")

        if not isinstance(evaluations, list):
            raise ValueError("Invalid evaluation response.")

        if len(evaluations) != len(questions):
            raise ValueError(
                "AI did not evaluate every open-ended question."
            )

        question_map = {
            question["question_id"]: question
            for question in questions
        }

        validated = {}

        for item in evaluations:
            question_id = item.get("question_id")

            if question_id not in question_map:
                raise ValueError(
                    f"Unexpected evaluation: {question_id}"
                )

            if question_id in validated:
                raise ValueError(
                    f"Duplicate evaluation: {question_id}"
                )

            score = item.get("score")

            if (
                isinstance(score, bool)
                or not isinstance(score, (int, float))
                or not 0 <= score <= 10
            ):
                raise ValueError(
                    f"Invalid score for {question_id}."
                )

            for field in ["strengths", "improvements"]:
                if not isinstance(item.get(field), list):
                    raise ValueError(
                        f"Invalid {field} for {question_id}."
                    )

            question = question_map[question_id]
            question_type = question["question_type"]

            validated[question_id] = {
                "question_id": question_id,
                "skill": question["skill"],
                "question_type": question_type,
                "score": round(float(score), 2),
                "maximum_score": question["maximum_score"],
                "feedback": str(item.get("feedback", "")),
                "strengths": item["strengths"],
                "improvements": item["improvements"],
                "skill_assessment": str(
                    item.get("skill_assessment", "")
                ),
                "evaluation_method": (
                    "ai_code_review_not_executed"
                    if question_type == "coding"
                    else "ai_rubric_evaluation"
                ),
                "coding_execution_status": (
                    "not_executed"
                    if question_type == "coding"
                    else None
                ),
            }

        if set(validated) != set(question_map):
            raise ValueError(
                "One or more questions were not evaluated."
            )

        return {
            "evaluations": validated,
            "overall_feedback": result.get("overall_feedback", ""),
        }

    except json.JSONDecodeError as error:
        raise ValueError(
            "AI returned invalid evaluation JSON."
        ) from error

    except ValueError:
        raise

    except Exception as error:
        raise RuntimeError(
            f"AI evaluation failed: {error}"
        ) from error


def _build_skill_report(
    questions: list,
    evaluations: list,
) -> list:
    """Calculate performance separately for each assessed skill."""

    skill_scores = {}

    for question, evaluation in zip(questions, evaluations):
        skill = question["skill"]

        if skill not in skill_scores:
            skill_scores[skill] = {
                "skill": skill,
                "total_score": 0,
                "maximum_score": 0,
                "questions": 0,
                "question_types": [],
            }

        data = skill_scores[skill]

        data["total_score"] += evaluation["score"]
        data["maximum_score"] += question["maximum_score"]
        data["questions"] += 1

        if question["question_type"] not in data["question_types"]:
            data["question_types"].append(question["question_type"])

    report = []

    for data in skill_scores.values():
        data["total_score"] = round(data["total_score"], 2)

        data["percentage"] = round(
            (data["total_score"] / data["maximum_score"]) * 100,
            2,
        )

        report.append(data)

    return report


def _build_self_assessment_comparison(
    declared_levels: dict,
    skill_report: list,
) -> list:
    """
    Compare declared proficiency with observed assessment evidence.

    These signals are not definitive proficiency classifications.
    They describe performance in this particular assessment only.
    """

    comparisons = []

    for skill_data in skill_report:
        skill = skill_data["skill"]

        declared_level = declared_levels.get(skill)

        if declared_level is None:
            continue

        percentage = skill_data["percentage"]

        if percentage < 50:
            evidence_signal = "limited_evidence"
            explanation = (
                "The candidate demonstrated limited evidence "
                "of this skill in the current assessment."
            )

        elif percentage < 80:
            evidence_signal = "developing_evidence"
            explanation = (
                "The candidate demonstrated partial to good "
                "evidence of this skill in the current assessment."
            )

        else:
            evidence_signal = "strong_evidence"
            explanation = (
                "The candidate demonstrated strong evidence "
                "of this skill in the current assessment."
            )

        comparisons.append({
            "skill": skill,
            "declared_level": declared_level,
            "demonstrated_percentage": percentage,
            "evidence_signal": evidence_signal,
            "explanation": explanation,
            "note": (
                "This is assessment-specific evidence, not a "
                "definitive proficiency classification."
            ),
        })

    return comparisons


def evaluate_answers(
    assessment: dict,
    candidate_answers: list,
) -> dict:
    """
    Evaluate MCQs automatically and use AI for coding reviews
    and case studies.

    Coding execution is not performed here. A secure sandbox
    integration is required before test results can be verified.
    """

    questions = assessment.get("questions", [])

    if not questions:
        raise ValueError("Assessment has no questions.")

    question_map = {
        question["question_id"]: question
        for question in questions
    }

    answer_map = {}

    for answer in candidate_answers:
        question_id = answer["question_id"]

        if question_id not in question_map:
            raise ValueError(
                f"Unknown question ID: {question_id}"
            )

        if question_id in answer_map:
            raise ValueError(
                f"Duplicate answer for {question_id}."
            )

        answer_map[question_id] = str(
            answer.get("answer", "")
        ).strip()

    if set(answer_map) != set(question_map):
        raise ValueError(
            "Submit exactly one answer for every assessment question."
        )

    evaluations_by_id = {}

    # 1. Automatically grade MCQs.
    for question in questions:
        if question["question_type"] == "mcq":
            evaluation = _evaluate_mcq(
                question,
                answer_map[question["question_id"]],
            )

            evaluations_by_id[question["question_id"]] = evaluation

    # 2. Send coding and case-study responses to AI.
    open_questions = [
        question
        for question in questions
        if question["question_type"] in {"coding", "case_study"}
    ]

    overall_feedback = ""

    if open_questions:
        ai_result = _evaluate_open_questions(
            assessment=assessment,
            questions=open_questions,
            answer_map=answer_map,
        )

        evaluations_by_id.update(
            ai_result["evaluations"]
        )

        overall_feedback = ai_result["overall_feedback"]

    # 3. Restore the original assessment order.
    ordered_evaluations = [
        evaluations_by_id[question["question_id"]]
        for question in questions
    ]

    # 4. Calculate final score on the backend.
    total_score = round(
        sum(item["score"] for item in ordered_evaluations),
        2,
    )

    total_possible = sum(
        question["maximum_score"]
        for question in questions
    )

    percentage = round(
        (total_score / total_possible) * 100,
        2,
    )

    # 5. Generate skill-wise performance.
    skill_report = _build_skill_report(
        questions,
        ordered_evaluations,
    )

    # 6. Compare self-declared and demonstrated performance.
    declared_levels = assessment.get(
        "candidate_self_assessment", {}
    )

    self_assessment_comparison = _build_self_assessment_comparison(
        declared_levels,
        skill_report,
    )

    coding_questions = [
        question
        for question in questions
        if question["question_type"] == "coding"
    ]

    return {
        "total_score": total_score,
        "maximum_score": total_possible,
        "overall_percentage": percentage,
        "evaluations": ordered_evaluations,
        "skill_wise_performance": skill_report,
        "candidate_self_assessment": declared_levels,
        "self_assessment_comparison": self_assessment_comparison,
        "coding_execution": {
            "status": (
                "not_available"
                if coding_questions
                else "not_applicable"
            ),
            "message": (
                "Coding responses received AI-based code review only. "
                "No code was executed. Automated test validation "
                "requires a secure execution sandbox."
                if coding_questions
                else "This assessment contains no coding questions."
            ),
        },
        "overall_feedback": overall_feedback,
    }
