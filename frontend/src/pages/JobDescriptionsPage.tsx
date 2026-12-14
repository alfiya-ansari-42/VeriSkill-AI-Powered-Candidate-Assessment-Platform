
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Upload,
  Search,
  BriefcaseBusiness,
  FileText,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  Loader2,
  X,
  ChevronDown,
  ChevronUp,
  Clock,
  GraduationCap,
  Wrench,
} from "lucide-react";

import {
  uploadJobDescription,
  type JobAnalysis,
} from "../services/api";

interface JobRecord {
  id: string;
  filename: string;
  uploadedAt: string;
  analysis: JobAnalysis;
  extractedText: string;
}

export default function JobDescriptionsPage() {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [jobs, setJobs] = useState<JobRecord[]>(() => {
    try {
      return JSON.parse(localStorage.getItem("veriskill_jobs") || "[]") as JobRecord[];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    localStorage.setItem("veriskill_jobs", JSON.stringify(jobs));
  }, [jobs]);
  const [selectedJob, setSelectedJob] = useState<JobRecord | null>(null);
  const [search, setSearch] = useState("");
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [showResponsibilities, setShowResponsibilities] = useState(true);
  const [showQualifications, setShowQualifications] = useState(true);

  const filteredJobs = useMemo(() => {
    return jobs.filter((job) => {
      const term = search.toLowerCase();

      return (
        job.analysis.job_title.toLowerCase().includes(term) ||
        job.filename.toLowerCase().includes(term) ||
        job.analysis.domain.toLowerCase().includes(term) ||
        job.analysis.required_skills.some((skill) =>
          skill.skill.toLowerCase().includes(term)
        )
      );
    });
  }, [jobs, search]);

  const handleUpload = async (file?: File) => {
    if (!file) return;

    setError("");
    setSuccess("");

    const extension = file.name.split(".").pop()?.toLowerCase();

    if (!["pdf", "docx"].includes(extension || "")) {
      setError("Only PDF and DOCX files are supported.");
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setError("File size must not exceed 5 MB.");
      return;
    }

    try {
      setUploading(true);

      const response = await uploadJobDescription(file);
      const jobDescription = response.job_description;

      const record: JobRecord = {
        id: crypto.randomUUID(),
        filename: file.name,
        uploadedAt: new Date().toLocaleString(),
        analysis: jobDescription.analysis,
        extractedText: jobDescription.extracted_text,
      };

      setJobs((previous) => [record, ...previous]);
      setSelectedJob(record);
      setSuccess("Job description analyzed successfully.");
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
            "Job description analysis failed. Please try again."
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

  const downloadExtractedText = (job: JobRecord) => {
    const blob = new Blob([job.extractedText], {
      type: "text/plain",
    });

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = `${job.analysis.job_title.replace(/[^a-z0-9]/gi, "_")}_description.txt`;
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
            Job Descriptions
          </h1>

          <p className="mt-2 text-sm text-slate-500">
            Upload job descriptions and let AI identify the required
            competencies.
          </p>
        </div>

        <button
          onClick={() => fileInputRef.current?.click()}
          disabled={uploading}
          className="flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-blue-100 hover:bg-blue-700 disabled:opacity-60"
        >
          {uploading ? (
            <Loader2 size={18} className="animate-spin" />
          ) : (
            <Upload size={18} />
          )}
          {uploading ? "Analyzing..." : "Upload Job Description"}
        </button>

        <input
          ref={fileInputRef}
          type="file"
          accept=".pdf,.docx"
          className="hidden"
          onChange={(event) => handleUpload(event.target.files?.[0])}
        />
      </section>

      {error && (
        <Alert message={error} type="error" onClose={() => setError("")} />
      )}

      {success && (
        <Alert
          message={success}
          type="success"
          onClose={() => setSuccess("")}
        />
      )}

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <SummaryCard
          title="Uploaded Job Roles"
          value={jobs.length.toString()}
          icon={BriefcaseBusiness}
          color="blue"
        />

        <SummaryCard
          title="Required Skills"
          value={jobs
            .reduce(
              (sum, job) => sum + job.analysis.required_skills.length,
              0
            )
            .toString()}
          icon={CheckCircle2}
          color="green"
        />

        <SummaryCard
          title="Preferred Skills"
          value={jobs
            .reduce(
              (sum, job) => sum + job.analysis.preferred_skills.length,
              0
            )
            .toString()}
          icon={Sparkles}
          color="purple"
        />

        <SummaryCard
          title="Supported Formats"
          value="PDF / DOCX"
          icon={FileText}
          color="orange"
        />
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm md:p-6">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div>
            <h2 className="font-bold text-slate-900">
              Job Description Library
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              AI-analyzed job requirements
            </p>
          </div>

          <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5">
            <Search size={16} className="text-slate-400" />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search job roles or skills..."
              className="w-full bg-transparent text-xs outline-none placeholder:text-slate-400 md:w-64"
            />
          </div>
        </div>

        {filteredJobs.length === 0 ? (
          <div className="mt-8 flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-5 py-14 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-50 text-blue-600">
              <BriefcaseBusiness size={25} />
            </div>

            <h3 className="mt-4 font-semibold text-slate-800">
              {search ? "No matching job descriptions" : "No job descriptions yet"}
            </h3>

            <p className="mt-2 max-w-sm text-xs leading-5 text-slate-500">
              Upload a PDF or DOCX job description. VeriSkill will identify
              the role, experience, skills, responsibilities and qualifications.
            </p>

            {!search && (
              <button
                onClick={() => fileInputRef.current?.click()}
                className="mt-5 flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-700"
              >
                <Upload size={15} />
                Upload First Job Description
              </button>
            )}
          </div>
        ) : (
          <div className="mt-6 overflow-x-auto">
            <table className="w-full min-w-[700px] text-left">
              <thead className="bg-slate-50 text-[10px] uppercase tracking-wider text-slate-400">
                <tr>
                  <th className="px-4 py-3 font-semibold">Job Role</th>
                  <th className="px-4 py-3 font-semibold">Seniority</th>
                  <th className="px-4 py-3 font-semibold">Required Skills</th>
                  <th className="px-4 py-3 font-semibold">Preferred Skills</th>
                  <th className="px-4 py-3 font-semibold">Uploaded</th>
                  <th className="px-4 py-3"></th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100">
                {filteredJobs.map((job) => (
                  <tr key={job.id} className="transition hover:bg-slate-50">
                    <td className="px-4 py-4">
                      <div className="flex items-center gap-3">
                        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                          <BriefcaseBusiness size={18} />
                        </div>

                        <div>
                          <p className="text-sm font-semibold text-slate-800">
                            {job.analysis.job_title}
                          </p>
                          <p className="text-[10px] text-slate-400">
                            {job.analysis.domain}
                          </p>
                        </div>
                      </div>
                    </td>

                    <td className="px-4 py-4 text-xs text-slate-600">
                      {job.analysis.seniority_level}
                    </td>

                    <td className="px-4 py-4">
                      <span className="rounded-lg bg-blue-50 px-2.5 py-1 text-xs font-bold text-blue-700">
                        {job.analysis.required_skills.length}
                      </span>
                    </td>

                    <td className="px-4 py-4">
                      <span className="rounded-lg bg-purple-50 px-2.5 py-1 text-xs font-bold text-purple-700">
                        {job.analysis.preferred_skills.length}
                      </span>
                    </td>

                    <td className="px-4 py-4 text-xs text-slate-500">
                      {job.uploadedAt}
                    </td>

                    <td className="px-4 py-4">
                      <button
                        onClick={() => setSelectedJob(job)}
                        className="whitespace-nowrap text-xs font-semibold text-blue-600 hover:text-blue-800"
                      >
                        View details →
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {selectedJob && (
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-col justify-between gap-4 border-b border-slate-100 p-5 md:flex-row md:items-center md:px-6">
            <div>
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                  <BriefcaseBusiness size={20} />
                </div>

                <div>
                  <h2 className="font-bold text-slate-900">
                    {selectedJob.analysis.job_title}
                  </h2>
                  <p className="text-xs text-slate-400">
                    {selectedJob.filename}
                  </p>
                </div>
              </div>
            </div>

            <div className="flex gap-2">
              <button
                onClick={() => downloadExtractedText(selectedJob)}
                className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                Download extracted text
              </button>

              <button
                onClick={() => setSelectedJob(null)}
                className="rounded-xl border border-slate-200 p-2 text-slate-500 hover:bg-slate-50"
              >
                <X size={17} />
              </button>
            </div>
          </div>

          <div className="space-y-6 p-5 md:p-6">
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <InfoCard
                label="Seniority Level"
                value={selectedJob.analysis.seniority_level}
                icon={GraduationCap}
              />

              <InfoCard
                label="Domain"
                value={selectedJob.analysis.domain}
                icon={BriefcaseBusiness}
              />

              <InfoCard
                label="Minimum Experience"
                value={`${selectedJob.analysis.minimum_experience_years} years`}
                icon={Clock}
              />

              <InfoCard
                label="Total Skills"
                value={(
                  selectedJob.analysis.required_skills.length +
                  selectedJob.analysis.preferred_skills.length
                ).toString()}
                icon={Wrench}
              />
            </div>

            <div className="grid gap-5 lg:grid-cols-2">
              <SkillSection
                title="Required Skills"
                skills={selectedJob.analysis.required_skills}
                color="blue"
              />

              <SkillSection
                title="Preferred Skills"
                skills={selectedJob.analysis.preferred_skills}
                color="purple"
              />
            </div>

            <div className="rounded-xl border border-slate-100 p-5">
              <h3 className="mb-4 text-sm font-bold text-slate-900">
                Tools and Technologies
              </h3>

              <div className="flex flex-wrap gap-2">
                {selectedJob.analysis.tools_and_technologies.map((tool) => (
                  <span
                    key={tool}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700"
                  >
                    {tool}
                  </span>
                ))}
              </div>
            </div>

            <ExpandableList
              title="Key Responsibilities"
              items={selectedJob.analysis.responsibilities}
              open={showResponsibilities}
              onToggle={() => setShowResponsibilities((value) => !value)}
            />

            <ExpandableList
              title="Qualifications"
              items={selectedJob.analysis.qualifications}
              open={showQualifications}
              onToggle={() => setShowQualifications((value) => !value)}
            />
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
    green: "bg-emerald-50 text-emerald-600",
    purple: "bg-purple-50 text-purple-600",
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

function InfoCard({
  label,
  value,
  icon: Icon,
}: {
  label: string;
  value: string;
  icon: React.ElementType;
}) {
  return (
    <div className="rounded-xl border border-slate-100 bg-slate-50 p-4">
      <div className="flex items-center gap-2 text-slate-400">
        <Icon size={16} />
        <p className="text-xs">{label}</p>
      </div>

      <p className="mt-3 text-sm font-bold text-slate-800">{value}</p>
    </div>
  );
}

function SkillSection({
  title,
  skills,
  color,
}: {
  title: string;
  skills: JobAnalysis["required_skills"];
  color: string;
}) {
  const styles: Record<string, string> = {
    blue: "border-blue-100 bg-blue-50 text-blue-700",
    purple: "border-purple-100 bg-purple-50 text-purple-700",
  };

  return (
    <div className="rounded-xl border border-slate-100 p-5">
      <div className="mb-4 flex items-center justify-between">
        <h3 className="text-sm font-bold text-slate-900">{title}</h3>
        <span className="text-xs text-slate-400">
          {skills.length} skills
        </span>
      </div>

      <div className="space-y-3">
        {skills.map((skill, index) => (
          <div
            key={`${skill.skill}-${index}`}
            className="rounded-xl border border-slate-100 bg-slate-50/60 p-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-800">
                {skill.skill}
              </span>

              <span
                className={`rounded-md border px-2 py-1 text-[10px] font-semibold ${styles[color]}`}
              >
                {skill.importance}
              </span>
            </div>

            <p className="mt-1 text-[11px] text-slate-400">
              {skill.category}
            </p>

            <p className="mt-2 text-xs leading-5 text-slate-600">
              {skill.evidence}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}

function ExpandableList({
  title,
  items,
  open,
  onToggle,
}: {
  title: string;
  items: string[];
  open: boolean;
  onToggle: () => void;
}) {
  return (
    <div className="rounded-xl border border-slate-100 p-5">
      <button
        onClick={onToggle}
        className="flex w-full items-center justify-between text-left"
      >
        <span className="text-sm font-bold text-slate-900">
          {title} ({items.length})
        </span>

        {open ? (
          <ChevronUp size={18} className="text-slate-400" />
        ) : (
          <ChevronDown size={18} className="text-slate-400" />
        )}
      </button>

      {open && (
        <ul className="mt-4 space-y-3">
          {items.map((item, index) => (
            <li
              key={index}
              className="flex gap-3 text-xs leading-5 text-slate-600"
            >
              <CheckCircle2
                size={15}
                className="mt-0.5 shrink-0 text-emerald-500"
              />
              {item}
            </li>
          ))}
        </ul>
      )}
    </div>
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
  const success = type === "success";

  return (
    <div
      className={`flex items-center gap-3 rounded-xl border p-4 text-sm ${
        success
          ? "border-emerald-200 bg-emerald-50 text-emerald-700"
          : "border-red-200 bg-red-50 text-red-700"
      }`}
    >
      {success ? (
        <CheckCircle2 size={18} />
      ) : (
        <AlertCircle size={18} />
      )}

      <p className="flex-1">{message}</p>

      <button onClick={onClose}>
        <X size={17} />
      </button>
    </div>
  );
}
