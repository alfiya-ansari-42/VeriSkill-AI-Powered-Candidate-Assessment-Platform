import { useMemo, useState } from "react";
import {
  Brain,
  Sparkles,
  Users,
  BriefcaseBusiness,
  Loader2,
  AlertCircle,
  CheckCircle2,
  MinusCircle,
  XCircle,
  ArrowRight,
} from "lucide-react";
import {
  matchCandidateSkills,
  type ExtractedSkill,
  type JobAnalysis,
  type MatchingResult,
  type SkillMatchItem,
} from "../services/api";

interface CandidateRecord {
  id: string;
  filename: string;
  totalSkills: number;
  skills: ExtractedSkill[];
}

interface JobRecord {
  id: string;
  filename: string;
  analysis: JobAnalysis;
}

function readStored<T>(key: string): T[] {
  try {
    const value = localStorage.getItem(key);
    return value ? (JSON.parse(value) as T[]) : [];
  } catch {
    return [];
  }
}

export default function SkillMatchingPage() {
  const candidates = useMemo(
    () => readStored<CandidateRecord>("veriskill_candidates"),
    []
  );
  const jobs = useMemo(
    () => readStored<JobRecord>("veriskill_jobs"),
    []
  );

  const [candidateId, setCandidateId] = useState(candidates[0]?.id ?? "");
  const [jobId, setJobId] = useState(jobs[0]?.id ?? "");
  const [result, setResult] = useState<MatchingResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const selectedCandidate = candidates.find((item) => item.id === candidateId);
  const selectedJob = jobs.find((item) => item.id === jobId);

  const handleCompare = async () => {
    if (!selectedCandidate || !selectedJob) return;

    setError("");
    setResult(null);
    setLoading(true);

    try {
      const response = await matchCandidateSkills(
        selectedCandidate.skills,
        selectedJob.analysis
      );
      setResult(response.matching_result);
    } catch (err: unknown) {
      if (typeof err === "object" && err !== null && "response" in err) {
        const response = (
          err as { response?: { data?: { detail?: string } } }
        ).response;
        setError(
          response?.data?.detail || "Skill matching failed. Please try again."
        );
      } else {
        setError("Unable to connect to the VeriSkill API. Check your backend server.");
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-[1500px] space-y-7 p-5 md:p-8">
      <section>
        <p className="mb-2 flex items-center gap-2 text-sm font-medium text-blue-600">
          <Sparkles size={16} />
          AI recruitment intelligence
        </p>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 md:text-3xl">
          Skill Matching
        </h1>
        <p className="mt-2 text-sm text-slate-500">
          Compare a candidate's extracted skills with a job's required and preferred competencies.
        </p>
      </section>

      {(candidates.length === 0 || jobs.length === 0) && (
        <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          <AlertCircle size={18} className="mt-0.5 shrink-0" />
          <div>
            <p className="font-semibold">More information is needed</p>
            <p className="mt-1">
              {candidates.length === 0 && jobs.length === 0
                ? "Upload at least one candidate resume and one job description first."
                : candidates.length === 0
                  ? "Upload a candidate resume before running skill matching."
                  : "Upload a job description before running skill matching."}
            </p>
          </div>
        </div>
      )}

      <section className="grid gap-5 lg:grid-cols-[1fr_auto_1fr] lg:items-end">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center gap-2">
            <div className="rounded-xl bg-blue-50 p-2.5 text-blue-600">
              <Users size={19} />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900">Select Candidate</h2>
              <p className="text-xs text-slate-400">Resume and extracted skills</p>
            </div>
          </div>
          <select
            value={candidateId}
            onChange={(event) => {
              setCandidateId(event.target.value);
              setResult(null);
            }}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm outline-none focus:border-blue-500"
          >
            <option value="">Choose a candidate</option>
            {candidates.map((candidate) => (
              <option key={candidate.id} value={candidate.id}>
                {candidate.filename}
              </option>
            ))}
          </select>
          {selectedCandidate && (
            <p className="mt-3 text-xs text-slate-500">
              <strong className="text-slate-800">{selectedCandidate.totalSkills}</strong> extracted skills available
            </p>
          )}
        </div>

        <div className="hidden items-center justify-center pb-3 text-slate-300 lg:flex">
          <ArrowRight size={25} />
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center gap-2">
            <div className="rounded-xl bg-purple-50 p-2.5 text-purple-600">
              <BriefcaseBusiness size={19} />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900">Select Job Description</h2>
              <p className="text-xs text-slate-400">Required and preferred skills</p>
            </div>
          </div>
          <select
            value={jobId}
            onChange={(event) => {
              setJobId(event.target.value);
              setResult(null);
            }}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm outline-none focus:border-blue-500"
          >
            <option value="">Choose a job description</option>
            {jobs.map((job) => (
              <option key={job.id} value={job.id}>
                {job.analysis.job_title} — {job.filename}
              </option>
            ))}
          </select>
          {selectedJob && (
            <p className="mt-3 text-xs text-slate-500">
              <strong className="text-slate-800">{selectedJob.analysis.required_skills.length}</strong> required ·{" "}
              <strong className="text-slate-800">{selectedJob.analysis.preferred_skills.length}</strong> preferred
            </p>
          )}
        </div>
      </section>

      <button
        onClick={handleCompare}
        disabled={!selectedCandidate || !selectedJob || loading}
        className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-blue-100 transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
      >
        {loading ? <Loader2 size={18} className="animate-spin" /> : <Brain size={18} />}
        {loading ? "Analyzing skill match..." : "Run AI Skill Matching"}
      </button>

      {error && (
        <div className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          <AlertCircle size={18} className="mt-0.5 shrink-0" />
          <p>{error}</p>
        </div>
      )}

      {result && (
        <section className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <MetricCard label="Overall Skill Match" value={`${result.overall_match_percentage.toFixed(2)}%`} />
            <MetricCard label="Matched Required" value={String(result.scoring.matched)} />
            <MetricCard label="Partially Matched" value={String(result.scoring.partially_matched)} />
            <MetricCard label="Missing Required" value={String(result.scoring.missing)} />
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm md:p-6">
            <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
              <div>
                <h2 className="font-bold text-slate-900">Matching Summary</h2>
                <p className="mt-1 text-xs text-slate-500">
                  {selectedCandidate?.filename} <span className="px-1">→</span> {selectedJob?.analysis.job_title}
                </p>
              </div>
              <span className="rounded-lg bg-blue-50 px-3 py-1.5 text-sm font-bold text-blue-700">
                {result.overall_match_percentage.toFixed(2)}% match
              </span>
            </div>
            <div className="mt-5 h-3 overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-blue-600 transition-all"
                style={{ width: `${Math.min(100, Math.max(0, result.overall_match_percentage))}%` }}
              />
            </div>
            <p className="mt-4 text-sm leading-6 text-slate-600">{result.summary}</p>
          </div>

          <div className="grid gap-5 xl:grid-cols-2">
            <MatchSection title="Required Skills" items={[
              ...result.matched_skills,
              ...result.partially_matched_skills,
              ...result.missing_skills,
            ]} />
            <MatchSection title="Preferred Skills" items={[
              ...result.matched_preferred_skills,
              ...result.partially_matched_preferred_skills,
              ...result.missing_preferred_skills,
            ]} />
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="font-bold text-slate-900">Additional Candidate Skills</h2>
            <p className="mt-1 text-xs text-slate-400">Skills found in the resume that are not listed as job requirements.</p>
            {result.additional_candidate_skills.length ? (
              <div className="mt-4 flex flex-wrap gap-2">
                {result.additional_candidate_skills.map((item) => (
                  <span key={`${item.skill}-${item.category}`} title={item.candidate_evidence} className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700">
                    {item.skill}
                    <span className="ml-2 text-slate-400">{item.category}</span>
                  </span>
                ))}
              </div>
            ) : (
              <p className="mt-4 text-sm text-slate-500">No additional skills identified.</p>
            )}
          </div>
        </section>
      )}

      <p className="text-xs text-slate-400">
        Candidate and job records are currently kept in this browser session's local storage. This prototype does not use a database.
      </p>
    </div>
  );
}

function MetricCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <p className="text-xs font-medium text-slate-500">{label}</p>
      <p className="mt-4 text-2xl font-bold text-slate-900">{value}</p>
    </div>
  );
}

function MatchSection({ title, items }: { title: string; items: SkillMatchItem[] }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <h2 className="font-bold text-slate-900">{title}</h2>
      <div className="mt-4 space-y-3">
        {items.length === 0 ? (
          <p className="text-sm text-slate-500">No skills returned in this group.</p>
        ) : items.map((item, index) => {
          const status = item.match_status.toLowerCase();
          const matched = status === "matched";
          const partial = status.includes("partial");
          const Icon = matched ? CheckCircle2 : partial ? MinusCircle : XCircle;
          const style = matched
            ? "border-emerald-100 bg-emerald-50 text-emerald-700"
            : partial
              ? "border-amber-100 bg-amber-50 text-amber-700"
              : "border-red-100 bg-red-50 text-red-700";
          return (
            <div key={`${item.skill}-${index}`} className="rounded-xl border border-slate-100 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-semibold text-slate-800">{item.skill}</p>
                <span className={`flex items-center gap-1 rounded-lg border px-2 py-1 text-[10px] font-semibold ${style}`}>
                  <Icon size={13} /> {item.match_status}
                </span>
              </div>
              <p className="mt-2 text-xs leading-5 text-slate-500">{item.explanation}</p>
              {item.candidate_evidence && (
                <p className="mt-2 text-xs leading-5 text-slate-600">
                  <strong>Evidence:</strong> {item.candidate_evidence}
                </p>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
