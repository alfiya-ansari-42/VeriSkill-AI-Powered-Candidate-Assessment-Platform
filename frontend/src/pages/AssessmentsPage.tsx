import { useMemo, useRef, useState } from "react";
import type { ElementType, ReactNode } from "react";
import {
  Upload,
  ClipboardCheck,
  FileText,
  Users,
  Sparkles,
  Loader2,
  CheckCircle2,
  AlertCircle,
  X,
  Brain,
  Clock,
  Target,
  ChevronDown,
  ChevronUp,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  Send,
  Award,
  TrendingUp,
  MessageSquare,
  RotateCcw,
} from "lucide-react";

import {
  uploadResume,
  uploadJobDescription,
  compareCandidateSkills,
  generateAssessment,
  submitAssessmentAnswers,
  type ExtractedSkill,
  type JobAnalysis,
  type MatchingResult,
  type GeneratedAssessment,
  type EvaluationResult,
} from "../services/api";

interface AssessmentRecord {
  id: string;
  candidateName: string;
  resumeFilename: string;
  jobTitle: string;
  createdAt: string;
  assessment: GeneratedAssessment;
  matchPercentage: number;
}

function getErrorMessage(error: unknown): string {
  if (typeof error === "object" && error !== null && "response" in error) {
    const response = (
      error as {
        response?: {
          data?: {
            detail?: string;
          };
        };
      }
    ).response;

    return response?.data?.detail || "The request failed. Please try again.";
  }

  if (error instanceof Error) return error.message;

  return "Unable to connect to the VeriSkill API. Check your backend server.";
}

export default function AssessmentsPage() {
  const resumeInputRef = useRef<HTMLInputElement>(null);
  const jobInputRef = useRef<HTMLInputElement>(null);

  const [resumeFile, setResumeFile] = useState<File | null>(null);
  const [jobFile, setJobFile] = useState<File | null>(null);

  const [candidateSkills, setCandidateSkills] = useState<ExtractedSkill[]>([]);
  const [jobRequirements, setJobRequirements] = useState<JobAnalysis | null>(null);
  const [matchingResult, setMatchingResult] = useState<MatchingResult | null>(null);

  const [numberOfQuestions, setNumberOfQuestions] = useState(10);
  const [loading, setLoading] = useState(false);
  const [loadingStep, setLoadingStep] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [currentAssessment, setCurrentAssessment] =
    useState<AssessmentRecord | null>(null);

  const [assessments, setAssessments] = useState<AssessmentRecord[]>([]);
  const [showQuestions, setShowQuestions] = useState(true);

  // Candidate assessment state
  const [candidateMode, setCandidateMode] = useState(false);
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [showReview, setShowReview] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [evaluation, setEvaluation] = useState<EvaluationResult | null>(null);

  const totalQuestions = assessments.reduce(
    (total, item) => total + item.assessment.questions.length,
    0
  );

  const averageMatch = useMemo(() => {
    if (assessments.length === 0) return 0;

    return Math.round(
      assessments.reduce((sum, item) => sum + item.matchPercentage, 0) /
        assessments.length
    );
  }, [assessments]);

  const validateFile = (file: File, type: string) => {
    const extension = file.name.split(".").pop()?.toLowerCase();

    if (!["pdf", "docx"].includes(extension || "")) {
      setError(`Only PDF and DOCX ${type} files are supported.`);
      return false;
    }

    if (file.size > 5 * 1024 * 1024) {
      setError("File size must not exceed 5 MB.");
      return false;
    }

    return true;
  };

  const handleGenerate = async () => {
    setError("");
    setSuccess("");
    setCurrentAssessment(null);
    setEvaluation(null);
    setCandidateMode(false);

    if (!resumeFile || !jobFile) {
      setError("Please upload both a candidate resume and a job description.");
      return;
    }

    if (
      !validateFile(resumeFile, "resume") ||
      !validateFile(jobFile, "job description")
    ) {
      return;
    }

    try {
      setLoading(true);

      setLoadingStep("Extracting candidate skills...");
      const resumeResponse = await uploadResume(resumeFile);
      const skills = resumeResponse.resume.skills.skills;

      if (!skills || skills.length === 0) {
        throw new Error("No skills were extracted from this resume.");
      }

      setCandidateSkills(skills);

      setLoadingStep("Analyzing job requirements...");
      const jobResponse = await uploadJobDescription(jobFile);
      const requirements = jobResponse.job_description.analysis;
      setJobRequirements(requirements);

      setLoadingStep("Matching candidate skills with job requirements...");
      const matchingResponse = await compareCandidateSkills(skills, requirements);
      const matching = matchingResponse.matching_result;
      setMatchingResult(matching);

      setLoadingStep("Generating personalized assessment questions...");
      const assessmentResponse = await generateAssessment(
        skills,
        requirements,
        matching,
        numberOfQuestions
      );

      const assessment = assessmentResponse.assessment;

      const record: AssessmentRecord = {
        id: assessment.assessment_id,
        candidateName: resumeFile.name.replace(/\.[^/.]+$/, ""),
        resumeFilename: resumeFile.name,
        jobTitle: requirements.job_title,
        createdAt: new Date().toLocaleString(),
        assessment,
        matchPercentage: Number(matching.overall_match_percentage ?? 0),
      };

      setCurrentAssessment(record);
      setAssessments((previous) => [record, ...previous]);
      setSuccess("Personalized assessment generated successfully.");
    } catch (err: unknown) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
      setLoadingStep("");

      if (resumeInputRef.current) resumeInputRef.current.value = "";
      if (jobInputRef.current) jobInputRef.current.value = "";
    }
  };

  const startCandidateAssessment = (record: AssessmentRecord) => {
    setCurrentAssessment(record);
    setCandidateMode(true);
    setCurrentQuestionIndex(0);
    setAnswers({});
    setShowReview(false);
    setEvaluation(null);
    setError("");
    setSuccess("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const updateAnswer = (questionId: string, answer: string) => {
    setAnswers((previous) => ({
      ...previous,
      [questionId]: answer,
    }));
  };

  const handleSubmitAnswers = async () => {
    if (!currentAssessment) return;

    const questions = currentAssessment.assessment.questions;

    const unanswered = questions.filter(
      (question) => !(answers[question.question_id] || "").trim()
    );

    if (unanswered.length > 0) {
      setError(
        `You have ${unanswered.length} unanswered question(s). Please answer all questions before submitting.`
      );
      setShowReview(true);
      return;
    }

    const confirmed = window.confirm(
      "Are you sure you want to submit your assessment? You cannot change your answers after submission."
    );

    if (!confirmed) return;

    try {
      setSubmitting(true);
      setError("");

      const answerPayload = questions.map((question) => ({
        question_id: question.question_id,
        answer: answers[question.question_id] || "",
      }));

      const response = await submitAssessmentAnswers(
        currentAssessment.id,
        answerPayload
      );

      setEvaluation(response.evaluation_result);
      setCandidateMode(false);
      setShowReview(false);
      setSuccess("Assessment submitted and evaluated successfully.");

      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err: unknown) {
      setError(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const resetForm = () => {
    setResumeFile(null);
    setJobFile(null);
    setCandidateSkills([]);
    setJobRequirements(null);
    setMatchingResult(null);
    setCurrentAssessment(null);
    setCandidateMode(false);
    setCurrentQuestionIndex(0);
    setAnswers({});
    setShowReview(false);
    setEvaluation(null);
    setError("");
    setSuccess("");
  };

  const currentQuestions = currentAssessment?.assessment.questions ?? [];
  const currentQuestion = currentQuestions[currentQuestionIndex];

  const answeredCount = currentQuestions.filter(
    (question) => (answers[question.question_id] || "").trim().length > 0
  ).length;

  return (
    <div className="mx-auto max-w-[1500px] space-y-7 p-5 md:p-8">
      <section className="flex flex-col justify-between gap-5 md:flex-row md:items-center">
        <div>
          <div className="mb-2 flex items-center gap-2 text-sm font-medium text-blue-600">
            <Sparkles size={16} />
            AI-powered competency verification
          </div>

          <h1 className="text-2xl font-bold tracking-tight text-slate-900 md:text-3xl">
            Assessments
          </h1>

          <p className="mt-2 text-sm text-slate-500">
            Generate personalized assessments, evaluate candidate answers,
            and review competency reports.
          </p>
        </div>

        <button
          onClick={resetForm}
          disabled={loading || submitting}
          className="flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50"
        >
          <RefreshCw size={16} />
          New Assessment
        </button>
      </section>

      {error && <Alert message={error} type="error" onClose={() => setError("")} />}
      {success && <Alert message={success} type="success" onClose={() => setSuccess("")} />}

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <SummaryCard title="Generated Assessments" value={assessments.length.toString()} icon={ClipboardCheck} color="blue" />
        <SummaryCard title="Questions Generated" value={totalQuestions.toString()} icon={Brain} color="purple" />
        <SummaryCard title="Average Skill Match" value={`${averageMatch}%`} icon={Target} color="green" />
        <SummaryCard title="Supported Formats" value="PDF / DOCX" icon={FileText} color="orange" />
      </section>

      {/* Assessment generation */}
      {!candidateMode && !evaluation && (
        <>
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm md:p-7">
            <div className="mb-6">
              <h2 className="text-lg font-bold text-slate-900">Create New Assessment</h2>
              <p className="mt-1 text-xs text-slate-500">
                Upload the candidate resume and corresponding job description.
              </p>
            </div>

            <div className="grid gap-5 lg:grid-cols-2">
              <UploadCard
                title="Candidate Resume"
                description="Upload the candidate's PDF or DOCX resume."
                file={resumeFile}
                icon={Users}
                onClick={() => resumeInputRef.current?.click()}
                onRemove={() => setResumeFile(null)}
              />

              <UploadCard
                title="Job Description"
                description="Upload the job role requirements in PDF or DOCX."
                file={jobFile}
                icon={FileText}
                onClick={() => jobInputRef.current?.click()}
                onRemove={() => setJobFile(null)}
              />
            </div>

            <input
              ref={resumeInputRef}
              type="file"
              accept=".pdf,.docx"
              className="hidden"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file && validateFile(file, "resume")) {
                  setResumeFile(file);
                  setError("");
                }
              }}
            />

            <input
              ref={jobInputRef}
              type="file"
              accept=".pdf,.docx"
              className="hidden"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file && validateFile(file, "job description")) {
                  setJobFile(file);
                  setError("");
                }
              }}
            />

            <div className="mt-6 rounded-xl border border-slate-100 bg-slate-50/70 p-5">
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Assessment Configuration</h3>
                  <p className="mt-1 text-xs text-slate-500">
                    Choose how many questions the AI should generate.
                  </p>
                </div>

                <div className="flex items-center gap-3">
                  <label htmlFor="question-count" className="text-xs font-medium text-slate-600">
                    Number of questions
                  </label>
                  <select
                    id="question-count"
                    value={numberOfQuestions}
                    onChange={(event) => setNumberOfQuestions(Number(event.target.value))}
                    disabled={loading}
                    className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 outline-none focus:border-blue-500"
                  >
                    {[5, 6, 8, 10, 12, 15, 20].map((number) => (
                      <option key={number} value={number}>{number} questions</option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            <div className="mt-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <p className="text-xs text-slate-400">
                <Clock size={14} className="mr-1 inline" />
                AI processing may take a little time.
              </p>

              <button
                onClick={handleGenerate}
                disabled={loading || !resumeFile || !jobFile}
                className="flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-blue-100 transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {loading ? <Loader2 size={17} className="animate-spin" /> : <Sparkles size={17} />}
                {loading ? "Processing..." : "Generate Assessment"}
              </button>
            </div>

            {loading && (
              <div className="mt-5 rounded-xl border border-blue-100 bg-blue-50 p-4">
                <div className="flex items-center gap-3 text-sm font-medium text-blue-700">
                  <Loader2 size={17} className="animate-spin" />
                  {loadingStep}
                </div>
              </div>
            )}
          </section>

          {matchingResult && jobRequirements && (
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="font-bold text-slate-900">Candidate and Job Analysis</h2>
              <div className="mt-5 grid gap-4 sm:grid-cols-3">
                <InfoCard label="Extracted Candidate Skills" value={candidateSkills.length.toString()} />
                <InfoCard label="Required Job Skills" value={jobRequirements.required_skills.length.toString()} />
                <InfoCard label="Overall Skill Match" value={`${Number(matchingResult.overall_match_percentage ?? 0).toFixed(2)}%`} />
              </div>
            </section>
          )}

          {currentAssessment && (
            <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="flex flex-col justify-between gap-4 border-b border-slate-100 p-5 md:flex-row md:items-center">
                <div>
                  <div className="mb-2 flex items-center gap-2 text-sm font-medium text-emerald-600">
                    <CheckCircle2 size={16} />
                    Assessment generated successfully
                  </div>
                  <h2 className="text-lg font-bold text-slate-900">
                    {currentAssessment.jobTitle} Assessment
                  </h2>
                  <p className="mt-1 text-xs text-slate-500">
                    Candidate: {currentAssessment.candidateName}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <span className="rounded-lg bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700">
                    {currentAssessment.assessment.questions.length} Questions
                  </span>
                  <button
                    onClick={() => setShowQuestions((value) => !value)}
                    className="rounded-xl border border-slate-200 p-2 text-slate-500 hover:bg-slate-50"
                  >
                    {showQuestions ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                  </button>
                </div>
              </div>

              {showQuestions && (
                <div className="space-y-4 p-5 md:p-6">
                  {currentAssessment.assessment.questions.map((question, index) => (
                    <div key={question.question_id} className="rounded-xl border border-slate-100 p-5">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <span className="text-xs font-bold text-blue-600">
                          QUESTION {index + 1} · {question.question_id}
                        </span>
                        <div className="flex flex-wrap gap-2">
                          <Tag>{question.skill}</Tag>
                          <Tag>{question.question_type}</Tag>
                          <Tag>{question.difficulty}</Tag>
                        </div>
                      </div>
                      <p className="mt-4 text-sm font-medium leading-7 text-slate-800">{question.question}</p>
                      <p className="mt-3 text-xs text-slate-400">
                        Maximum score: {question.maximum_score ?? 10}
                      </p>
                    </div>
                  ))}

                  <div className="rounded-xl bg-blue-50 p-4 text-xs leading-5 text-blue-700">
                    Expected answers and evaluation rubrics remain private on the backend.
                  </div>

                  <button
                    onClick={() => startCandidateAssessment(currentAssessment)}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-6 py-3 text-sm font-semibold text-white hover:bg-blue-700"
                  >
                    <ClipboardCheck size={17} />
                    Start Candidate Assessment
                  </button>
                </div>
              )}
            </section>
          )}
        </>
      )}

      {/* Candidate answering interface */}
      {candidateMode && currentAssessment && currentQuestion && (
        <section className="space-y-5">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 md:p-7">
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-blue-600">
                  Candidate assessment
                </p>
                <h2 className="mt-1 text-xl font-bold text-slate-900">
                  {currentAssessment.jobTitle}
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  Candidate: {currentAssessment.candidateName}
                </p>
              </div>
              <div className="rounded-xl bg-blue-50 px-4 py-3 text-sm font-semibold text-blue-700">
                {answeredCount} / {currentQuestions.length} answered
              </div>
            </div>

            <div className="mt-6 h-2 overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-blue-600 transition-all"
                style={{ width: `${((currentQuestionIndex + 1) / currentQuestions.length) * 100}%` }}
              />
            </div>

            <div className="mt-3 flex justify-between text-xs text-slate-400">
              <span>Question {currentQuestionIndex + 1} of {currentQuestions.length}</span>
              <span>{Math.round(((currentQuestionIndex + 1) / currentQuestions.length) * 100)}% viewed</span>
            </div>
          </div>

          {!showReview ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm md:p-8">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs font-bold text-blue-600">
                  QUESTION {currentQuestionIndex + 1} · {currentQuestion.question_id}
                </span>
                <div className="flex flex-wrap gap-2">
                  <Tag>{currentQuestion.skill}</Tag>
                  <Tag>{currentQuestion.difficulty}</Tag>
                  <Tag>{currentQuestion.question_type}</Tag>
                </div>
              </div>

              <h3 className="mt-6 text-lg font-semibold leading-8 text-slate-900">
                {currentQuestion.question}
              </h3>

              <p className="mt-3 text-xs text-slate-400">
                Maximum score: {currentQuestion.maximum_score} points
              </p>

              <label className="mt-7 block text-sm font-semibold text-slate-700" htmlFor="candidate-answer">
                Your answer
              </label>
              <textarea
                id="candidate-answer"
                value={answers[currentQuestion.question_id] || ""}
                onChange={(event) => updateAnswer(currentQuestion.question_id, event.target.value)}
                placeholder="Write your answer here. Explain your approach and provide examples where relevant..."
                rows={9}
                className="mt-3 w-full resize-y rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm leading-7 text-slate-800 outline-none transition focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-50"
              />

              <div className="mt-2 text-right text-xs text-slate-400">
                {(answers[currentQuestion.question_id] || "").length} characters
              </div>

              <div className="mt-7 flex flex-col justify-between gap-3 sm:flex-row">
                <button
                  onClick={() => setCurrentQuestionIndex((index) => Math.max(0, index - 1))}
                  disabled={currentQuestionIndex === 0}
                  className="flex items-center justify-center gap-2 rounded-xl border border-slate-200 px-5 py-3 text-sm font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                >
                  <ChevronLeft size={17} />
                  Previous
                </button>

                {currentQuestionIndex < currentQuestions.length - 1 ? (
                  <button
                    onClick={() => setCurrentQuestionIndex((index) => index + 1)}
                    className="flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-6 py-3 text-sm font-semibold text-white hover:bg-blue-700"
                  >
                    Next question
                    <ChevronRight size={17} />
                  </button>
                ) : (
                  <button
                    onClick={() => setShowReview(true)}
                    className="flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-6 py-3 text-sm font-semibold text-white hover:bg-blue-700"
                  >
                    Review answers
                    <ClipboardCheck size={17} />
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm md:p-7">
              <h3 className="text-lg font-bold text-slate-900">Review your answers</h3>
              <p className="mt-1 text-sm text-slate-500">
                Check each response before submitting your assessment.
              </p>

              <div className="mt-5 space-y-3">
                {currentQuestions.map((question, index) => {
                  const hasAnswer = Boolean((answers[question.question_id] || "").trim());

                  return (
                    <button
                      key={question.question_id}
                      onClick={() => {
                        setCurrentQuestionIndex(index);
                        setShowReview(false);
                      }}
                      className="flex w-full items-center gap-3 rounded-xl border border-slate-100 p-4 text-left hover:border-blue-200 hover:bg-blue-50/40"
                    >
                      <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                        hasAnswer ? "bg-emerald-100 text-emerald-700" : "bg-red-100 text-red-600"
                      }`}>
                        {hasAnswer ? <CheckCircle2 size={17} /> : index + 1}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-slate-800">
                          Question {index + 1} · {question.skill}
                        </p>
                        <p className="mt-1 truncate text-xs text-slate-500">
                          {hasAnswer ? answers[question.question_id] : "Not answered"}
                        </p>
                      </div>
                      <span className="text-xs font-semibold text-blue-600">Edit</span>
                    </button>
                  );
                })}
              </div>

              <div className="mt-6 rounded-xl bg-amber-50 p-4 text-sm text-amber-800">
                {answeredCount === currentQuestions.length
                  ? "All questions have answers. You are ready to submit."
                  : `${currentQuestions.length - answeredCount} question(s) still need an answer.`}
              </div>

              <div className="mt-6 flex flex-col justify-between gap-3 sm:flex-row">
                <button
                  onClick={() => {
                    setShowReview(false);
                    setCurrentQuestionIndex(0);
                  }}
                  className="flex items-center justify-center gap-2 rounded-xl border border-slate-200 px-5 py-3 text-sm font-semibold text-slate-600 hover:bg-slate-50"
                >
                  <ChevronLeft size={17} />
                  Back to questions
                </button>

                <button
                  onClick={handleSubmitAnswers}
                  disabled={submitting || answeredCount !== currentQuestions.length}
                  className="flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-6 py-3 text-sm font-semibold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {submitting ? <Loader2 size={17} className="animate-spin" /> : <Send size={17} />}
                  {submitting ? "Evaluating answers..." : "Submit assessment"}
                </button>
              </div>
            </div>
          )}
        </section>
      )}

      {/* Evaluation report */}
      {evaluation && currentAssessment && (
        <EvaluationReport
          result={evaluation}
          assessment={currentAssessment}
          onNewAssessment={resetForm}
        />
      )}

      {/* Assessment library */}
      {!candidateMode && !evaluation && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm md:p-6">
          <div className="mb-5">
            <h2 className="font-bold text-slate-900">Assessment Library</h2>
            <p className="mt-1 text-xs text-slate-400">
              Assessments generated during this browser session.
            </p>
          </div>

          {assessments.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-5 py-12 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-50 text-blue-600">
                <ClipboardCheck size={25} />
              </div>
              <h3 className="mt-4 text-sm font-semibold text-slate-800">
                No assessments generated yet
              </h3>
              <p className="mt-2 max-w-sm text-xs leading-5 text-slate-500">
                Upload a resume and job description to create your first assessment.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[700px] text-left">
                <thead className="bg-slate-50 text-[10px] uppercase tracking-wider text-slate-400">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Candidate</th>
                    <th className="px-4 py-3 font-semibold">Job Role</th>
                    <th className="px-4 py-3 font-semibold">Questions</th>
                    <th className="px-4 py-3 font-semibold">Skill Match</th>
                    <th className="px-4 py-3 font-semibold">Generated</th>
                    <th className="px-4 py-3"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {assessments.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50">
                      <td className="px-4 py-4">
                        <p className="text-sm font-semibold text-slate-800">{item.candidateName}</p>
                        <p className="text-[10px] text-slate-400">{item.resumeFilename}</p>
                      </td>
                      <td className="px-4 py-4 text-xs text-slate-600">{item.jobTitle}</td>
                      <td className="px-4 py-4 text-xs text-slate-600">{item.assessment.questions.length}</td>
                      <td className="px-4 py-4">
                        <span className="rounded-lg bg-blue-50 px-2.5 py-1 text-xs font-bold text-blue-700">
                          {item.matchPercentage.toFixed(2)}%
                        </span>
                      </td>
                      <td className="px-4 py-4 text-xs text-slate-500">{item.createdAt}</td>
                      <td className="px-4 py-4">
                        <button
                          onClick={() => startCandidateAssessment(item)}
                          className="whitespace-nowrap text-xs font-semibold text-blue-600 hover:text-blue-800"
                        >
                          Start assessment →
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </div>
  );
}

function EvaluationReport({
  result,
  assessment,
  onNewAssessment,
}: {
  result: EvaluationResult;
  assessment: AssessmentRecord;
  onNewAssessment: () => void;
}) {
  const percentage = Number(result.overall_percentage || 0);

  const performanceLabel =
    percentage >= 80 ? "Strong performance" :
    percentage >= 60 ? "Good performance" :
    percentage >= 40 ? "Developing performance" :
    "Needs improvement";

  return (
    <section className="space-y-6">
      <div className="rounded-2xl border border-emerald-200 bg-white p-6 shadow-sm md:p-8">
        <div className="flex flex-col items-center gap-5 text-center sm:flex-row sm:text-left">
          <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
            <Award size={38} />
          </div>
          <div className="flex-1">
            <p className="text-sm font-semibold text-emerald-600">Assessment completed</p>
            <h2 className="mt-1 text-2xl font-bold text-slate-900">
              AI Evaluation Report
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              {assessment.candidateName} · {assessment.jobTitle}
            </p>
          </div>
          <div className="text-center sm:text-right">
            <p className="text-4xl font-bold text-slate-900 tabular-nums">
              {percentage.toFixed(2)}%
            </p>
            <p className="mt-1 text-xs font-semibold text-emerald-600">
              {performanceLabel}
            </p>
          </div>
        </div>

        <div className="mt-7 grid gap-4 sm:grid-cols-3">
          <InfoCard label="Total Score" value={`${result.total_score} / ${result.maximum_score}`} />
          <InfoCard label="Overall Percentage" value={`${percentage.toFixed(2)}%`} />
          <InfoCard label="Questions Evaluated" value={result.evaluations.length.toString()} />
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm md:p-7">
        <div className="flex items-center gap-2">
          <MessageSquare size={19} className="text-blue-600" />
          <h3 className="font-bold text-slate-900">Overall AI Feedback</h3>
        </div>
        <p className="mt-4 text-sm leading-7 text-slate-600">
          {result.overall_feedback || "No overall feedback was provided."}
        </p>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm md:p-7">
        <div className="flex items-center gap-2">
          <TrendingUp size={19} className="text-blue-600" />
          <h3 className="font-bold text-slate-900">Skill-wise Performance</h3>
        </div>

        <div className="mt-5 space-y-5">
          {result.skill_wise_performance.map((skill) => (
            <div key={skill.skill}>
              <div className="mb-2 flex items-center justify-between gap-3">
                <span className="text-sm font-semibold text-slate-700">{skill.skill}</span>
                <span className="text-sm font-bold text-slate-800">
                  {Number(skill.percentage).toFixed(1)}%
                </span>
              </div>
              <div className="h-2.5 overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-blue-600"
                  style={{ width: `${Math.min(100, Math.max(0, skill.percentage))}%` }}
                />
              </div>
              <p className="mt-1 text-xs text-slate-400">
                {skill.total_score} / {skill.maximum_score} points · {skill.questions} question(s)
              </p>
            </div>
          ))}
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm md:p-7">
        <h3 className="font-bold text-slate-900">Question-by-question Evaluation</h3>

        <div className="mt-5 space-y-4">
          {result.evaluations.map((item, index) => {
            const question = assessment.assessment.questions.find(
              (entry) => entry.question_id === item.question_id
            );

            return (
              <div key={item.question_id} className="rounded-xl border border-slate-100 p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="text-xs font-bold text-blue-600">
                    QUESTION {index + 1} · {item.question_id}
                  </span>
                  <span className="rounded-lg bg-blue-50 px-3 py-1.5 text-xs font-bold text-blue-700">
                    {item.score} / {question?.maximum_score ?? 10} points
                  </span>
                </div>

                {question && (
                  <p className="mt-3 text-sm font-semibold leading-6 text-slate-800">
                    {question.question}
                  </p>
                )}

                <p className="mt-3 text-sm leading-6 text-slate-600">{item.feedback}</p>

                <div className="mt-4 grid gap-4 md:grid-cols-2">
                  <div className="rounded-lg bg-emerald-50 p-4">
                    <p className="text-xs font-bold text-emerald-700">Strengths</p>
                    {item.strengths.length > 0 ? (
                      <ul className="mt-2 space-y-2 text-xs leading-5 text-emerald-800">
                        {item.strengths.map((point, i) => <li key={i}>• {point}</li>)}
                      </ul>
                    ) : (
                      <p className="mt-2 text-xs text-emerald-800">No strengths listed.</p>
                    )}
                  </div>

                  <div className="rounded-lg bg-amber-50 p-4">
                    <p className="text-xs font-bold text-amber-700">Areas to improve</p>
                    {item.improvements.length > 0 ? (
                      <ul className="mt-2 space-y-2 text-xs leading-5 text-amber-800">
                        {item.improvements.map((point, i) => <li key={i}>• {point}</li>)}
                      </ul>
                    ) : (
                      <p className="mt-2 text-xs text-amber-800">No improvements listed.</p>
                    )}
                  </div>
                </div>

                <div className="mt-4 rounded-lg bg-slate-50 p-4">
                  <p className="text-xs font-bold text-slate-600">Skill assessment</p>
                  <p className="mt-1 text-xs leading-5 text-slate-600">{item.skill_assessment}</p>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="flex justify-end">
        <button
          onClick={onNewAssessment}
          className="flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-6 py-3 text-sm font-semibold text-white hover:bg-blue-700"
        >
          <RotateCcw size={17} />
          Create New Assessment
        </button>
      </div>
    </section>
  );
}

function UploadCard({
  title,
  description,
  file,
  icon: Icon,
  onClick,
  onRemove,
}: {
  title: string;
  description: string;
  file: File | null;
  icon: ElementType;
  onClick: () => void;
  onRemove: () => void;
}) {
  return (
    <div className="rounded-xl border border-slate-200 p-5">
      <div className="flex items-center gap-3">
        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
          <Icon size={20} />
        </div>
        <div>
          <h3 className="text-sm font-bold text-slate-900">{title}</h3>
          <p className="mt-1 text-xs text-slate-500">{description}</p>
        </div>
      </div>

      {file ? (
        <div className="mt-5 flex items-center gap-3 rounded-xl border border-emerald-100 bg-emerald-50 p-3">
          <FileText size={18} className="shrink-0 text-emerald-600" />
          <p className="flex-1 truncate text-xs font-medium text-emerald-800">{file.name}</p>
          <button onClick={onRemove} className="rounded-lg p-1 text-emerald-700 hover:bg-emerald-100">
            <X size={16} />
          </button>
        </div>
      ) : (
        <button
          onClick={onClick}
          className="mt-5 flex w-full flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50/70 px-4 py-7 text-center transition hover:border-blue-400 hover:bg-blue-50/40"
        >
          <Upload size={21} className="text-blue-600" />
          <span className="mt-3 text-xs font-semibold text-slate-700">Choose file to upload</span>
          <span className="mt-1 text-[10px] text-slate-400">PDF or DOCX · Maximum 5 MB</span>
        </button>
      )}
    </div>
  );
}

function SummaryCard({
  title,
  value,
  icon: Icon,
  color,
}: {
  title: string;
  value: string;
  icon: ElementType;
  color: string;
}) {
  const styles: Record<string, string> = {
    blue: "bg-blue-50 text-blue-600",
    purple: "bg-purple-50 text-purple-600",
    green: "bg-emerald-50 text-emerald-600",
    orange: "bg-orange-50 text-orange-600",
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between">
        <p className="text-xs font-medium text-slate-500">{title}</p>
        <div className={`rounded-xl p-2.5 ${styles[color]}`}>
          <Icon size={19} />
        </div>
      </div>
      <h3 className="mt-4 text-2xl font-bold text-slate-900">{value}</h3>
    </div>
  );
}

function InfoCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-slate-100 bg-slate-50 p-4">
      <p className="text-xs text-slate-500">{label}</p>
      <p className="mt-3 text-lg font-bold text-slate-900">{value}</p>
    </div>
  );
}

function Tag({ children }: { children: ReactNode }) {
  return (
    <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-[10px] font-medium text-slate-600">
      {children}
    </span>
  );
}

function Alert({
  message,
  type,
  onClose,
}: {
  message: string;
  type: "success" | "error";
  onClose: () => void;
}) {
  const isSuccess = type === "success";

  return (
    <div
      className={`flex items-center gap-3 rounded-xl border p-4 text-sm ${
        isSuccess
          ? "border-emerald-200 bg-emerald-50 text-emerald-700"
          : "border-red-200 bg-red-50 text-red-700"
      }`}
    >
      {isSuccess ? <CheckCircle2 size={18} /> : <AlertCircle size={18} />}
      <p className="flex-1">{message}</p>
      <button onClick={onClose}><X size={17} /></button>
    </div>
  );
}
