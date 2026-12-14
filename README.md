<div align="center">

# VeriSkill – AI-Powered Candidate Assessment Platform

**Verify skills. Discover potential.**

*Job-description analysis, resume-to-role skill matching, a structured four-round AI voice interview, and evidence-based candidate reports, all in one workflow.*

![Python](https://img.shields.io/badge/Python-FastAPI-009688?logo=fastapi&logoColor=white)
![OpenAI](https://img.shields.io/badge/LLM-OpenAI-412991?logo=openai&logoColor=white)
![Speech to text](https://img.shields.io/badge/Voice-Speech--to--Text-FF6F00)
![React](https://img.shields.io/badge/Frontend-React%20%2B%20TypeScript-61DAFB?logo=react&logoColor=black)
![Tailwind](https://img.shields.io/badge/UI-Tailwind%20CSS-06B6D4?logo=tailwindcss&logoColor=white)
![ReportLab](https://img.shields.io/badge/Reports-PDF%20(ReportLab)-B22222)

</div>

---

## The problem

Early-stage hiring is slow, inconsistent and hard to trust.

- **Resumes are claims, not evidence.** Anyone can write "Advanced Python" or "experience with RAG". Recruiters have no quick way to check whether the skills are real.
- **Screening interviews vary.** Different interviewers ask different questions, at different levels, and remember answers differently. Two candidates for the same role rarely get a comparable assessment.
- **Feedback is thin.** A screening decision often ends with "good fit" or "not a fit", with no record of *why*.

**VeriSkill structures and documents this first assessment step.** A company uploads a job description and receives an invitation code. Candidates use the code to upload their resume, see how it matches the role, rate their own skills, and complete a **four-round AI interview** by voice or text. The company then gets a **ranked leaderboard** and a **detailed PDF report** for each candidate. Every score in it is tied to evidence from the interview transcript.

The guiding principle: **the AI gathers and organises evidence, and people make the decisions.**

In this README I'll walk through VeriSkill from both sides, company and candidate, screen by screen, and explain what the code does at each step. The walkthrough uses three sample files included in this repository:

- [`Sample_Job_Description_AI_Data_Scientist.pdf`](docs/samples/Sample_Job_Description_AI_Data_Scientist.pdf): a realistic job description for an AI / Data Scientist at a fictional company, *Northstar Digital GmbH*
- [`Sample_Resume_AI_Data_Scientist.pdf`](docs/samples/Sample_Resume_AI_Data_Scientist.pdf): a fictional resume for *Jordan Miller*
- [`Sample_Candidate_Assessment_Report.pdf`](docs/samples/Sample_Candidate_Assessment_Report.pdf): the 10-page report VeriSkill generated at the end

### Contents

- [The big picture](#the-big-picture)
- [Part 1: The company side](#part-1-the-company-side)
- [Part 2: The candidate side](#part-2-the-candidate-side)
- [Part 3: Results and the assessment report](#part-3-results-and-the-assessment-report)
- [Design decisions: fairness, privacy and honesty](#design-decisions-fairness-privacy-and-honesty)
- [Tech stack](#tech-stack)
- [Project structure](#project-structure)
- [API reference](#api-reference)
- [Running it locally](#running-it-locally)
- [Limitations and future work](#limitations-and-future-work)

---

## The big picture

VeriSkill has two user groups that never see each other's screens. They are connected only by an **invitation code**:

```mermaid
flowchart LR
    subgraph Company["🏢 Company"]
        C1[Verify company access] --> C2[Upload job description<br/>+ configure interview]
        C2 --> C3[AI analyses the role]
        C3 --> C4[Invitation code<br/>e.g. VS-51F85B]
        C9[Leaderboard] --> C10[Download PDF report]
    end

    subgraph Candidate["👤 Candidate"]
        D1[Enter invitation code] --> D2[Upload resume]
        D2 --> D3[AI skill matching<br/>resume vs. role]
        D3 --> D4[Self-rate each skill]
        D4 --> D5[Consent]
        D5 --> D6[Four-round AI interview<br/>voice or text]
        D6 --> D7[Thank-you screen<br/><i>no score shown</i>]
    end

    C4 -. shared with candidate .-> D1
    D7 -. evaluation stays server-side .-> C9
```

Behind the scenes, a **FastAPI** backend handles document parsing, AI analysis, the interview session and the evaluation. A **React + TypeScript** frontend provides both workspaces. All language-model work (job analysis, skill extraction, matching, interview questions, evaluation) goes through the OpenAI API, and spoken answers are converted to text by a dedicated speech-to-text model.

---

## Part 1: The company side

### 1. Choosing a role

Everyone starts on the same welcome screen. The AI assistant asks one question: *are you here on behalf of a company, or are you a candidate?* Below it, a short overview explains the four stages: job analysis, resume matching, four-round AI interview, and evaluation and reporting. A privacy notice makes clear from the start that **scores and reports go to the company, not to the candidate's screen**.

![Welcome screen](docs/screenshots/01-welcome.png)

### 2. Company access

Companies verify access with a **company identifier** before they reach the recruitment workspace.

![Company access](docs/screenshots/02-company-access.png)

![Company identifier entered](docs/screenshots/03-company-identifier.png)

**Behind the scenes:** `POST /api/company/verify` checks the identifier. Every company-only endpoint (creating invitations, listing candidates, downloading reports) checks it again through an `X-Company-Identifier` header, so the candidate side cannot reach company data. In this demo version the identifier is a fixed value (`4242`). See [Limitations](#limitations-and-future-work) for what production use would need.

### 3. The recruitment dashboard

After verification, the company lands on the **Recruitment dashboard**. The top row shows completed interviews, average score, highest score and available reports. On the left, the company creates a new interview opportunity. On the right, the **candidate leaderboard** fills up as candidates finish, refreshing automatically every 10 seconds.

![Recruitment dashboard](docs/screenshots/04-recruitment-dashboard.png)

### 4. Configuring the interview

This is where the company decides what "a good candidate" means for this role. After uploading the job description (PDF or DOCX), the company sets:

- **Number of questions:** 10, 12, 15, 20, 25 or 30
- **Technical difficulty:** Beginner, Intermediate or Advanced
- **Assessment weightage:** how much each competency counts, which must total exactly 100%

![Interview configuration](docs/screenshots/05-interview-configuration.png)

In this example, the company uploaded the AI / Data Scientist job description and chose **10 questions**, **Intermediate** difficulty, and these weights:

| Competency | Weight |
|---|---|
| Technical questions | 30% |
| Coding & problem solving | 25% |
| Project explanation | 25% |
| Case study | 20% |

**Behind the scenes:** these weights decide the **interview plan**. In `voice_interview_service.py`, `_build_question_plan()` keeps one question as an **unscored warm-up introduction** and splits the rest across the four competencies in proportion to the weights, using the *largest remainder* method so the numbers always add up:

```python
remaining = total - 1                       # one unscored introduction
exact  = {key: remaining * weights[key] / 100 for key in AREA_INFO}
quotas = {key: int(value) for key, value in exact.items()}
# hand out leftover questions to the largest fractional remainders
```

For 10 questions with these weights, the 9 scored questions become **3 technical, 2 coding, 2 project and 2 case study**, which is exactly what the interview later in this walkthrough asks. The configuration is stored with the invitation, so **every candidate using the same code gets the same interview plan**, and candidates cannot change it.

### 5. The invitation code

Clicking **Analyze and create invitation** does two things. The AI analyses the job description (`job_description_analyzer.py`) and extracts the job title, seniority, and required and preferred skills. Then VeriSkill creates a unique **invitation code**:

![Invitation created](docs/screenshots/06-invitation-created.png)

**Behind the scenes:** `invitation_store.py` generates the code with Python's cryptographic `secrets` module (`VS-` followed by 6 random hex characters) and stores the job analysis and interview configuration with it. Codes **expire after 30 days**.

The company now shares `VS-51F85B` with candidates.

---

## Part 2: The candidate side

### 6. Entering the invitation code

On the candidate side, the first step is the code from the company. The page also tells candidates what to expect (four steps) and how their data is used.

![Candidate invitation page](docs/screenshots/07-candidate-invitation.png)

![Invitation code entered](docs/screenshots/08-invitation-code-entered.png)

**Behind the scenes:** `POST /api/invitations/verify` normalises the code (trimmed and upper-cased), checks it exists and hasn't expired, and returns the role and its interview configuration. The candidate never sees the full job analysis or the company's weights.

### 7. The candidate profile

With the code verified, the role appears as **Verified opportunity: AI / Data Scientist**. The candidate enters their name and uploads a resume (PDF or DOCX).

![Candidate profile](docs/screenshots/09-candidate-profile.png)

![Analyzing the candidate profile](docs/screenshots/10-analyzing-profile.png)

**Behind the scenes:** `resume_parser.py` extracts the text with **pdfplumber** (PDF) or **python-docx** (DOCX). `skill_extractor.py` then asks the language model to extract the candidate's skills, each with a category such as *Programming Language*, *Technical Tool* or *Professional Methodology*.

### 8. AI skill matching: resume vs. role

This is VeriSkill's first piece of real evidence: a skill-by-skill comparison between the resume and the job requirements.

![AI skill matching](docs/screenshots/13-ai-skill-matching.png)

For the sample resume, VeriSkill reports a **96% overall match**: 11 required skills matched, 1 partially matched, 0 missing. The table shows *why* for every skill. Each row lists the match status, the **exact evidence from the resume** (quoted) and a short assessment. For example, *Model validation* is matched because the resume lists cross-validation and describes time-based validation.

The analysis is also honest about weaker evidence. *Model evaluation metrics* is only **partially matched**, because the skills section claims "model evaluation" without naming specific metrics such as precision, recall or ROC-AUC.

Preferred skills are assessed the same way, but kept separate:

![Preferred skills](docs/screenshots/14-skill-matching-preferred.png)

![Missing preferred skills and additional candidate skills](docs/screenshots/15-skill-matching-missing.png)

Several preferred skills (PyTorch, TensorFlow, Airflow, cloud ML, data privacy, responsible AI...) are marked **missing**, always with the neutral wording *"No direct evidence identified in the resume."* Skills the candidate has beyond the job description (XGBoost, Power BI, PostgreSQL...) are listed as **additional candidate skills**.

**Behind the scenes:** `matching_service.py` uses the language model only for the *judgement*, i.e. deciding for each skill whether it is matched, partial or missing, and quoting the evidence. The prompt explicitly forbids the model from calculating the percentage. **The score is computed in Python**, from required skills only:

```python
score = (matched_count + partial_count * 0.5) / total_required * 100
```

For the sample: (11 + 1 × 0.5) / 12 × 100 = **95.8%, shown as 96%**. Preferred skills are reported but deliberately don't lower the core match score.

### 9. Self-assessed proficiency

Before the interview, the candidate rates **every extracted skill** as Beginner, Intermediate or Advanced. All ratings are required.

![Skill ratings](docs/screenshots/11-skill-ratings.png)

![Self-assessed proficiency](docs/screenshots/12-self-assessed-proficiency.png)

As the page says, these ratings **guide question difficulty, but interview answers are evaluated independently**. A self-rating is never treated as proof. Later, the report compares each *declared* level with the *observed* evidence from the interview.

### 10. Consent before the interview

Before the interview starts, the candidate sees the structure (four rounds, with the AI adapting follow-ups to their answers and declared levels) and must give **explicit consent** to microphone use, speech-to-text transcription and AI evaluation.

![Interview structure and consent](docs/screenshots/16-interview-consent.png)

**Behind the scenes:** recorded audio is sent to `POST /api/voice-interview/transcribe`, written to a temporary file, transcribed by the configured `TRANSCRIPTION_MODEL`, and then **deleted in a `finally` block**, so it is removed even if transcription fails. Only the text transcript is kept for the session.

### 11. The four-round AI interview

The interview is a conversation with the **VeriSkill AI Interviewer**. The candidate can answer by voice (recorded and transcribed) or by typing, and can review and edit the transcript before submitting. Each question can also be **read aloud**.

![AI interview](docs/screenshots/17-ai-interview.png)

The four rounds are:

| Round | Focus | Scored? |
|---|---|---|
| **1. Introduction & Experience** | A brief professional introduction | No (warm-up) |
| **2. Technical Knowledge + Coding & Problem Solving** | Role-specific concepts, then a practical coding, SQL or data task | Yes |
| **3. Resume Project Deep Dive** | A real project from the resume: contribution, decisions, challenges, outcomes | Yes |
| **4. Real-World Case Study** | A realistic business scenario: assumptions, risks, trade-offs, validation | Yes |

**Behind the scenes:** questions are **not taken from a fixed bank**. For every turn, `_make_question()` builds a prompt from the job description, the resume, the skill-match results, the self-ratings, the conversation so far and the current round's purpose. The model then writes **one** new question. The prompt also includes strict rules:

```text
Ask one clear question; adapt to previous answers; ground technical content in the
job and resume; do not repeat; never ask personal or sensitive questions (age, marital
status, religion, health, nationality, family details); assess communication only by
relevance, clarity, reasoning and structure, never accent or vocal traits; do not
reveal answers or scores.
```

The questions in the sample interview show how specific this gets. After the introduction, the AI asked about the **regional demand-forecasting project** from the resume: how to set up a time-based validation split and avoid data leakage. Later questions asked for a **PostgreSQL query** computing precision, recall and F1 per category, a **pandas transformation** for deduplicating corrected parcel records, a deep dive into the **support-ticket classifier**, and two case studies built around the fictional company in the job description.

### 12. Finishing the interview

When every planned question has been answered, the candidate reviews their responses and clicks **Finish Interview**.

![Interview complete](docs/screenshots/18-interview-complete.png)

The candidate then sees a **thank-you confirmation, and nothing else**. No score, no feedback, no transcript.

![Thank you screen](docs/screenshots/19-thank-you.png)

**Behind the scenes:** this is enforced on the server, not just hidden in the interface. `finish_voice_interview()` runs the evaluation and saves the result to the company dashboard store, but returns only:

```python
return {"session_id": session_id, "status": "completed",
        "message": "Thank you for completing your interview."}
```

The evaluation never travels to the candidate's browser.

---

## Part 3: Results and the assessment report

### 13. The leaderboard

Back on the company side, the completed interview appears on the dashboard within seconds: **Alfiya Ansari**, AI / Data Scientist, **70.3 / 100**, with a **Download** button for the full report. The summary cards update too.

![Dashboard with results](docs/screenshots/20-dashboard-results.png)

With more candidates, the leaderboard ranks them by score and can be searched and filtered by score range.

### 14. How the score is calculated

The evaluation (`_evaluate_interview()`) runs in two stages, keeping AI judgement and arithmetic separate.

**Stage 1: the AI judges the evidence.** The language model receives the role, resume, job description, skills, self-ratings and the **full transcript**. It scores each of the four competencies from 0–100, writes the evidence behind each score, compares declared and observed skill levels, and gives feedback per round.

**Stage 2: Python applies the company's weights.** The model is told explicitly *not* to weight the scores. The application applies the company's percentages deterministically:

```python
earned = evidence_item["percentage"] * weight / 100.0
total += earned
```

For the sample interview:

| Competency | Weight | Weighted score |
|---|---:|---:|
| Technical Knowledge | 30 | 22.8 |
| Coding & Problem Solving | 25 | 21.5 |
| Project Explanation | 25 | 15.0 |
| Case Study | 20 | 11.0 |
| **Total** | **100** | **70.3** |

Because the weights come from the invitation, every candidate for this role is scored on exactly the same scale.

### 15. The PDF assessment report

The company downloads a **10-page PDF report** for each candidate, generated with **ReportLab**. You can read the real report from this walkthrough here: **[Sample_Candidate_Assessment_Report.pdf](docs/samples/Sample_Candidate_Assessment_Report.pdf)**.

It contains:

1. **Candidate overview:** name, role, completion time, invitation code and the overall score with a short evaluation summary.
2. **Key observations:** specific strengths and areas for development.
3. **Round-by-round assessment:** what each round showed.
4. **Evaluation dimensions:** each competency's score with its evidence.
5. **Declared vs. observed skills:** each self-rating next to what the interview actually showed, with an *evidence strength* (None, Limited, Moderate...).
6. **Transcription and evidence note:** caveats about speech-to-text and incomplete answers.
7. **Complete interview transcript**, for review and traceability.

### What the sample report shows about the evaluation

The sample run included some imperfect answers. The way the report handles them shows how the evaluation is designed:

- **It noticed a mismatch, but didn't judge it.** The candidate introduced herself as *Alfiya Ansari* with her own projects, while the uploaded resume belonged to the fictional *Jordan Miller*. The report flags this as a *material difference* and says plainly that the transcript alone cannot establish which details are accurate. It draws no conclusion about the cause.
- **Self-ratings were tested, not trusted.** The candidate rated SQL as *Beginner*, but wrote a strong PostgreSQL query with safe zero-division handling. The report notes that the exercise is *stronger evidence than the self-rating alone*. In the other direction, PyTorch was rated *Advanced*, but never came up in the interview, so the report records *no evidence*, adding that absence of evidence does not establish lack of ability.
- **Missing answers count as missing evidence, not failure.** Two questions were answered only with "Next question", and the last answer was cut off. The report treats these as *missing or incomplete evidence*, which explains the lower Project and Case Study scores, and doesn't treat them as proof that the candidate lacks those skills.
- **No hiring decision.** Every page states that the report supports, and doesn't replace, human review.

---

## Design decisions: fairness, privacy and honesty

- **AI judges evidence, Python does the maths.** The skill-match percentage and the weighted interview score are both computed in code from the model's structured judgements. The model is explicitly told not to calculate them, which keeps scores consistent and checkable.
- **Same plan, same scale.** Question counts, difficulty and weights are fixed per invitation, so all candidates for a role are assessed in the same way.
- **Self-ratings guide, they don't score.** Declared levels adjust question difficulty, and the report compares them with demonstrated evidence.
- **Fairness rules in every prompt.** Communication is judged only on clarity, relevance, reasoning and structure, never on accent, pronunciation, vocal tone, perceived confidence or native-speaker fluency. Personal or sensitive questions are forbidden.
- **Transparency about uncertainty.** Speech-to-text errors, missing answers and insufficient evidence are stated openly instead of being turned into false precision.
- **Candidates don't see scores.** Evaluations are kept server-side for the company, which is enforced in the API response, not just hidden in the interface.
- **Consent and data minimisation.** Explicit consent is required before recording, and audio files are deleted right after transcription.
- **No hiring decisions.** The prompts forbid hiring recommendations, and every report says it supports human judgement.

---

## Tech stack

| Layer | Technologies |
|---|---|
| **Backend** | Python, FastAPI, Uvicorn, Pydantic |
| **AI** | OpenAI API: a language model for analysis, matching, interviewing and evaluation, and a speech-to-text model for transcription |
| **Document processing** | pdfplumber (PDF), python-docx (DOCX) |
| **Reports** | ReportLab (PDF generation) |
| **Frontend** | React 19, TypeScript, Vite, Tailwind CSS, Lucide icons, Recharts |
| **API communication** | Axios |
| **Storage** | In-memory Python stores (no database). See [Limitations](#limitations-and-future-work) |

---

## Project structure

```
VeriSkill-AI-Powered-Candidate-Assessment-Platform/
├── backend/
│   ├── app/
│   │   ├── main.py                         # FastAPI app, CORS, router registration
│   │   ├── api/routes/
│   │   │   ├── company.py                  # Company verification, leaderboard, PDF report
│   │   │   ├── invitations.py              # Create / verify invitation codes
│   │   │   ├── job_description.py          # Job-description upload and analysis
│   │   │   ├── resume.py                   # Resume upload, parsing and skill extraction
│   │   │   ├── matching.py                 # Resume vs. job skill matching
│   │   │   ├── voice_interview.py          # Interview start, transcription, answers, finish
│   │   │   ├── assessment.py · evaluation.py · report.py
│   │   ├── services/
│   │   │   ├── job_description_analyzer.py # AI job analysis
│   │   │   ├── resume_parser.py            # PDF/DOCX text extraction
│   │   │   ├── skill_extractor.py          # AI skill extraction
│   │   │   ├── matching_service.py         # AI matching + Python match score
│   │   │   ├── voice_interview_service.py  # Question plan, adaptive questions, weighted evaluation
│   │   │   ├── invitation_store.py         # In-memory invitations (30-day expiry)
│   │   │   ├── company_dashboard_store.py  # In-memory completed results
│   │   │   ├── report_generator.py · answer_evaluator.py · assessment_generator.py
│   │   ├── schemas/                        # Pydantic models
│   │   └── utils/file_handler.py
│   ├── requirements.txt
│   └── .env.example
│
├── frontend/
│   ├── src/
│   │   ├── App.tsx                         # Role selection, company and candidate workspaces
│   │   ├── pages/                          # Assessments, voice interview, skill matching, ...
│   │   └── services/api.ts                 # Axios API client
│   └── package.json
│
├── docs/
│   ├── screenshots/                        # Images used in this README
│   ├── samples/                            # Sample job description, resume and generated report
│   ├── COMPANY_CANDIDATE_WORKFLOW.md
│   ├── FOUR_ROUND_INTERVIEW.md
│   └── VOICE_INTERVIEW_SETUP.md
│
└── README.md
```

---

## API reference

Interactive docs are available at **http://127.0.0.1:8000/docs** while the backend is running. 🔒 marks endpoints that require the `X-Company-Identifier` header.

| Method | Endpoint | Description |
|---|---|---|
| `POST` | `/api/company/verify` | Verify company access |
| `POST` 🔒 | `/api/invitations/create` | Create an invitation (job analysis + interview configuration) |
| `POST` | `/api/invitations/verify` | Verify a candidate's invitation code |
| `POST` | `/api/job-description/upload` | Upload and analyse a job description |
| `POST` | `/api/resume/upload` | Upload a resume and extract skills |
| `POST` | `/api/matching/compare` | Compare resume skills with job requirements |
| `POST` | `/api/voice-interview/start` | Start an interview session |
| `POST` | `/api/voice-interview/transcribe` | Transcribe a recorded answer |
| `POST` | `/api/voice-interview/{session_id}/answer` | Submit an answer, receive the next question |
| `POST` | `/api/voice-interview/{session_id}/finish` | Finish and evaluate (returns only a confirmation) |
| `GET` 🔒 | `/api/company/candidates` | Leaderboard of completed candidates |
| `GET` 🔒 | `/api/company/candidates/{session_id}/report` | Download a candidate's PDF report |

---

## Running it locally

**Prerequisites:** Python 3.11+, Node.js 20+, and an OpenAI API key with access to the configured language and transcription models.

**1. Clone**

```bash
git clone https://github.com/alfiya-ansari-42/VeriSkill-AI-Powered-Candidate-Assessment-Platform.git
cd VeriSkill-AI-Powered-Candidate-Assessment-Platform
```

**2. Backend**

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env             # then add your OpenAI API key
python -m uvicorn app.main:app --reload
```

The API runs on **http://127.0.0.1:8000**.

**3. Frontend** (in a second terminal)

```bash
cd frontend
npm ci
npm run dev
```

Open **http://localhost:5173**.

**4. Try the full workflow**

1. Choose **I'm a company** and enter the demo identifier **`4242`**.
2. Upload [`docs/samples/Sample_Job_Description_AI_Data_Scientist.pdf`](docs/samples/Sample_Job_Description_AI_Data_Scientist.pdf), configure the interview, and copy the invitation code.
3. In a second browser window, choose **I'm a candidate**, enter the code, and upload [`docs/samples/Sample_Resume_AI_Data_Scientist.pdf`](docs/samples/Sample_Resume_AI_Data_Scientist.pdf).
4. Rate your skills, give consent and complete the interview.
5. Back in the company dashboard, download the candidate's report.

> The sample job description, resume and company are **fictional** and were created for testing VeriSkill.

---

## Limitations and future work

**Current limitations (demo scope)**

- **No database.** Invitations, interview sessions and results are held in memory and are **cleared when the backend restarts**. Persistent storage with a retention and deletion policy is needed for real use.
- **Shared demo credential.** Company access uses one fixed identifier (`4242`). Production use needs individual company accounts, secure sessions, role-based authorization and company-scoped data access.
- **No code execution.** The coding round asks for and evaluates written or spoken solutions, but doesn't run code. A sandboxed code editor and runner would be a separate addition.
- **Recorded, not real-time, voice.** Answers are recorded and then transcribed. It is not a continuous live voice conversation, and transcription errors are possible.
- **AI evaluation is an aid, not an authority.** Scores depend on the model's interpretation of the transcript and should always be reviewed by people.
- **Real candidate data** requires informed consent, appropriate privacy notices and compliance with data-protection law (such as the GDPR) before deployment.

**Possible next steps**

- Persistent storage, company accounts and audit logging
- A sandboxed coding workspace with automated test cases
- Calibration of scores across candidates and roles, and bias monitoring
- Comparison views and exports for hiring teams
- Multi-language interviews

---

<div align="center">

**VeriSkill**: *evidence over claims.*

</div>
