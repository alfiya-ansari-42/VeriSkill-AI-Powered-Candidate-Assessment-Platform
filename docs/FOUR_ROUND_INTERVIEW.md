# VeriSkill Four-Round AI Interview

## Candidate workflow

1. Upload a resume and job description.
2. VeriSkill extracts resume skills, analyzes job requirements and computes skill matching.
3. The candidate rates every displayed resume/job skill as Beginner, Intermediate or Advanced. All ratings are required before the interview can start.
4. The candidate confirms consent for microphone recording and transcription.
5. The AI conducts four rounds:
   - Round 1 — Introduction & Experience
   - Round 2 — Technical Knowledge & Coding (the second question is explicitly instructed to be a coding/problem-solving challenge)
   - Round 3 — Resume Project Deep Dive (the first question is grounded in resume project evidence)
   - Round 4 — Real-World Case Study (the first question presents a role-specific case)
6. The interview currently allows up to 12 candidate answers, with three turns allocated to each round. There is no countdown or enforced wall-clock duration. The interviewer may be finished early by the operator.
7. A final evidence-based report includes overall feedback, dimensions, declared-versus-observed skill evidence and round-by-round feedback.

## AI behaviour and fairness

- Self-ratings calibrate question difficulty but are not treated as proof of ability.
- Questions use resume content, job requirements, skill matching and the conversation transcript.
- Resume project details must not be invented. If project evidence is unclear, the AI asks the candidate to identify a project.
- Communication is assessed through clarity, relevance, reasoning and answer structure, not accent, pronunciation, pitch or vocal tone.
- The report is not an automated hiring decision.

## Coding round limitation

The current voice interview captures spoken/transcribed or typed answers. It asks a coding challenge and lets the candidate explain a solution, but this update does not add an executable code editor or automated code runner. Those should be implemented as a separate coding workspace before claiming code execution/evaluation.
