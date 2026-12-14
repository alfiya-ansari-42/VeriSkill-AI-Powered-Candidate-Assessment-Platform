import axios from "axios";

const api = axios.create({
  baseURL: "http://127.0.0.1:8000",
  timeout: 180000,
});

export interface ExtractedSkill {
  skill: string;
  category: string;
  source_section?: string;
  evidence?: string;
}

export interface ResumeUploadResponse {
  message: string;
  resume: {
    filename: string;
    file_type: string;
    extracted_text: string;
    skills: {
      total_skills: number;
      categories: Record<string, string[]>;
      skills: ExtractedSkill[];
    };
  };
}

export interface JobSkill {
  skill: string;
  category: string;
  importance: string;
  evidence: string;
}

export interface JobAnalysis {
  job_title: string;
  seniority_level: string;
  domain: string;
  minimum_experience_years: number;
  required_skills: JobSkill[];
  preferred_skills: JobSkill[];
  responsibilities: string[];
  qualifications: string[];
  tools_and_technologies: string[];
}

export interface JobDescriptionResponse {
  message: string;
  job_description: {
    filename: string;
    file_type: string;
    extracted_text: string;
    analysis: JobAnalysis;
  };
}

export interface SkillMatchItem {
  skill: string;
  match_status: "Matched" | "Partially Matched" | "Missing" | string;
  job_importance: "Required" | "Preferred" | string;
  candidate_evidence: string;
  explanation: string;
}

export interface AdditionalCandidateSkill {
  skill: string;
  category: string;
  candidate_evidence: string;
}

export interface MatchingScoring {
  matched: number;
  partially_matched: number;
  missing: number;
  total_required_skills: number;
}

export interface MatchingResult {
  matched_skills: SkillMatchItem[];
  partially_matched_skills: SkillMatchItem[];
  missing_skills: SkillMatchItem[];
  matched_preferred_skills: SkillMatchItem[];
  partially_matched_preferred_skills: SkillMatchItem[];
  missing_preferred_skills: SkillMatchItem[];
  additional_candidate_skills: AdditionalCandidateSkill[];
  summary: string;
  overall_match_percentage: number;
  scoring: MatchingScoring;
}

export interface MatchingResponse {
  message: string;
  matching_result: MatchingResult;
}

export interface AssessmentQuestion {
  question_id: string;
  skill: string;
  question_type: string;
  difficulty: string;
  question: string;
  maximum_score: number;
}

export interface GeneratedAssessment {
  assessment_id: string;
  generated_at?: string;
  assessment_title?: string;
  job_title?: string;
  total_questions?: number;
  duration_minutes?: number;
  instructions?: string;
  total_possible_score?: number;
  questions: AssessmentQuestion[];
}

export interface AssessmentResponse {
  message: string;
  assessment: GeneratedAssessment;
}

export interface CandidateAnswer {
  question_id: string;
  answer: string;
}

export interface QuestionEvaluation {
  question_id: string;
  score: number;
  feedback: string;
  strengths: string[];
  improvements: string[];
  skill_assessment: string;
}

export interface SkillWisePerformance {
  skill: string;
  total_score: number;
  maximum_score: number;
  questions: number;
  percentage: number;
}

export interface EvaluationResult {
  total_score: number;
  maximum_score: number;
  overall_percentage: number;
  evaluations: QuestionEvaluation[];
  skill_wise_performance: SkillWisePerformance[];
  overall_feedback: string;
}

export interface EvaluationResponse {
  message: string;
  assessment_id: string;
  evaluation_result: EvaluationResult;
}

export async function uploadResume(file: File): Promise<ResumeUploadResponse> {
  const formData = new FormData();
  formData.append("file", file);
  const response = await api.post<ResumeUploadResponse>("/api/resume/upload", formData);
  return response.data;
}

export async function uploadJobDescription(file: File): Promise<JobDescriptionResponse> {
  const formData = new FormData();
  formData.append("file", file);
  const response = await api.post<JobDescriptionResponse>("/api/job-description/upload", formData);
  return response.data;
}

export async function compareCandidateSkills(
  candidateSkills: ExtractedSkill[],
  jobRequirements: JobAnalysis,
): Promise<MatchingResponse> {
  const response = await api.post<MatchingResponse>("/api/matching/compare", {
    candidate_skills: candidateSkills,
    job_requirements: jobRequirements,
  });
  return response.data;
}

export const matchCandidateSkills = compareCandidateSkills;

export async function generateAssessment(
  candidateSkills: ExtractedSkill[],
  jobRequirements: JobAnalysis,
  matchingResult: MatchingResult,
  numberOfQuestions: number,
): Promise<AssessmentResponse> {
  const response = await api.post<AssessmentResponse>("/api/assessment/generate", {
    candidate_skills: candidateSkills,
    job_requirements: jobRequirements,
    matching_result: matchingResult,
    number_of_questions: numberOfQuestions,
  });
  return response.data;
}

export async function submitAssessmentAnswers(
  assessmentId: string,
  answers: CandidateAnswer[],
): Promise<EvaluationResponse> {
  const response = await api.post<EvaluationResponse>("/api/evaluation/submit", {
    assessment_id: assessmentId,
    answers,
  });
  return response.data;
}

export interface InvitationPayload {
  job_title: string;
  job_description: string;
  job_analysis: JobAnalysis;
  filename: string;
  interview_config?: InterviewConfig;
}

export interface InterviewConfig {
  question_count: 10 | 12 | 15 | 20 | 25 | 30;
  technical_level: "Beginner" | "Intermediate" | "Advanced";
  weights: { technical: number; coding: number; project: number; case_study: number };
}

export interface InvitationVerificationResponse {
  message: string;
  code: string;
  invitation: InvitationPayload;
}

export async function createInvitation(
  payload: InvitationPayload,
  companyIdentifier: string,
): Promise<{ code: string; job_title: string; expires_at: string }> {
  const response = await api.post<{ code: string; job_title: string; expires_at: string }>(
    "/api/invitations/create",
    payload,
    { headers: { "X-Company-Identifier": companyIdentifier } },
  );
  return response.data;
}

export async function verifyInvitation(code: string): Promise<InvitationVerificationResponse> {
  const response = await api.post<InvitationVerificationResponse>("/api/invitations/verify", { code });
  return response.data;
}

export interface CompanyCandidate {
  session_id: string;
  invitation_code: string;
  candidate_name: string;
  job_title: string;
  score: number;
  completed_at: string;
  rank: number;
}

export async function verifyCompanyIdentifier(identifier: string): Promise<void> {
  await api.post("/api/company/verify", { identifier });
}

export async function getCompanyCandidates(identifier: string): Promise<CompanyCandidate[]> {
  const response = await api.get<{ candidates: CompanyCandidate[] }>(
    "/api/company/candidates",
    { headers: { "X-Company-Identifier": identifier } },
  );
  return response.data.candidates;
}

export async function downloadCompanyCandidateReport(sessionId: string, identifier: string): Promise<void> {
  const response = await api.get(`/api/company/candidates/${sessionId}/report`, {
    headers: { "X-Company-Identifier": identifier },
    responseType: "blob",
  });
  const url = window.URL.createObjectURL(new Blob([response.data], { type: "application/pdf" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `VeriSkill_Candidate_Assessment_${sessionId.slice(0, 8)}.pdf`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.URL.revokeObjectURL(url);
}

export type VoiceInterviewMode = "full_interview";

export interface VoiceInterviewStartResponse {
  session_id: string;
  mode: VoiceInterviewMode;
  job_title: string;
  first_question: string;
  interview_focus: string[];
  selected_project: string;
  stage?: string;
  turn_number: number;
  maximum_turns: number;
  round_number?: number;
  rounds?: { name: string; focus: string }[];
}

export interface VoiceInterviewEvaluation {
  overall_score: number;
  maximum_score: number;
  summary: string;
  strengths: string[];
  development_areas: string[];
  dimension_scores: {
    dimension: string;
    score: number;
    maximum_score: number;
    evidence: string;
  }[];
  skill_observations: {
    skill: string;
    declared_level: string;
    observed_evidence: string;
    evidence_strength: string;
  }[];
  transcription_caveat?: string;
  round_feedback?: { round: string; evidence: string; observations: string }[];
  mode?: VoiceInterviewMode;
  transcript?: {
    role: "interviewer" | "candidate";
    content: string;
    turn: number;
  }[];
}

export interface VoiceInterviewAnswerResponse {
  session_id: string;
  status: "in_progress" | "completed";
  next_question?: string;
  focus?: string;
  stage?: string;
  turn_number?: number;
  maximum_turns?: number;
  round_number?: number;
  answers_submitted?: number;
  message?: string;
  evaluation?: VoiceInterviewEvaluation;
}

export interface VoiceInterviewFinishResponse {
  session_id: string;
  status: "completed";
  message: string;
  evaluation?: VoiceInterviewEvaluation;
}

export async function startVoiceInterview(payload: {
  mode: VoiceInterviewMode;
  candidate_name: string;
  resume_text: string;
  job_title: string;
  job_description: string;
  candidate_skills: ExtractedSkill[];
  self_assessment: Record<string, string>;
  matching_summary?: Record<string, unknown>;
  invitation_code?: string;
}): Promise<VoiceInterviewStartResponse> {
  const response = await api.post<VoiceInterviewStartResponse>("/api/voice-interview/start", payload);
  return response.data;
}

export async function transcribeVoiceAudio(audio: Blob): Promise<string> {
  const formData = new FormData();
  const extension = audio.type.includes("mp4") ? "m4a" : "webm";
  formData.append("audio", audio, `voice-answer.${extension}`);
  const response = await api.post<{ transcript: string }>("/api/voice-interview/transcribe", formData);
  return response.data.transcript;
}

export async function submitVoiceInterviewAnswer(
  sessionId: string,
  answerText: string,
): Promise<VoiceInterviewAnswerResponse> {
  const response = await api.post<VoiceInterviewAnswerResponse>(
    `/api/voice-interview/${sessionId}/answer`,
    { answer_text: answerText },
  );
  return response.data;
}

export async function finishVoiceInterview(sessionId: string): Promise<VoiceInterviewFinishResponse> {
  const response = await api.post<VoiceInterviewFinishResponse>(`/api/voice-interview/${sessionId}/finish`);
  return response.data;
}

export default api;
