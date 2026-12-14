
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Upload,
  Search,
  FileText,
  Users,
  Brain,
  CheckCircle2,
  AlertCircle,
  Loader2,
  X,
  ChevronRight,
  Sparkles,
  Download,
} from "lucide-react";

import {
  uploadResume,
  type ExtractedSkill,
} from "../services/api";

interface Candidate {
  id: string;
  filename: string;
  uploadedAt: string;
  totalSkills: number;
  categories: Record<string, string[]>;
  skills: ExtractedSkill[];
  extractedText: string;
}

export default function CandidatesPage() {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [candidates, setCandidates] = useState<Candidate[]>(() => {
    try {
      return JSON.parse(localStorage.getItem("veriskill_candidates") || "[]") as Candidate[];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    localStorage.setItem("veriskill_candidates", JSON.stringify(candidates));
  }, [candidates]);
  const [selectedCandidate, setSelectedCandidate] =
    useState<Candidate | null>(null);

  const [search, setSearch] = useState("");
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const filteredCandidates = useMemo(() => {
    return candidates.filter((candidate) =>
      candidate.filename.toLowerCase().includes(search.toLowerCase()) ||
      candidate.skills.some((skill) =>
        skill.skill.toLowerCase().includes(search.toLowerCase())
      )
    );
  }, [candidates, search]);

  const handleFileUpload = async (file?: File) => {
    if (!file) return;

    setError("");
    setSuccess("");

    const extension = file.name.split(".").pop()?.toLowerCase();

    if (!["pdf", "docx"].includes(extension || "")) {
      setError("Only PDF and DOCX resume files are supported.");
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setError("File size must not exceed 5 MB.");
      return;
    }

    try {
      setUploading(true);

      const response = await uploadResume(file);
      const resume = response.resume;

      const candidate: Candidate = {
        id: crypto.randomUUID(),
        filename: file.name,
        uploadedAt: new Date().toLocaleString(),
        totalSkills: resume.skills.total_skills,
        categories: resume.skills.categories,
        skills: resume.skills.skills,
        extractedText: resume.extracted_text,
      };

      setCandidates((previous) => [candidate, ...previous]);
      setSelectedCandidate(candidate);
      setSuccess("Resume uploaded and skills extracted successfully.");
    } catch (err: unknown) {
      if (typeof err === "object" && err !== null && "response" in err) {
        const response = (
          err as {
            response?: {
              data?: {
                detail?: string;
              };
            };
          }
        ).response;

        setError(
          response?.data?.detail ||
            "Resume upload failed. Please check that the backend is running."
        );
      } else {
        setError(
          "Unable to connect to the VeriSkill API. Check your backend server."
        );
      }
    } finally {
      setUploading(false);

      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };

  const downloadResumeText = (candidate: Candidate) => {
    const blob = new Blob([candidate.extractedText], {
      type: "text/plain",
    });

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = `${candidate.filename.replace(/\.[^/.]+$/, "")}_extracted.txt`;
    link.click();

    URL.revokeObjectURL(url);
  };

  return (
    <div className="mx-auto max-w-[1500px] space-y-7 p-5 md:p-8">
      <section className="flex flex-col justify-between gap-5 md:flex-row md:items-center">
        <div>
          <div className="mb-2 flex items-center gap-2 text-sm font-medium text-blue-600">
            <Sparkles size={16} />
            Recruitment workspace
          </div>

          <h1 className="text-2xl font-bold tracking-tight text-slate-900 md:text-3xl">
            Candidates
          </h1>

          <p className="mt-2 text-sm text-slate-500">
            Upload resumes and discover candidate skills using AI.
          </p>
        </div>

        <button
          onClick={() => fileInputRef.current?.click()}
          disabled={uploading}
          className="flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-blue-100 transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {uploading ? (
            <Loader2 size={18} className="animate-spin" />
          ) : (
            <Upload size={18} />
          )}
          {uploading ? "Processing resume..." : "Upload Resume"}
        </button>

        <input
          ref={fileInputRef}
          type="file"
          accept=".pdf,.docx"
          className="hidden"
          onChange={(event) => handleFileUpload(event.target.files?.[0])}
        />
      </section>

      {error && (
        <div className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          <AlertCircle size={19} className="mt-0.5 shrink-0" />
          <p className="flex-1">{error}</p>
          <button onClick={() => setError("")}>
            <X size={17} />
          </button>
        </div>
      )}

      {success && (
        <div className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700">
          <CheckCircle2 size={19} className="shrink-0" />
          <p className="flex-1">{success}</p>
          <button onClick={() => setSuccess("")}>
            <X size={17} />
          </button>
        </div>
      )}

      <section className="grid gap-4 sm:grid-cols-3">
        <SummaryCard
          title="Uploaded Candidates"
          value={candidates.length.toString()}
          icon={Users}
          color="blue"
        />

        <SummaryCard
          title="Extracted Skills"
          value={candidates
            .reduce((sum, candidate) => sum + candidate.totalSkills, 0)
            .toString()}
          icon={Brain}
          color="purple"
        />

        <SummaryCard
          title="Supported Formats"
          value="PDF / DOCX"
          icon={FileText}
          color="green"
        />
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm md:p-6">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div>
            <h2 className="font-bold text-slate-900">
              Candidate Resume Library
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              Resumes uploaded during this session
            </p>
          </div>

          <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5">
            <Search size={16} className="text-slate-400" />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search candidates or skills..."
              className="w-full bg-transparent text-xs outline-none placeholder:text-slate-400 md:w-64"
            />
          </div>
        </div>

        {filteredCandidates.length === 0 ? (
          <div className="mt-8 flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-5 py-14 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-50 text-blue-600">
              <Upload size={25} />
            </div>

            <h3 className="mt-4 font-semibold text-slate-800">
              {search ? "No matching candidates" : "No candidates uploaded yet"}
            </h3>

            <p className="mt-2 max-w-sm text-xs leading-5 text-slate-500">
              {search
                ? "Try searching with a different filename or skill."
                : "Upload a PDF or DOCX resume. VeriSkill will extract and categorize the candidate's professional skills."}
            </p>

            {!search && (
              <button
                onClick={() => fileInputRef.current?.click()}
                className="mt-5 flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-700"
              >
                <Upload size={15} />
                Upload First Resume
              </button>
            )}
          </div>
        ) : (
          <div className="mt-6 overflow-x-auto">
            <table className="w-full min-w-[650px] text-left">
              <thead className="bg-slate-50 text-[10px] uppercase tracking-wider text-slate-400">
                <tr>
                  <th className="px-4 py-3 font-semibold">Resume</th>
                  <th className="px-4 py-3 font-semibold">Extracted Skills</th>
                  <th className="px-4 py-3 font-semibold">Categories</th>
                  <th className="px-4 py-3 font-semibold">Uploaded</th>
                  <th className="px-4 py-3"></th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100">
                {filteredCandidates.map((candidate) => (
                  <tr
                    key={candidate.id}
                    className="transition hover:bg-slate-50"
                  >
                    <td className="px-4 py-4">
                      <div className="flex items-center gap-3">
                        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                          <FileText size={18} />
                        </div>
                        <div>
                          <p className="max-w-[220px] truncate text-sm font-semibold text-slate-800">
                            {candidate.filename}
                          </p>
                          <p className="text-[10px] text-slate-400">
                            Resume processed
                          </p>
                        </div>
                      </div>
                    </td>

                    <td className="px-4 py-4">
                      <span className="rounded-lg bg-blue-50 px-2.5 py-1 text-xs font-bold text-blue-700">
                        {candidate.totalSkills} skills
                      </span>
                    </td>

                    <td className="px-4 py-4 text-xs text-slate-500">
                      {Object.keys(candidate.categories).length} categories
                    </td>

                    <td className="px-4 py-4 text-xs text-slate-500">
                      {candidate.uploadedAt}
                    </td>

                    <td className="px-4 py-4">
                      <button
                        onClick={() => setSelectedCandidate(candidate)}
                        className="flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-800"
                      >
                        View skills <ChevronRight size={15} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {selectedCandidate && (
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-col justify-between gap-4 border-b border-slate-100 p-5 md:flex-row md:items-center md:px-6">
            <div>
              <div className="flex items-center gap-2">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                  <Brain size={20} />
                </div>

                <div>
                  <h2 className="font-bold text-slate-900">
                    Extracted Skill Profile
                  </h2>
                  <p className="text-xs text-slate-400">
                    {selectedCandidate.filename}
                  </p>
                </div>
              </div>
            </div>

            <div className="flex gap-2">
              <button
                onClick={() => downloadResumeText(selectedCandidate)}
                className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                <Download size={15} />
                Extracted text
              </button>

              <button
                onClick={() => setSelectedCandidate(null)}
                className="rounded-xl border border-slate-200 p-2 text-slate-500 hover:bg-slate-50"
              >
                <X size={17} />
              </button>
            </div>
          </div>

          <div className="grid gap-5 p-5 md:grid-cols-2 md:p-6">
            {Object.entries(selectedCandidate.categories).map(
              ([category, skills]) => (
                <div
                  key={category}
                  className="rounded-xl border border-slate-100 bg-slate-50/70 p-4"
                >
                  <h3 className="text-sm font-semibold text-slate-800">
                    {category}
                  </h3>

                  <div className="mt-3 flex flex-wrap gap-2">
                    {skills.map((skill) => (
                      <span
                        key={skill}
                        className="rounded-lg border border-blue-100 bg-white px-2.5 py-1.5 text-xs font-medium text-blue-700"
                      >
                        {skill}
                      </span>
                    ))}
                  </div>
                </div>
              )
            )}
          </div>

          <div className="border-t border-slate-100 px-5 py-4 md:px-6">
            <p className="text-xs text-slate-500">
              <strong className="text-slate-800">
                {selectedCandidate.totalSkills} skills
              </strong>{" "}
              extracted from this resume by the VeriSkill AI skill extractor.
            </p>
          </div>
        </section>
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
  icon: React.ElementType;
  color: string;
}) {
  const styles: Record<string, string> = {
    blue: "bg-blue-50 text-blue-600",
    purple: "bg-purple-50 text-purple-600",
    green: "bg-emerald-50 text-emerald-600",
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
