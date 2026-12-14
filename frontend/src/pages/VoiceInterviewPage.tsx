import { useEffect, useRef, useState } from "react";
import {
  AudioLines,
  Brain,
  CheckCircle2,
  ChevronDown,
  FileText,
  Loader2,
  Mic,
  MicOff,
  Play,
  RefreshCw,
  Send,
  Sparkles,
  Star,
  Square,
  Volume2,
  WandSparkles,
} from "lucide-react";

import {
  uploadResume,
  uploadJobDescription,
  compareCandidateSkills,
  startVoiceInterview,
  transcribeVoiceAudio,
  submitVoiceInterviewAnswer,
  finishVoiceInterview,
  type ExtractedSkill,
  type JobAnalysis,
  type MatchingResult,
  type VoiceInterviewEvaluation,
  type InvitationPayload,
} from "../services/api";

function getErrorMessage(error: unknown): string {
  if (
    typeof error === "object" &&
    error !== null &&
    "response" in error
  ) {
    const response = (
      error as {
        response?: { data?: { detail?: string } };
      }
    ).response;

    return response?.data?.detail || "The request failed. Please try again.";
  }

  return error instanceof Error
    ? error.message
    : "Unable to connect to the VeriSkill API.";
}

interface VoiceInterviewPageProps {
  initialJobDescription?: InvitationPayload;
  invitationCode?: string;
}

export default function VoiceInterviewPage({
  initialJobDescription,
  invitationCode,
}: VoiceInterviewPageProps) {
  const resumeInputRef = useRef<HTMLInputElement>(null);
  const jobInputRef = useRef<HTMLInputElement>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const conversationEndRef = useRef<HTMLDivElement>(null);

  const [candidateName, setCandidateName] = useState("");
  const [resumeFile, setResumeFile] = useState<File | null>(null);
  const [jobFile, setJobFile] = useState<File | null>(null);
  const [resumeText, setResumeText] = useState("");
  const [jobDescriptionText, setJobDescriptionText] = useState("");
  const [jobAnalysis, setJobAnalysis] = useState<JobAnalysis | null>(null);
  const [skills, setSkills] = useState<ExtractedSkill[]>([]);
  const [matchingResult, setMatchingResult] = useState<MatchingResult | null>(null);
  const [selfAssessment, setSelfAssessment] = useState<Record<string, string>>({});
  const [consent, setConsent] = useState(false);

  const [loadingProfile, setLoadingProfile] = useState(false);
  const [starting, setStarting] = useState(false);
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [sendingAnswer, setSendingAnswer] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [error, setError] = useState("");

  const [sessionId, setSessionId] = useState("");
  const [transcriptDraft, setTranscriptDraft] = useState("");
  const [conversation, setConversation] = useState<
    { role: "interviewer" | "candidate"; content: string }[]
  >([]);
  const [evaluation, setEvaluation] = useState<VoiceInterviewEvaluation | null>(null);
  const [interviewSubmitted, setInterviewSubmitted] = useState(false);
  const [turnNumber, setTurnNumber] = useState(1);
  const [maximumTurns, setMaximumTurns] = useState(12);
  const [currentStage, setCurrentStage] = useState("Round 1 — Introduction & Experience");

  useEffect(() => {
    conversationEndRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "end",
    });
  }, [conversation, sendingAnswer, transcribing]);

  useEffect(() => {
    return () => {
      if (recorderRef.current?.state === "recording") {
        recorderRef.current.stop();
      }
      streamRef.current?.getTracks().forEach((track) => track.stop());
      window.speechSynthesis?.cancel();
    };
  }, []);

  const handleProfileUpload = async () => {
    setError("");

    if (!resumeFile || (!initialJobDescription && !jobFile)) {
      setError(initialJobDescription ? "Upload the candidate resume to continue." : "Upload both a candidate resume and a job description.");
      return;
    }

    setLoadingProfile(true);
    setMatchingResult(null);
    setResumeText("");
    setJobDescriptionText("");
    setJobAnalysis(null);
    setSkills([]);

    try {
      const resumeResponse = await uploadResume(resumeFile);
      const jobResponse = initialJobDescription
        ? { job_description: { extracted_text: initialJobDescription.job_description, analysis: initialJobDescription.job_analysis } }
        : await uploadJobDescription(jobFile as File);

      const resumeSkills = resumeResponse.resume.skills.skills || [];
      const jobSkills = [
        ...(jobResponse.job_description.analysis.required_skills || []),
        ...(jobResponse.job_description.analysis.preferred_skills || []),
      ].map((item) => ({
        skill: item.skill,
        category: item.category || "Job requirement",
        source_section: "Job description",
        evidence: item.evidence || "Required or preferred by the job description",
      }));
      const skillMap = new Map<string, ExtractedSkill>();
      [...resumeSkills, ...jobSkills].forEach((item) => {
        const key = item.skill.trim().toLowerCase();
        if (key && !skillMap.has(key)) skillMap.set(key, item);
      });
      const extractedSkills = Array.from(skillMap.values());
      const matchingResponse = await compareCandidateSkills(
        resumeSkills,
        jobResponse.job_description.analysis,
      );

      setResumeText(resumeResponse.resume.extracted_text);
      setJobDescriptionText(jobResponse.job_description.extracted_text);
      setJobAnalysis(jobResponse.job_description.analysis);
      setSkills(extractedSkills);
      setMatchingResult(matchingResponse.matching_result);
      // Preselect Intermediate for every extracted skill; candidates can change any level.
      setSelfAssessment(
        Object.fromEntries(extractedSkills.map((item) => [item.skill, "Intermediate"])),
      );
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoadingProfile(false);
    }
  };

  const startInterview = async () => {
    setError("");

    if (!resumeText || !jobAnalysis) {
      setError("Please upload and analyze the resume and job description first.");
      return;
    }

    const unratedSkills = skills.filter((item) => !selfAssessment[item.skill]);
    if (unratedSkills.length > 0) {
      setError(`Please select Beginner, Intermediate or Advanced for every listed skill. ${unratedSkills.length} skill(s) still need a rating.`);
      return;
    }

    if (!consent) {
      setError("Please confirm that the candidate agrees to voice recording and AI transcription.");
      return;
    }

    const selectedLevels: Record<string, string> = {};
    Object.entries(selfAssessment).forEach(([skill, level]) => {
      if (level) selectedLevels[skill] = level;
    });

    setStarting(true);

    try {
      const response = await startVoiceInterview({
        mode: "full_interview",
        candidate_name: candidateName || "Candidate",
        resume_text: resumeText,
        job_title: jobAnalysis.job_title,
        job_description: jobDescriptionText,
        candidate_skills: skills,
        self_assessment: selectedLevels,
        matching_summary: matchingResult ? {
          overall_match_percentage: matchingResult.overall_match_percentage,
          matched_skills: matchingResult.matched_skills.map((item) => item.skill),
          partially_matched_skills: matchingResult.partially_matched_skills.map((item) => item.skill),
          missing_skills: matchingResult.missing_skills.map((item) => item.skill),
        } : {},
        ...(invitationCode ? { invitation_code: invitationCode } : {}),
      });

      setSessionId(response.session_id);
      setConversation([
        { role: "interviewer", content: response.first_question },
      ]);
      setTurnNumber(response.turn_number);
      setMaximumTurns(response.maximum_turns);
      setCurrentStage(response.stage || "Round 1 — Introduction & Experience");
      setEvaluation(null);
      setInterviewSubmitted(false);
      setTranscriptDraft("");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setStarting(false);
    }
  };

  const beginRecording = async () => {
    setError("");

    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
      setError("Audio recording is not supported in this browser. You can type your answer instead.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];

      const supportedMimeType = [
        "audio/webm;codecs=opus",
        "audio/webm",
        "audio/mp4",
      ].find((mimeType) => MediaRecorder.isTypeSupported(mimeType));

      const recorder = supportedMimeType
        ? new MediaRecorder(stream, { mimeType: supportedMimeType })
        : new MediaRecorder(stream);
      recorderRef.current = recorder;

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunksRef.current.push(event.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((track) => track.stop());
        streamRef.current = null;

        const audioBlob = new Blob(chunksRef.current, {
          type: recorder.mimeType || "audio/webm",
        });

        if (!audioBlob.size) {
          setError("No audio was captured. Please try recording again.");
          return;
        }

        setTranscribing(true);

        try {
          const transcript = await transcribeVoiceAudio(audioBlob);
          setTranscriptDraft((previous) =>
            previous ? `${previous.trim()} ${transcript}` : transcript
          );
        } catch (err) {
          setError(getErrorMessage(err));
        } finally {
          setTranscribing(false);
        }
      };

      recorder.start();
      setRecording(true);
    } catch {
      setError("Microphone access was denied or unavailable. Allow microphone access and try again.");
    }
  };

  const stopRecording = () => {
    if (recorderRef.current?.state === "recording") {
      recorderRef.current.stop();
    }
    setRecording(false);
  };

  const sendAnswer = async () => {
    if (!sessionId || !transcriptDraft.trim()) {
      setError("Record or type your answer before continuing.");
      return;
    }

    setError("");
    setSendingAnswer(true);
    const answer = transcriptDraft.trim();

    try {
      const response = await submitVoiceInterviewAnswer(sessionId, answer);

      setConversation((previous) => [
        ...previous,
        { role: "candidate", content: answer },
        ...(response.next_question
          ? [{ role: "interviewer" as const, content: response.next_question }]
          : []),
      ]);

      setTranscriptDraft("");

      if (response.status === "completed") {
        // Keep the candidate in the interview workspace until they confirm submission.
        // Evaluation details remain available to the company-side workflow.
        setTurnNumber(maximumTurns);
      } else if (response.next_question) {
        setCurrentStage(response.stage || currentStage);
        setTurnNumber(response.turn_number || turnNumber + 1);
      }
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSendingAnswer(false);
    }
  };

  const finishInterview = async () => {
    if (!sessionId) return;

    setFinishing(true);
    setError("");

    try {
      await finishVoiceInterview(sessionId);
      // Candidates receive a submission confirmation, not the evaluation report.
      setInterviewSubmitted(true);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setFinishing(false);
    }
  };

  const resetInterview = () => {
    setSessionId("");
    setInterviewSubmitted(false);
    setTranscriptDraft("");
    setConversation([]);
    setEvaluation(null);
    setMatchingResult(null);
    setTurnNumber(1);
    setMaximumTurns(12);
    setCurrentStage("Round 1 — Introduction & Experience");
    setError("");
  };

  const answeredQuestions = conversation.filter((item) => item.role === "candidate").length;
  const allQuestionsAnswered = answeredQuestions >= maximumTurns;

  return (
    <div className="mx-auto max-w-6xl space-y-7 px-4 py-6 md:px-8 md:py-9">
      <section className="relative overflow-hidden rounded-3xl border border-blue-100 bg-gradient-to-br from-white via-blue-50/80 to-indigo-50/80 px-6 py-7 shadow-sm md:px-9 md:py-9">
        <div className="pointer-events-none absolute -right-16 -top-20 h-64 w-64 rounded-full bg-blue-200/30 blur-3xl" />
        <div className="relative flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
          <div className="max-w-2xl">
            <p className="mb-3 inline-flex items-center gap-2 rounded-full border border-blue-100 bg-white/80 px-3 py-1.5 text-xs font-semibold tracking-wide text-blue-700">
              <Sparkles size={14} /> PERSONALIZED CANDIDATE ASSESSMENT
            </p>
            <h1 className="text-3xl font-bold tracking-tight text-slate-950 md:text-4xl">Showcase what you can do.</h1>
            <p className="mt-3 max-w-xl text-sm leading-6 text-slate-600 md:text-base">
              Start by sharing your resume. VeriSkill will compare your experience with the role, help you review your skills, and prepare a structured four-round interview.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3 md:min-w-[250px]">
            <div className="rounded-2xl border border-white bg-white/85 p-4 shadow-sm"><p className="text-2xl font-bold text-blue-700">04</p><p className="mt-1 text-xs font-medium text-slate-500">Interview rounds</p></div>
            <div className="rounded-2xl border border-white bg-white/85 p-4 shadow-sm"><p className="text-2xl font-bold text-indigo-700">12</p><p className="mt-1 text-xs font-medium text-slate-500">Question limit</p></div>
          </div>
        </div>
        <div className="relative mt-7 grid gap-2 sm:grid-cols-4">
          {["Upload resume", "Review skill match", "Confirm proficiency", "Start interview"].map((step, index) => (
            <div key={step} className="flex items-center gap-2 rounded-xl border border-white/90 bg-white/70 px-3 py-2.5 text-xs font-medium text-slate-600">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-blue-100 text-[11px] font-bold text-blue-700">{index + 1}</span>{step}
            </div>
          ))}
        </div>
      </section>

      {!sessionId && !evaluation && (
        <div className="space-y-6">
          <section className="space-y-6 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm md:p-7">
            <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-5">
              <div className="flex items-center gap-3">
              <div className="rounded-2xl bg-blue-50 p-3.5 text-blue-600">
                <FileText size={23} />
              </div>
              <div>
                <h2 className="text-lg font-bold text-slate-900">Your candidate profile</h2>
                <p className="mt-1 text-xs text-slate-500">Add your resume to create a role-specific assessment.</p>
              </div>
              </div>
              <span className="hidden rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 sm:inline-flex sm:items-center sm:gap-1.5"><CheckCircle2 size={14}/> Role verified</span>
            </div>

            <div>
              <label htmlFor="candidate-full-name" className="mb-2 block text-sm font-semibold text-slate-700">
                Candidate full name
              </label>
              <input
                id="candidate-full-name"
                type="text"
                autoComplete="name"
                value={candidateName}
                onChange={(event) => setCandidateName(event.target.value)}
                placeholder="Enter your full name"
                className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
              />
            </div>
            <div>
              <label className="mb-2 block text-sm font-semibold text-slate-700">
                Candidate resume (PDF or DOCX)
              </label>
              <input
                ref={resumeInputRef}
                type="file"
                accept=".pdf,.docx"
                onChange={(event) => setResumeFile(event.target.files?.[0] || null)}
                className="block w-full cursor-pointer rounded-2xl border border-dashed border-blue-200 bg-blue-50/40 p-4 text-sm text-slate-600 transition hover:border-blue-400 hover:bg-blue-50 file:mr-3 file:rounded-lg file:border-0 file:bg-white file:px-4 file:py-2.5 file:text-xs file:font-semibold file:text-blue-700"
              />
            </div>

            {!initialJobDescription && (
              <div>
                <label className="mb-2 block text-sm font-semibold text-slate-700">
                  Job description (PDF or DOCX)
                </label>
                <input
                  ref={jobInputRef}
                  type="file"
                  accept=".pdf,.docx"
                  onChange={(event) => setJobFile(event.target.files?.[0] || null)}
                  className="block w-full cursor-pointer rounded-2xl border border-dashed border-indigo-200 bg-indigo-50/40 p-4 text-sm text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-white file:px-4 file:py-2.5 file:text-xs file:font-semibold file:text-indigo-700"
                />
              </div>
            )}
            {initialJobDescription && (
              <div className="flex items-center gap-2 rounded-xl border border-emerald-100 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
                <strong>Verified opportunity:</strong> {initialJobDescription.job_title}
              </div>
            )}

            <button
              onClick={handleProfileUpload}
              disabled={loadingProfile || !candidateName.trim() || !resumeFile || (!initialJobDescription && !jobFile)}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3.5 text-sm font-semibold text-white shadow-sm shadow-blue-200 transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:shadow-none"
            >
              {loadingProfile ? <Loader2 className="animate-spin" size={18} /> : <WandSparkles size={18} />}
              {loadingProfile ? "Analyzing candidate profile..." : "Analyze candidate profile"}
            </button>

            {skills.length > 0 && (
              <div className="space-y-4 border-t border-slate-100 pt-5">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">Self-assessed proficiency</h3>
                  <p className="mt-1 text-[11px] leading-4 text-slate-500">
                    Select a level for each skill. These ratings guide question difficulty; interview answers are evaluated independently.
                  </p>
                </div>

                <div className="overflow-hidden rounded-xl border border-slate-200">
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[560px] border-collapse text-xs">
                      <thead className="bg-slate-50 text-[10px] uppercase tracking-wide text-slate-500">
                        <tr>
                          <th className="px-3 py-2.5 text-left font-semibold">Skill</th>
                          <th className="px-3 py-2.5 text-left font-semibold">Category</th>
                          <th className="px-3 py-2.5 text-center font-semibold">Beginner</th>
                          <th className="px-3 py-2.5 text-center font-semibold">Intermediate</th>
                          <th className="px-3 py-2.5 text-center font-semibold">Advanced</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {skills.map((item) => (
                          <tr key={`${item.skill}-${item.category}`} className="transition hover:bg-slate-50/80">
                            <td className="px-3 py-2.5 font-medium text-slate-800">{item.skill}</td>
                            <td className="px-3 py-2.5 text-[11px] text-slate-500">{item.category || "—"}</td>
                            {(["Beginner", "Intermediate", "Advanced"] as const).map((level) => {
                              const selected = selfAssessment[item.skill] === level;
                              return (
                                <td key={level} className="px-3 py-2 text-center">
                                  <button
                                    type="button"
                                    role="radio"
                                    aria-checked={selected}
                                    aria-label={`${level} for ${item.skill}`}
                                    title={`${level} for ${item.skill}`}
                                    onClick={() => setSelfAssessment((previous) => ({ ...previous, [item.skill]: level }))}
                                    className={`inline-flex h-7 w-9 items-center justify-center rounded-md transition focus:outline-none focus:ring-2 focus:ring-blue-400 ${selected ? "bg-amber-50 text-amber-600" : "text-slate-300 hover:bg-slate-100 hover:text-amber-500"}`}
                                  >
                                    <Star size={15} className={selected ? "fill-amber-400" : ""} />
                                  </button>
                                </td>
                              );
                            })}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50 px-3 py-2 text-[10px] text-slate-500">
                    <span>{Object.keys(selfAssessment).filter((key) => selfAssessment[key]).length} of {skills.length} skills rated</span>
                    <span>Choose one star level per skill</span>
                  </div>
                </div>
              </div>
            )}
          </section>

          {matchingResult && (
            <section className="space-y-5 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm md:p-7">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="rounded-xl bg-emerald-50 p-3 text-emerald-600">
                    <Brain size={22} />
                  </div>
                  <div>
                    <h2 className="font-bold text-slate-900">AI skill matching</h2>
                    <p className="text-xs text-slate-500">
                      Resume evidence compared with the job requirements.
                    </p>
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-2xl font-bold text-emerald-700">
                    {Math.round(matchingResult.overall_match_percentage)}%
                  </p>
                  <p className="text-[11px] text-slate-500">Overall match</p>
                </div>
              </div>

              <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-emerald-500 transition-all"
                  style={{ width: `${Math.max(0, Math.min(100, matchingResult.overall_match_percentage))}%` }}
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div className="rounded-xl bg-emerald-50 p-4">
                  <p className="text-xs text-emerald-700">Matched</p>
                  <p className="mt-1 text-2xl font-bold text-emerald-800">
                    {matchingResult.scoring.matched}
                  </p>
                </div>
                <div className="rounded-xl bg-amber-50 p-4">
                  <p className="text-xs text-amber-700">Partially matched</p>
                  <p className="mt-1 text-2xl font-bold text-amber-800">
                    {matchingResult.scoring.partially_matched}
                  </p>
                </div>
                <div className="rounded-xl bg-rose-50 p-4">
                  <p className="text-xs text-rose-700">Missing</p>
                  <p className="mt-1 text-2xl font-bold text-rose-800">
                    {matchingResult.scoring.missing}
                  </p>
                </div>
              </div>

              <p className="text-xs leading-5 text-slate-600">{matchingResult.summary}</p>

              <div className="overflow-hidden rounded-xl border border-slate-200">
                <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-3 py-2">
                  <h3 className="text-xs font-semibold text-slate-800">Skill matching details</h3>
                  <span className="text-[10px] text-slate-500">Resume evidence vs. job requirements</span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[680px] border-collapse text-xs">
                    <thead className="bg-white text-[10px] uppercase tracking-wide text-slate-500">
                      <tr>
                        <th className="px-3 py-2.5 text-left font-semibold">Skill</th>
                        <th className="px-3 py-2.5 text-left font-semibold">Match status</th>
                        <th className="px-3 py-2.5 text-left font-semibold">Candidate evidence</th>
                        <th className="px-3 py-2.5 text-left font-semibold">Assessment</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {[
                        ...matchingResult.matched_skills.map((item) => ({ ...item, status: "Matched", statusClass: "bg-emerald-50 text-emerald-700" })),
                        ...matchingResult.partially_matched_skills.map((item) => ({ ...item, status: "Partially matched", statusClass: "bg-amber-50 text-amber-700" })),
                        ...matchingResult.missing_skills.map((item) => ({ ...item, status: "Missing", statusClass: "bg-rose-50 text-rose-700" })),
                        ...matchingResult.matched_preferred_skills.map((item) => ({ ...item, status: "Preferred · matched", statusClass: "bg-indigo-50 text-indigo-700" })),
                        ...matchingResult.partially_matched_preferred_skills.map((item) => ({ ...item, status: "Preferred · partial", statusClass: "bg-amber-50 text-amber-700" })),
                        ...matchingResult.missing_preferred_skills.map((item) => ({ ...item, status: "Preferred · missing", statusClass: "bg-slate-100 text-slate-600" })),
                      ].map((item, index) => (
                        <tr key={`${item.skill}-${index}`} className="align-top transition hover:bg-slate-50/70">
                          <td className="px-3 py-2.5 font-medium text-slate-800">{item.skill}</td>
                          <td className="px-3 py-2.5">
                            <span className={`inline-flex whitespace-nowrap rounded-full px-2 py-1 text-[10px] font-semibold ${item.statusClass}`}>{item.status}</span>
                          </td>
                          <td className="max-w-[280px] px-3 py-2.5 leading-4 text-slate-600">{item.candidate_evidence || "No direct evidence identified in the resume."}</td>
                          <td className="max-w-[300px] px-3 py-2.5 leading-4 text-slate-500">{item.explanation || "No additional explanation provided."}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {matchingResult.additional_candidate_skills.length > 0 && (
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                  <h3 className="text-xs font-semibold text-slate-800">Additional candidate skills</h3>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {matchingResult.additional_candidate_skills.map((item, index) => (
                      <span key={`${item.skill}-${index}`} className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[10px] text-slate-600">{item.skill}</span>
                    ))}
                  </div>
                </div>
              )}
            </section>
          )}

          <section className="space-y-5">
            <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm md:p-7">
              <div className="flex items-center gap-3">
                <div className="rounded-xl bg-indigo-50 p-3 text-indigo-600">
                  <Brain size={22} />
                </div>
                <div>
                  <h2 className="font-bold text-slate-900">Interview structure</h2>
                  <p className="text-xs text-slate-500">
                    Four structured rounds with adaptive follow-up questions.
                  </p>
                </div>
              </div>

              <div className="mt-5 rounded-2xl border border-blue-100 bg-gradient-to-r from-blue-50 to-indigo-50 p-5">
                <p className="font-semibold text-blue-900">Full staged interview</p>
                <p className="mt-2 text-xs leading-5 text-blue-800">
                  Round 1: Introduction & experience → Round 2: Technical knowledge & coding → Round 3: Resume project deep dive → Round 4: Real-world case study. The AI adapts follow-ups to the candidate’s answers and declared skill levels.
                </p>
              </div>

              {jobAnalysis && (
                <div className="mt-5 rounded-xl bg-slate-50 p-4">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                    Target role
                  </p>
                  <p className="mt-1 font-semibold text-slate-900">
                    {jobAnalysis.job_title}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    {jobAnalysis.seniority_level} · {jobAnalysis.domain}
                  </p>
                </div>
              )}

              <label className="mt-5 flex items-start gap-3 rounded-xl border border-slate-200 p-3 text-xs leading-5 text-slate-600">
                <input
                  type="checkbox"
                  checked={consent}
                  onChange={(event) => setConsent(event.target.checked)}
                  className="mt-1 h-4 w-4 accent-blue-600"
                />
                <span>
                  I confirm that the candidate has been informed and agrees
                  to use their microphone, send audio for speech-to-text
                  transcription, and use the transcript for AI interview
                  evaluation. Audio files are temporarily processed and
                  deleted by this application after transcription.
                </span>
              </label>

              <button
                onClick={startInterview}
                disabled={!jobAnalysis || !matchingResult || !consent || starting}
                className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {starting ? <Loader2 className="animate-spin" size={18} /> : <Play size={18} />}
                {starting ? "Preparing personalized interview..." : "Continue to AI voice interview"}
              </button>
            </div>

            <div className="rounded-2xl border border-blue-100 bg-gradient-to-br from-blue-50/90 to-indigo-50/70 p-5 md:p-6">
              <div className="flex items-center gap-2 font-semibold text-blue-900">
                <AudioLines size={18} />
                How the interview works
              </div>
              <ol className="mt-3 space-y-2 text-xs leading-5 text-blue-900/80">
                <li>1. Introduction and professional experience.</li>
                <li>2. Role-specific technical questions and a coding challenge.</li>
                <li>3. Deep discussion of a project listed in the resume.</li>
                <li>4. A realistic case study with adaptive follow-up questions.</li>
                <li>5. Evidence-based evaluation with feedback for each round.</li>
              </ol>
              <p className="mt-3 text-[11px] leading-5 text-blue-800/70">
                Audio is sent for transcription and is not retained by this
                application. The transcript is used for interview evaluation.
              </p>
            </div>
          </section>
        </div>
      )}

      {sessionId && !interviewSubmitted && (
        <section className="mx-auto flex min-h-[calc(100vh-220px)] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          {/* Conversation header */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4 md:px-6">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-blue-600 text-white shadow-sm">
                <Brain size={20} />
              </div>
              <div>
                <h2 className="font-semibold text-slate-900">VeriSkill AI Interviewer</h2>
                <p className="text-xs text-slate-500">{currentStage}</p>
              </div>
            </div>

            <div className="hidden text-right sm:block">
              <p className="text-xs font-semibold text-slate-700">
                Question {Math.min(turnNumber, maximumTurns)} of {maximumTurns}
              </p>
              <p className="text-[11px] text-slate-400">
                {answeredQuestions} responses submitted
              </p>
            </div>
          </div>

          {/* Interview progress */}
          <div className="border-b border-slate-100 px-5 py-2.5 md:px-6">
            <div className="mb-1.5 flex items-center justify-between text-[11px] text-slate-500">
              <span>Interview progress</span>
              <span>{Math.round((Math.max(0, turnNumber - 1) / maximumTurns) * 100)}%</span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-blue-600 transition-all duration-500"
                style={{
                  width: `${Math.min(100, (Math.max(0, turnNumber - 1) / maximumTurns) * 100)}%`,
                }}
              />
            </div>
          </div>

          {/* Chat history */}
          <div className="flex-1 space-y-6 overflow-y-auto bg-slate-50/70 px-4 py-6 md:px-8">
            <div className="mx-auto max-w-3xl space-y-6">
              <div className="flex justify-center">
                <span className="rounded-full border border-slate-200 bg-white px-3 py-1 text-[11px] text-slate-500 shadow-sm">
                  Interview session started
                </span>
              </div>

              {conversation.map((message, index) => {
                const isInterviewer = message.role === "interviewer";

                return (
                  <div
                    key={`${message.role}-${index}`}
                    className={`flex items-end gap-2.5 ${
                      isInterviewer ? "justify-start" : "justify-end"
                    }`}
                  >
                    {isInterviewer && (
                      <div className="mb-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-600 text-white shadow-sm">
                        <Brain size={16} />
                      </div>
                    )}

                    <div
                      className={`max-w-[88%] sm:max-w-[80%] ${
                        isInterviewer ? "items-start" : "items-end"
                      } flex flex-col`}
                    >
                      <span className="mb-1.5 px-1 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                        {isInterviewer ? "VeriSkill AI" : "You"}
                      </span>
                      <div
                        className={`rounded-2xl px-4 py-3 text-sm leading-7 shadow-sm ${
                          isInterviewer
                            ? "rounded-bl-md border border-slate-200 bg-white text-slate-800"
                            : "rounded-br-md bg-blue-600 text-white"
                        }`}
                      >
                        <p className="whitespace-pre-wrap">{message.content}</p>
                      </div>

                      {isInterviewer && index === conversation.length - 1 && (
                        <button
                          type="button"
                          onClick={() => {
                            window.speechSynthesis?.cancel();
                            const utterance = new SpeechSynthesisUtterance(message.content);
                            utterance.rate = 0.96;
                            window.speechSynthesis?.speak(utterance);
                          }}
                          className="mt-2 inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs text-slate-500 transition hover:bg-slate-200 hover:text-slate-800"
                        >
                          <Volume2 size={14} />
                          Read aloud
                        </button>
                      )}
                    </div>

                    {!isInterviewer && (
                      <div className="mb-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-300 text-xs font-bold text-slate-700">
                        {candidateName.trim().charAt(0).toUpperCase() || "Y"}
                      </div>
                    )}
                  </div>
                );
              })}

              {(sendingAnswer || transcribing) && (
                <div className="flex items-end gap-2.5">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-600 text-white">
                    <Brain size={16} />
                  </div>
                  <div className="rounded-2xl rounded-bl-md border border-slate-200 bg-white px-4 py-3 text-sm text-slate-500 shadow-sm">
                    <span className="inline-flex items-center gap-2">
                      <Loader2 size={15} className="animate-spin" />
                      {transcribing ? "Transcribing your answer..." : "VeriSkill AI is thinking..."}
                    </span>
                  </div>
                </div>
              )}
              <div ref={conversationEndRef} />
            </div>
          </div>

          {/* Final submission appears only after all interview questions are answered. */}
          {allQuestionsAnswered ? (
            <div className="border-t border-slate-200 bg-white px-4 py-5 md:px-6">
              <div className="mx-auto max-w-3xl rounded-2xl border border-emerald-200 bg-emerald-50/70 p-5 text-center">
                <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                  <CheckCircle2 size={23} />
                </div>
                <h3 className="mt-3 text-base font-bold text-slate-900">
                  You’ve answered all {maximumTurns} questions!
                </h3>
                <p className="mt-1 text-sm leading-6 text-slate-600">
                  Review your responses, then finish the interview to submit them.
                </p>
                <button
                  type="button"
                  onClick={finishInterview}
                  disabled={finishing || sendingAnswer || recording || transcribing}
                  className="mt-4 inline-flex min-w-48 items-center justify-center gap-2 rounded-xl bg-blue-600 px-6 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {finishing ? (
                    <Loader2 size={17} className="animate-spin" />
                  ) : (
                    <CheckCircle2 size={17} />
                  )}
                  {finishing ? "Submitting interview..." : "Finish Interview"}
                </button>
              </div>
            </div>
          ) : (
          /* ChatGPT-style message composer */
          <div className="border-t border-slate-200 bg-white px-4 py-4 md:px-6">
            <div className="mx-auto max-w-3xl">
              {recording && (
                <div className="mb-3 flex items-center gap-2 text-xs font-medium text-red-600">
                  <span className="h-2 w-2 animate-pulse rounded-full bg-red-500" />
                  Recording your answer — select Stop when you are finished.
                </div>
              )}

              <div className="rounded-2xl border border-slate-300 bg-white p-2 shadow-sm transition focus-within:border-blue-400 focus-within:ring-4 focus-within:ring-blue-50">
                <textarea
                  value={transcriptDraft}
                  onChange={(event) => setTranscriptDraft(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && !event.shiftKey) {
                      event.preventDefault();
                      if (
                        transcriptDraft.trim() &&
                        !sendingAnswer &&
                        !recording &&
                        !transcribing
                      ) {
                        sendAnswer();
                      }
                    }
                  }}
                  rows={3}
                  disabled={sendingAnswer || transcribing}
                  placeholder="Type your answer here..."
                  aria-label="Your interview answer"
                  className="max-h-40 min-h-[76px] w-full resize-y border-0 bg-transparent px-3 py-2 text-sm leading-6 text-slate-800 outline-none placeholder:text-slate-400 focus:ring-0 disabled:opacity-60"
                />

                <div className="flex flex-wrap items-center justify-between gap-2 px-1 pb-1">
                  <div className="flex items-center gap-2">
                    {!recording ? (
                      <button
                        type="button"
                        onClick={beginRecording}
                        disabled={transcribing || sendingAnswer}
                        aria-label="Record answer"
                        title="Record answer"
                        className="inline-flex h-9 items-center gap-2 rounded-lg px-3 text-xs font-medium text-slate-600 transition hover:bg-slate-100 disabled:opacity-40"
                      >
                        <Mic size={16} />
                        <span>Voice</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={stopRecording}
                        aria-label="Stop recording"
                        className="inline-flex h-9 items-center gap-2 rounded-lg bg-red-50 px-3 text-xs font-semibold text-red-600 transition hover:bg-red-100"
                      >
                        <Square size={13} />
                        Stop recording
                      </button>
                    )}

                    <span className="hidden text-[11px] text-slate-400 sm:inline">
                      Enter to send · Shift + Enter for a new line
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={sendAnswer}
                    disabled={
                      !transcriptDraft.trim() ||
                      sendingAnswer ||
                      recording ||
                      transcribing
                    }
                    aria-label="Send answer"
                    className="inline-flex h-9 items-center gap-2 rounded-xl bg-blue-600 px-4 text-xs font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-slate-300"
                  >
                    {sendingAnswer ? (
                      <Loader2 size={15} className="animate-spin" />
                    ) : (
                      <Send size={15} />
                    )}
                    Send
                  </button>
                </div>
              </div>
              <p className="mt-2 text-center text-[10px] text-slate-400">
                VeriSkill evaluates the content of your answers, not your accent or voice.
              </p>
            </div>
          </div>
          )}

        </section>
      )}

      {interviewSubmitted && (
        <section className="mx-auto max-w-3xl rounded-3xl border border-emerald-100 bg-white px-6 py-12 text-center shadow-sm md:px-10">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
            <CheckCircle2 size={34} />
          </div>
          <p className="mt-5 text-xs font-bold uppercase tracking-[0.18em] text-emerald-700">
            Submission successful
          </p>
          <h2 className="mt-3 text-3xl font-bold tracking-tight text-slate-900">
            Thank you for completing your interview!
          </h2>
          <p className="mx-auto mt-3 max-w-xl text-sm leading-7 text-slate-600">
            Your responses have been submitted successfully. The hiring team will review your interview and contact you if there are any next steps.
          </p>
        </section>
      )}

      {evaluation && (
        <section className="space-y-6">
          <div className="rounded-2xl border border-emerald-100 bg-white p-6 shadow-sm md:p-8">
            <div className="flex flex-wrap items-start justify-between gap-5">
              <div>
                <span className="inline-flex items-center gap-2 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
                  <CheckCircle2 size={14} />
                  Interview completed
                </span>
                <h2 className="mt-4 text-2xl font-bold text-slate-900">
                  AI interview evaluation
                </h2>
                <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">
                  This report summarizes evidence demonstrated during this
                  interview. It is not a definitive proficiency classification
                  or an automatic hiring recommendation.
                </p>
              </div>
              <div className="rounded-2xl bg-emerald-50 px-6 py-5 text-center">
                <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700">
                  Interview score
                </p>
                <p className="mt-1 text-4xl font-bold text-emerald-800">
                  {evaluation.overall_score}
                  <span className="text-lg">/100</span>
                </p>
              </div>
            </div>

            <p className="mt-6 rounded-xl bg-slate-50 p-4 text-sm leading-6 text-slate-700">
              {evaluation.summary}
            </p>
          </div>

          {evaluation.round_feedback && evaluation.round_feedback.length > 0 && (
            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <h3 className="font-bold text-slate-900">Round-by-round feedback</h3>
              <div className="mt-4 grid gap-3 md:grid-cols-2">
                {evaluation.round_feedback.map((item, index) => (
                  <div key={`${item.round}-${index}`} className="rounded-xl bg-slate-50 p-4">
                    <p className="font-semibold text-slate-800">{item.round}</p>
                    <p className="mt-2 text-sm leading-6 text-slate-600">{item.evidence}</p>
                    <p className="mt-2 text-xs leading-5 text-slate-500">{item.observations}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="grid gap-5 lg:grid-cols-2">
            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <h3 className="font-bold text-slate-900">Strengths</h3>
              <ul className="mt-3 space-y-2">
                {evaluation.strengths?.map((item, index) => (
                  <li key={index} className="flex gap-2 text-sm leading-6 text-slate-600">
                    <CheckCircle2 size={16} className="mt-1 shrink-0 text-emerald-600" />
                    {item}
                  </li>
                ))}
              </ul>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <h3 className="font-bold text-slate-900">Development areas</h3>
              <ul className="mt-3 space-y-2">
                {evaluation.development_areas?.map((item, index) => (
                  <li key={index} className="flex gap-2 text-sm leading-6 text-slate-600">
                    <ChevronDown size={16} className="mt-1 shrink-0 text-amber-600" />
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <h3 className="font-bold text-slate-900">Evaluation dimensions</h3>
            <div className="mt-4 grid gap-3 md:grid-cols-2">
              {evaluation.dimension_scores?.map((item) => (
                <div key={item.dimension} className="rounded-xl bg-slate-50 p-4">
                  <div className="flex justify-between gap-3">
                    <p className="text-sm font-semibold text-slate-800">{item.dimension}</p>
                    <p className="text-sm font-bold text-slate-900">
                      {item.score}/{item.maximum_score}
                    </p>
                  </div>
                  <p className="mt-2 text-xs leading-5 text-slate-500">{item.evidence}</p>
                </div>
              ))}
            </div>
          </div>

          {evaluation.skill_observations?.length > 0 && (
            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <h3 className="font-bold text-slate-900">Declared vs observed skills</h3>
              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[600px] text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-100 text-xs text-slate-400">
                      <th className="pb-3 pr-4">Skill</th>
                      <th className="pb-3 pr-4">Declared level</th>
                      <th className="pb-3 pr-4">Evidence strength</th>
                      <th className="pb-3">Observed evidence</th>
                    </tr>
                  </thead>
                  <tbody>
                    {evaluation.skill_observations.map((item, index) => (
                      <tr key={`${item.skill}-${index}`} className="border-b border-slate-50 align-top">
                        <td className="py-3 pr-4 font-semibold text-slate-800">{item.skill}</td>
                        <td className="py-3 pr-4 text-slate-600">{item.declared_level}</td>
                        <td className="py-3 pr-4 capitalize text-slate-600">{item.evidence_strength}</td>
                        <td className="py-3 text-slate-500">{item.observed_evidence}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {evaluation.transcription_caveat && (
            <div className="rounded-xl border border-amber-100 bg-amber-50 p-4 text-xs leading-5 text-amber-900">
              <strong>Transcription note:</strong> {evaluation.transcription_caveat}
            </div>
          )}

          <div className="flex flex-wrap gap-3">
            <button
              onClick={resetInterview}
              className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-700"
            >
              <RefreshCw size={17} />
              Start another interview
            </button>
          </div>

          {evaluation.transcript && (
            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <h3 className="font-bold text-slate-900">Final transcript</h3>
              <div className="mt-4 space-y-3">
                {evaluation.transcript.map((item, index) => (
                  <div
                    key={index}
                    className={`rounded-xl p-4 text-sm leading-6 ${
                      item.role === "interviewer"
                        ? "bg-slate-100 text-slate-700"
                        : "bg-blue-50 text-blue-900"
                    }`}
                  >
                    <p className="mb-1 text-[10px] font-bold uppercase tracking-wide opacity-60">
                      {item.role === "interviewer" ? "AI interviewer" : "Candidate"}
                    </p>
                    {item.content}
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {error && (
        <div className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          <MicOff size={17} className="mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}
    </div>
  );
}
