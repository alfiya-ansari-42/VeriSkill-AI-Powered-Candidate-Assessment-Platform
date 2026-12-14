# VeriSkill company and candidate workflow

## Company flow

- Select **I'm a company** on the welcome screen.
- Enter the fixed demo identifier `4242`.
- Upload a job description in PDF or DOCX format.
- VeriSkill extracts and analyzes the job description, then creates a unique invitation code.
- Share that invitation code with candidates.
- Keep the company dashboard open to see completed interviews. It refreshes every 10 seconds and can also be refreshed manually.
- The leaderboard is sorted by score (highest first) and displays rank, candidate name, completion date/time, role, score, and a report download action.

## Candidate flow

- Select **I'm a candidate** and enter the invitation code.
- Enter a candidate name, upload a resume, complete the skill matching/self-assessment steps, and attend the existing four-round AI interview.
- When the interview is submitted, the candidate sees a thank-you confirmation only.
- The candidate-facing finish and final-answer API responses do not include the score, evaluation, transcript, or report. Those are retained server-side for company results and the company-only report endpoint.

## Data and access

- Invitations and completed candidate results are held **in memory** (Python dictionaries) while the backend is running.
- No database is used: restarting the backend clears all invitations and results.
- Company identifier: `4242` (fixed demo access gate requested for this project).
- Invitation creation, company candidate listing, and company report downloads require the company identifier header.

The fixed identifier is suitable only for a controlled demo. Use individual company accounts, secure password storage, and session-based authentication before production deployment.
