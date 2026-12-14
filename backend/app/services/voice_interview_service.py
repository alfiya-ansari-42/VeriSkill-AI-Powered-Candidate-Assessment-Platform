"""Four-round adaptive interview service for VeriSkill."""

import json
import os
import re
import uuid
from datetime import datetime, timezone

from dotenv import load_dotenv
from openai import OpenAI

from app.services.voice_interview_store import (
    get_voice_interview,
    save_voice_interview,
    update_voice_interview,
)

load_dotenv()
API_KEY = os.getenv("OPENAI_API_KEY")
MODEL = os.getenv("OPENAI_MODEL", "gpt-6-luna")
if not API_KEY:
    raise ValueError("OPENAI_API_KEY is missing from backend/.env")
client = OpenAI(api_key=API_KEY)
DEFAULT_INTERVIEW_CONFIG = {"question_count": 12, "technical_level": "Intermediate", "weights": {"technical": 30, "coding": 25, "project": 25, "case_study": 20}}
MAX_RESUME_CHARS = 14000
MAX_JOB_DESCRIPTION_CHARS = 10000
ALLOWED_MODES = {"full_interview"}

ROUNDS = [
    {"name": "Round 1 — Introduction & Experience", "focus": "professional introduction and relevant experience", "purpose": "Start with a brief professional introduction. This is a warm-up and is not included in the weighted competency score."},
    {"name": "Round 2 — Technical Knowledge", "focus": "role-required technical concepts and practical application", "purpose": "Assess the most important technical skills in the job description."},
    {"name": "Round 2 — Coding & Problem Solving", "focus": "coding, data handling and practical problem solving", "purpose": "Assess practical coding and problem-solving ability."},
    {"name": "Round 3 — Resume Project Deep Dive", "focus": "project ownership, architecture, decisions, challenges and outcomes", "purpose": "Assess a real project described in the candidate resume."},
    {"name": "Round 4 — Real-World Case Study", "focus": "structured reasoning, prioritisation, trade-offs and validation", "purpose": "Assess a realistic role-specific case study."},
]
AREA_INFO = {
    "technical": {"name": "Technical Knowledge", "round": 2, "purpose": "Assess job-relevant technical concepts, tools and applied knowledge."},
    "coding": {"name": "Coding & Problem Solving", "round": 2, "purpose": "Present a practical coding, query, debugging or problem-solving task appropriate to the role."},
    "project": {"name": "Project Explanation", "round": 3, "purpose": "Explore a real resume project, personal contribution, architecture, decisions, challenges and measurable outcomes."},
    "case_study": {"name": "Case Study", "round": 4, "purpose": "Present a realistic role-specific scenario and assess assumptions, analysis, recommendations, risks and validation."},
}


def _build_question_plan(config: dict) -> list[str]:
    total = int(config.get("question_count", 12))
    weights = config.get("weights") or DEFAULT_INTERVIEW_CONFIG["weights"]
    # Reserve one short, unscored introduction question; distribute the rest by largest remainder.
    remaining = total - 1
    exact = {key: remaining * float(weights[key]) / 100 for key in AREA_INFO}
    quotas = {key: int(value) for key, value in exact.items()}
    left = remaining - sum(quotas.values())
    for key in sorted(exact, key=lambda item: exact[item] - quotas[item], reverse=True)[:left]:
        quotas[key] += 1
    # Keep the interview in a predictable four-round sequence: technical and
    # coding in Round 2, project in Round 3, and case study in Round 4.
    plan = ["introduction"]
    for key in ("technical", "coding", "project", "case_study"):
        plan.extend([key] * quotas[key])
    return plan


def _call_json_model(system_message: str, prompt: str) -> dict:
    response = client.responses.create(
        model=MODEL,
        input=[{"role": "system", "content": system_message}, {"role": "user", "content": prompt}],
        text={"format": {"type": "json_object"}},
    )
    content = response.output_text
    if not content:
        raise ValueError("AI returned an empty interview response.")
    try:
        result = json.loads(content)
    except json.JSONDecodeError as error:
        raise ValueError("AI returned invalid interview JSON.") from error
    if not isinstance(result, dict):
        raise ValueError("AI returned an invalid interview response.")
    return result


def _round_index(question_index: int) -> int:
    return min(question_index, len(ROUNDS) - 1)


def _extract_project_evidence(resume: str) -> str:
    lines = [line.strip() for line in resume.splitlines() if line.strip()]
    selected = []
    active = False
    for line in lines:
        if re.search(r"\b(projects?|portfolio|selected work)\b", line, re.I):
            active = True
        elif active and re.search(r"\b(experience|education|certifications|skills)\b", line, re.I):
            active = False
        if active:
            selected.append(line)
        if len(selected) >= 35:
            break
    return "\n".join(selected)[:5000] or "No clearly labelled project section was found. Ask the candidate to choose a project that is explicitly described elsewhere in the supplied resume; do not assume project details."


def _make_question(session: dict, question_index: int) -> dict:
    area = session["question_plan"][question_index]
    if area == "introduction":
        round_info = ROUNDS[0]
        area_name = "Professional Introduction"
        purpose = round_info["purpose"]
        round_number = 1
    else:
        info = AREA_INFO[area]
        round_info = ROUNDS[info["round"] - 1]
        area_name = info["name"]
        purpose = info["purpose"]
        round_number = info["round"]

    previous = session["conversation"]
    turn_instruction = ""
    if area == "coding":
        turn_instruction = "This must be a concrete practical coding, SQL, data-processing, debugging or problem-solving task relevant to the job."
    elif area == "project":
        turn_instruction = "Ask about a real project actually evidenced in the resume. If unclear, ask the candidate to choose a listed project; do not invent project details."
    elif area == "case_study":
        turn_instruction = "Present a realistic role-specific case study with enough context to reason through."

    config = session.get("interview_config", DEFAULT_INTERVIEW_CONFIG)
    prompt = f"""
Generate exactly ONE next interview question for this competency area.
COMPETENCY AREA: {area_name}
OBJECTIVE: {purpose}
QUESTION POSITION: {question_index + 1} of {session['max_turns']}
TECHNICAL LEVEL: {config.get('technical_level', 'Intermediate')} (Beginner=fundamentals; Intermediate=applied practice; Advanced=design, complexity and trade-offs)
SPECIAL INSTRUCTION: {turn_instruction}
CANDIDATE: {session['candidate_name']}
TARGET ROLE: {session['job_title']}
RESUME: {session['resume_context']}
RESUME PROJECT EVIDENCE: {session['project_context']}
JOB DESCRIPTION: {session['job_context']}
EXTRACTED CANDIDATE SKILLS: {json.dumps(session['candidate_skills'], ensure_ascii=False)}
CANDIDATE SELF-RATINGS: {json.dumps(session['self_assessment'], ensure_ascii=False)}
MATCHING RESULT: {json.dumps(session.get('matching_summary', {}), ensure_ascii=False)}
CONVERSATION SO FAR: {json.dumps(previous, ensure_ascii=False)}
Rules: ask one clear question; adapt to previous answers; ground technical content in the job and resume; do not repeat; never ask personal or sensitive questions (age, marital status, religion, health, nationality, family details); assess communication only by relevance, clarity, reasoning and structure, never accent or vocal traits; do not reveal answers or scores.
Return JSON with question and focus.
"""
    result = _call_json_model("You are a fair, professional, evidence-based AI interviewer. Return valid JSON only.", prompt)
    question = result.get("question")
    if not isinstance(question, str) or not question.strip():
        raise ValueError("AI did not generate a valid interview question.")
    return {"question": question.strip(), "stage": round_info["name"], "focus": result.get("focus", purpose), "round_number": round_number, "area": area}


def start_voice_interview(mode: str, candidate_name: str, resume_text: str, job_title: str,
                          job_description: str = "", candidate_skills: list | None = None,
                          self_assessment: dict | None = None, matching_summary: dict | None = None,
                          invitation_code: str = "", interview_config: dict | None = None) -> dict:
    mode = (mode or "full_interview").strip().lower()
    if mode not in ALLOWED_MODES:
        raise ValueError("Unsupported interview mode.")
    if not resume_text or not resume_text.strip():
        raise ValueError("Candidate resume text is required.")
    if not job_title or not job_title.strip():
        raise ValueError("Target job title is required.")
    if invitation_code:
        from app.services.invitation_store import verify_invitation
        invitation = verify_invitation(invitation_code)
        if invitation is None:
            raise ValueError("The company invitation code is invalid or expired.")
        interview_config = invitation.get("interview_config") or DEFAULT_INTERVIEW_CONFIG
    interview_config = interview_config or DEFAULT_INTERVIEW_CONFIG
    if interview_config.get("question_count") not in {10, 12, 15, 20, 25, 30}:
        raise ValueError("Interview question count must be 10, 12, 15, 20, 25 or 30.")
    weights = interview_config.get("weights", DEFAULT_INTERVIEW_CONFIG["weights"])
    if set(weights) != set(AREA_INFO) or sum(weights.values()) != 100 or any(v < 0 for v in weights.values()):
        raise ValueError("Interview competency weights must total exactly 100%.")
    if interview_config.get("technical_level", "Intermediate") not in {"Beginner", "Intermediate", "Advanced"}:
        raise ValueError("Invalid technical level.")
    candidate_skills = candidate_skills or []
    self_assessment = self_assessment or {}
    if not isinstance(self_assessment, dict):
        raise ValueError("Self-assessment must be an object.")
    allowed_levels = {"Beginner", "Intermediate", "Advanced"}
    invalid = [level for level in self_assessment.values() if level not in allowed_levels]
    if invalid:
        raise ValueError("Skill levels must be Beginner, Intermediate or Advanced.")

    now = datetime.now(timezone.utc).isoformat()
    session = {
        "session_id": str(uuid.uuid4()), "mode": mode,
        "candidate_name": candidate_name or "Candidate", "job_title": job_title.strip(),
        "resume_context": resume_text[:MAX_RESUME_CHARS],
        "project_context": _extract_project_evidence(resume_text),
        "job_context": (job_description or "")[:MAX_JOB_DESCRIPTION_CHARS],
        "candidate_skills": candidate_skills, "self_assessment": self_assessment,
        "matching_summary": matching_summary or {}, "invitation_code": (invitation_code or "").strip().upper(), "conversation": [],
        "interview_config": interview_config, "question_plan": _build_question_plan(interview_config),
        "turn_count": 0, "max_turns": interview_config["question_count"],
        "status": "in_progress", "created_at": now, "updated_at": now, "evaluation": None,
    }
    opening = _make_question(session, 0)
    session["conversation"].append({"role": "interviewer", "content": opening["question"], "turn": 1, "stage": opening["stage"], "round_number": opening["round_number"], "area": opening["area"]})
    session["current_stage"] = opening["stage"]
    save_voice_interview(session)
    return {
        "session_id": session["session_id"], "mode": mode, "job_title": session["job_title"],
        "first_question": opening["question"], "interview_focus": [item["focus"] for item in ROUNDS],
        "rounds": ROUNDS, "selected_project": "", "stage": opening["stage"],
        "round_number": opening["round_number"], "turn_number": 1, "maximum_turns": session["max_turns"], "interview_config": interview_config,
    }


def _evaluate_interview(session: dict) -> dict:
    prompt = f"""
Evaluate this completed four-round interview using only the supplied candidate profile and transcript.
TARGET ROLE: {session['job_title']}
RESUME: {session['resume_context']}
JOB DESCRIPTION: {session['job_context']}
SKILLS: {json.dumps(session['candidate_skills'], ensure_ascii=False)}
SELF-RATINGS: {json.dumps(session['self_assessment'], ensure_ascii=False)}
TRANSCRIPT: {json.dumps(session['conversation'], ensure_ascii=False)}

Return summary, strengths, development_areas, dimension_scores, skill_observations, round_feedback and transcription_caveat.
Company-selected competency weights: {json.dumps(session.get("interview_config", {}).get("weights", DEFAULT_INTERVIEW_CONFIG["weights"]))}. Return one dimension_scores item for each of these four dimensions: Technical Knowledge, Coding & Problem Solving, Project Explanation, Case Study. For each dimension, score from 0 to 100 and set maximum_score to 100; the application will apply the company weight percentages deterministically. The introductory question is unscored. Communication is a cross-cutting observation and must not receive a separate personal-trait score. Clearly identify competencies with insufficient evidence in the evidence field; do not imply that missing evidence proves lack of ability.
For each round_feedback item include round, evidence and observations. Compare declared skill level with demonstrated evidence, without treating self-ratings as proof.
Fairness: evaluate communication by clarity, relevance, logic and ability to explain. Never score accent, pronunciation, pitch, vocal tone, perceived confidence, native-speaker fluency or personality. Speech-to-text may contain errors; state uncertainty. Do not make a hiring recommendation or infer facts absent from the transcript. Distinguish resume claims from interview evidence. If evidence is insufficient, say so and avoid false precision.
Return JSON with: overall_score, maximum_score, summary, strengths, development_areas, dimension_scores [dimension,score,maximum_score,evidence], skill_observations [skill,declared_level,observed_evidence,evidence_strength], round_feedback [round,evidence,observations], transcription_caveat.
"""
    result = _call_json_model("You are an evidence-based, fair interview evaluator. Never make hiring decisions. Return valid JSON only.", prompt)
    weights = session.get("interview_config", {}).get("weights", DEFAULT_INTERVIEW_CONFIG["weights"])
    aliases = {
        "technical": ("technical",),
        "coding": ("coding", "problem solving", "problem-solving"),
        "project": ("project", "ownership"),
        "case_study": ("case", "scenario"),
    }
    supplied = result.get("dimension_scores") or []
    normalized = {}
    for item in supplied:
        if not isinstance(item, dict):
            continue
        label = str(item.get("dimension", "")).lower()
        for key, terms in aliases.items():
            if key not in normalized and any(term in label for term in terms):
                raw_score = item.get("score", 0)
                raw_max = item.get("maximum_score", 100)
                if isinstance(raw_score, (int, float)) and not isinstance(raw_score, bool) and isinstance(raw_max, (int, float)) and raw_max > 0:
                    normalized[key] = {"percentage": max(0.0, min(100.0, float(raw_score) / float(raw_max) * 100)), "evidence": str(item.get("evidence", "Insufficient evidence available."))}
                break
    labels = {"technical": "Technical Knowledge", "coding": "Coding & Problem Solving", "project": "Project Explanation", "case_study": "Case Study"}
    weighted_dimensions = []
    total = 0.0
    for key, label in labels.items():
        evidence_item = normalized.get(key, {"percentage": 0.0, "evidence": "Insufficient evidence was returned for this competency."})
        maximum = float(weights.get(key, 0))
        earned = evidence_item["percentage"] * maximum / 100.0
        total += earned
        weighted_dimensions.append({"dimension": label, "score": round(earned, 2), "maximum_score": round(maximum, 2), "evidence": evidence_item["evidence"], "raw_percentage": round(evidence_item["percentage"], 2), "weight_percentage": round(maximum, 2)})
    result["dimension_scores"] = weighted_dimensions
    result["overall_score"] = round(total, 2)
    result["maximum_score"] = 100
    result["mode"] = session["mode"]
    result["transcript"] = session["conversation"]
    return result


def submit_voice_answer(session_id: str, answer_text: str) -> dict:
    session = get_voice_interview(session_id)
    if session is None:
        raise ValueError("Voice interview session was not found or has expired.")
    if session["status"] != "in_progress":
        raise ValueError("This voice interview has already been completed.")
    answer_text = (answer_text or "").strip()
    if not answer_text:
        raise ValueError("Please provide an answer before continuing.")
    if len(answer_text) > 12000:
        raise ValueError("Your answer is too long.")
    answer_count = session["turn_count"] + 1
    conversation = list(session["conversation"])
    current_area = session["question_plan"][answer_count - 1]
    current_round = 1 if current_area == "introduction" else AREA_INFO[current_area]["round"]
    conversation.append({"role": "candidate", "content": answer_text, "turn": answer_count, "round_number": current_round, "assessment_area": current_area})
    update_voice_interview(session_id, {"conversation": conversation, "turn_count": answer_count})
    if answer_count >= session["max_turns"]:
        return finish_voice_interview(session_id)
    current = get_voice_interview(session_id)
    next_item = _make_question(current, answer_count)
    conversation = list(current["conversation"])
    conversation.append({"role": "interviewer", "content": next_item["question"], "turn": answer_count + 1, "stage": next_item["stage"], "round_number": next_item["round_number"], "area": next_item["area"]})
    update_voice_interview(session_id, {"conversation": conversation, "current_stage": next_item["stage"]})
    return {
        "session_id": session_id, "status": "in_progress", "next_question": next_item["question"],
        "focus": next_item["focus"], "stage": next_item["stage"], "round_number": next_item["round_number"],
        "turn_number": answer_count + 1, "maximum_turns": session["max_turns"], "answers_submitted": answer_count,
    }


def finish_voice_interview(session_id: str) -> dict:
    session = get_voice_interview(session_id)
    if session is None:
        raise ValueError("Voice interview session was not found or has expired.")
    if session["status"] == "completed":
        # Evaluation remains server-side for the company dashboard/report only.
        return {"session_id": session_id, "status": "completed", "message": "Thank you for completing your interview."}
    if not any(item["role"] == "candidate" for item in session["conversation"]):
        raise ValueError("The interview has no candidate responses to evaluate.")
    evaluation = _evaluate_interview(session)
    completed_at = datetime.now(timezone.utc).isoformat()
    update_voice_interview(session_id, {"status": "completed", "evaluation": evaluation, "completed_at": completed_at})
    completed_session = get_voice_interview(session_id)
    from app.services.company_dashboard_store import save_completed_candidate
    save_completed_candidate(completed_session)
    # Do not expose scores, feedback, or the transcript to the candidate client.
    return {"session_id": session_id, "status": "completed", "message": "Thank you for completing your interview."}
