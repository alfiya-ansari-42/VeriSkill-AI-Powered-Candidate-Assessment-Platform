import { useCallback, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import {
  ArrowLeft, ArrowRight, Bot, Building2, CalendarDays, CheckCircle2,
  Copy, Download, FileUp, Loader2, LockKeyhole, LogOut, MessageCircle,
  RefreshCw, ShieldCheck, Trophy, UserRound, FileText, UserCheck, MessagesSquare,
  ChartNoAxesCombined, BrainCircuit, BriefcaseBusiness, Users, Search,
  Activity, Clock3, Sparkles, Filter,
} from "lucide-react";
import VoiceInterviewPage from "./pages/VoiceInterviewPage";
import {
  createInvitation, uploadJobDescription, verifyInvitation,
  verifyCompanyIdentifier, getCompanyCandidates, downloadCompanyCandidateReport,
  type InvitationPayload, type CompanyCandidate, type InterviewConfig,
} from "./services/api";

type Role = "company" | "candidate" | null;

function ChatBubble({ children, muted = false }: { children: ReactNode; muted?: boolean }) {
  return <div className={`max-w-2xl rounded-2xl rounded-tl-md px-5 py-4 text-sm leading-6 shadow-sm ${muted ? "border border-slate-200 bg-white text-slate-600" : "bg-slate-900 text-white"}`}>{children}</div>;
}

function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

function formatShortDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleString(undefined, { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

function StatCard({
  label, value, helper, icon: Icon, tone = "blue",
}: {
  label: string;
  value: string;
  helper: string;
  icon: typeof Users;
  tone?: "blue" | "violet" | "emerald" | "amber";
}) {
  const tones = {
    blue: "bg-blue-50 text-blue-700 ring-blue-100",
    violet: "bg-violet-50 text-violet-700 ring-violet-100",
    emerald: "bg-emerald-50 text-emerald-700 ring-emerald-100",
    amber: "bg-amber-50 text-amber-700 ring-amber-100",
  };
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium text-slate-500">{label}</p>
          <p className="mt-2 text-2xl font-bold tracking-tight text-slate-900 tabular-nums">{value}</p>
          <p className="mt-1 text-[11px] leading-4 text-slate-400">{helper}</p>
        </div>
        <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ring-1 ${tones[tone]}`}>
          <Icon size={19} />
        </div>
      </div>
    </section>
  );
}

export default function App() {
  const [role, setRole] = useState<Role>(null);
  const [companyFile, setCompanyFile] = useState<File | null>(null);
  const [questionCount, setQuestionCount] = useState<InterviewConfig["question_count"]>(12);
  const [technicalLevel, setTechnicalLevel] = useState<InterviewConfig["technical_level"]>("Intermediate");
  const [weights, setWeights] = useState<InterviewConfig["weights"]>({ technical: 30, coding: 25, project: 25, case_study: 20 });
  const [candidateCode, setCandidateCode] = useState("");
  const [candidateInvitationCode, setCandidateInvitationCode] = useState("");
  const [invitationCode, setInvitationCode] = useState("");
  const [invitation, setInvitation] = useState<InvitationPayload | null>(null);
  const [companyIdentifier, setCompanyIdentifier] = useState("");
  const [companyVerified, setCompanyVerified] = useState(false);
  const [candidates, setCandidates] = useState<CompanyCandidate[]>([]);
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [downloadingId, setDownloadingId] = useState("");
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [candidateSearch, setCandidateSearch] = useState("");
  const [scoreFilter, setScoreFilter] = useState<"all" | "high" | "medium" | "low">("all");

  const refreshCandidates = useCallback(async () => {
    if (!companyVerified) return;
    setRefreshing(true);
    try { setCandidates(await getCompanyCandidates(companyIdentifier.trim())); }
    catch (e) { setError(e instanceof Error ? e.message : "Could not load candidate results."); }
    finally { setRefreshing(false); }
  }, [companyVerified, companyIdentifier]);

  useEffect(() => {
    if (!companyVerified) return;
    void refreshCandidates();
    const pollId = window.setInterval(() => { void refreshCandidates(); }, 10000);
    return () => window.clearInterval(pollId);
  }, [companyVerified, refreshCandidates]);

  const sortedCandidates = useMemo(
    () => [...candidates].sort((a, b) => b.score - a.score),
    [candidates],
  );

  const filteredCandidates = useMemo(() => {
    const query = candidateSearch.trim().toLowerCase();
    return sortedCandidates.filter(candidate => {
      const matchesSearch =
        !query ||
        candidate.candidate_name.toLowerCase().includes(query) ||
        candidate.job_title.toLowerCase().includes(query);
      const matchesScore =
        scoreFilter === "all" ||
        (scoreFilter === "high" && candidate.score >= 70) ||
        (scoreFilter === "medium" && candidate.score >= 40 && candidate.score < 70) ||
        (scoreFilter === "low" && candidate.score < 40);
      return matchesSearch && matchesScore;
    });
  }, [sortedCandidates, candidateSearch, scoreFilter]);

  const averageScore = candidates.length
    ? candidates.reduce((total, candidate) => total + candidate.score, 0) / candidates.length
    : 0;
  const highestScore = candidates.length
    ? Math.max(...candidates.map(candidate => candidate.score))
    : 0;
  const latestCandidates = [...sortedCandidates].sort(
    (a, b) => new Date(b.completed_at).getTime() - new Date(a.completed_at).getTime(),
  ).slice(0, 3);

  const startOver = () => {
    setRole(null); setCompanyFile(null); setCandidateCode("");
    setCandidateInvitationCode(""); setInvitationCode(""); setInvitation(null);
    setCompanyIdentifier(""); setCompanyVerified(false); setCandidates([]);
    setCandidateSearch(""); setScoreFilter("all");
    setError(""); setCopied(false);
  };

  const verifyCompany = async () => {
    setBusy(true); setError("");
    try {
      await verifyCompanyIdentifier(companyIdentifier.trim());
      setCompanyVerified(true);
    } catch (e) { setError(e instanceof Error ? e.message : "Company verification failed."); }
    finally { setBusy(false); }
  };

  const createCompanyInvite = async () => {
    if (!companyFile) { setError("Please select a PDF or DOCX job description."); return; }
    setBusy(true); setError("");
    try {
      const parsed = await uploadJobDescription(companyFile);
      const result = await createInvitation({
        job_title: parsed.job_description.analysis.job_title || "Open position",
        job_description: parsed.job_description.extracted_text,
        job_analysis: parsed.job_description.analysis,
        filename: parsed.job_description.filename,
        interview_config: { question_count: questionCount, technical_level: technicalLevel, weights },
      }, companyIdentifier.trim());
      setInvitationCode(result.code);
      setCompanyFile(null);
      await refreshCandidates();
    } catch (e) { setError(e instanceof Error ? e.message : "Could not create the invitation. Please try again."); }
    finally { setBusy(false); }
  };

  const joinWithCode = async () => {
    if (!candidateCode.trim()) { setError("Enter the invitation code shared by the company."); return; }
    setBusy(true); setError("");
    try {
      const result = await verifyInvitation(candidateCode.trim());
      setInvitation(result.invitation);
      setCandidateInvitationCode(result.code);
    } catch (e) { setError(e instanceof Error ? e.message : "The invitation code could not be verified."); }
    finally { setBusy(false); }
  };

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(invitationCode);
      setCopied(true);
    } catch {
      setError("Could not copy the invitation code. Please select and copy it manually.");
    }
  };

  const downloadReport = async (candidate: CompanyCandidate) => {
    setDownloadingId(candidate.session_id); setError("");
    try { await downloadCompanyCandidateReport(candidate.session_id, companyIdentifier.trim()); }
    catch (e) { setError(e instanceof Error ? e.message : "Could not download the report."); }
    finally { setDownloadingId(""); }
  };

  if (invitation && role === "candidate") {
    return <div className="min-h-screen bg-[#f7f8fc]">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/90 backdrop-blur"><div className="mx-auto flex max-w-5xl items-center justify-between px-5 py-4">
        <div className="flex items-center gap-3"><div className="rounded-xl bg-blue-600 p-2.5 text-white"><Bot size={22}/></div><div><h1 className="font-bold text-slate-900">VeriSkill AI</h1><p className="text-xs text-slate-500">Candidate interview workspace</p></div></div>
        <button onClick={startOver} className="text-xs font-semibold text-slate-500 hover:text-blue-700">Exit session</button>
      </div></header>
      <div className="mx-auto max-w-5xl px-4 py-6 md:px-8">
        <div className="mb-6 flex items-start gap-3"><div className="rounded-full bg-blue-100 p-2 text-blue-700"><Bot size={20}/></div><ChatBubble muted><strong>Welcome to your interview!</strong><br/>Your invitation has been verified for <strong>{invitation.job_title}</strong>. Please upload your resume below. I’ll compare it with the role requirements and ask you to confirm your skill proficiency before the interview.</ChatBubble></div>
        <VoiceInterviewPage initialJobDescription={invitation} invitationCode={candidateInvitationCode}/>
      </div>
    </div>;
  }

  return <main className="min-h-screen bg-[#f7f8fc] px-4 py-8 md:py-10">
    <div className="mx-auto flex min-h-[78vh] max-w-6xl flex-col">
      <header className="mb-10 flex items-center justify-center gap-3"><div className="rounded-2xl bg-blue-600 p-3 text-white shadow-lg shadow-blue-200"><Bot size={28}/></div><div><h1 className="text-2xl font-bold tracking-tight text-slate-900">VeriSkill</h1><p className="text-[10px] font-semibold tracking-[.18em] text-slate-400">VERIFY SKILLS. DISCOVER POTENTIAL.</p></div></header>
      <div className="flex flex-1 flex-col gap-6">
        {!role && <>
          <div className="flex items-start justify-center gap-3"><div className="mt-1 rounded-full bg-blue-100 p-2 text-blue-700"><Bot size={20}/></div><ChatBubble muted><strong>Hello! Welcome to VeriSkill.</strong><br/>I’m your AI recruitment assistant. Are you here on behalf of a company, or are you a candidate joining an interview?</ChatBubble></div>
          <div className="ml-12 grid gap-3 sm:grid-cols-2">
            <button onClick={() => {setRole("company"); setError("");}} className="group rounded-2xl border border-slate-200 bg-white p-6 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-blue-300 hover:shadow-md"><div className="mb-4 inline-flex rounded-xl bg-blue-50 p-3 text-blue-700"><Building2 size={25}/></div><h2 className="font-semibold text-slate-900">I’m a company</h2><p className="mt-1 text-sm leading-5 text-slate-500">Create an interview opportunity and review candidate performance.</p><span className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-blue-700">Continue <ArrowRight size={15}/></span></button>
            <button onClick={() => {setRole("candidate"); setError("");}} className="group rounded-2xl border border-slate-200 bg-white p-6 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-blue-300 hover:shadow-md"><div className="mb-4 inline-flex rounded-xl bg-indigo-50 p-3 text-indigo-700"><UserRound size={25}/></div><h2 className="font-semibold text-slate-900">I’m a candidate</h2><p className="mt-1 text-sm leading-5 text-slate-500">Enter your company invitation code to join an interview.</p><span className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-blue-700">Continue <ArrowRight size={15}/></span></button>
          </div>
        </>}

        {!role && <div className="mx-auto mt-2 w-full max-w-4xl space-y-5">
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <div className="text-center"><h2 className="text-lg font-bold tracking-tight text-slate-900">How VeriSkill works</h2><p className="mt-1 text-sm text-slate-500">An AI-assisted recruitment assessment workflow</p></div>
            <div className="mt-6 grid gap-5 sm:grid-cols-2">
              <div className="flex items-start gap-3"><div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700"><FileText size={21}/></div><div><h3 className="text-sm font-semibold text-slate-900">01. Job analysis</h3><p className="mt-1 text-sm leading-5 text-slate-500">Companies upload a job description and receive a unique invitation code to share with candidates.</p></div></div>
              <div className="flex items-start gap-3"><div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-700"><UserCheck size={21}/></div><div><h3 className="text-sm font-semibold text-slate-900">02. Resume matching</h3><p className="mt-1 text-sm leading-5 text-slate-500">Candidate resumes are analysed and relevant skills are compared with the role requirements.</p></div></div>
              <div className="flex items-start gap-3"><div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-violet-700"><MessagesSquare size={21}/></div><div><h3 className="text-sm font-semibold text-slate-900">03. Four-round AI interview</h3><p className="mt-1 text-sm leading-5 text-slate-500">Candidates complete structured rounds covering experience, technical knowledge, projects and real-world scenarios.</p></div></div>
              <div className="flex items-start gap-3"><div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700"><ChartNoAxesCombined size={21}/></div><div><h3 className="text-sm font-semibold text-slate-900">04. Evaluation and reporting</h3><p className="mt-1 text-sm leading-5 text-slate-500">The system prepares an assessment with scores, evidence-based feedback and a report for the company.</p></div></div>
            </div>
          </section>
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <div className="flex items-start gap-3"><div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700"><BrainCircuit size={22}/></div><div className="min-w-0"><h2 className="text-base font-bold text-slate-900">About VeriSkill AI</h2><p className="mt-1 text-sm leading-6 text-slate-600">VeriSkill is an AI-powered recruitment assessment platform that helps companies review candidates through resume analysis, skill-based assessments and structured interviews. It is designed to make the initial assessment process more organised, consistent and evidence-based.</p></div></div>
            <div className="mt-4 rounded-xl bg-slate-50 p-4"><div className="flex items-center gap-2 text-sm font-semibold text-slate-800"><ShieldCheck size={16} className="text-emerald-600"/> Candidate privacy and transparency</div><p className="mt-2 text-sm leading-5 text-slate-600">Candidates receive confirmation after submitting an interview. Scores, evaluation feedback and detailed assessment reports are provided to the company for review and are not displayed in the candidate completion screen. AI-generated assessments are intended to support human decision-making, not replace it.</p></div>
          </section>
        </div>}

        {role === "company" && <div className="mx-auto w-full max-w-6xl space-y-5">
          {!companyVerified ? <>
            <div className="grid items-stretch gap-5 md:grid-cols-[1.05fr_0.95fr]">
              <section className="relative overflow-hidden rounded-3xl border border-blue-100 bg-gradient-to-br from-blue-50 via-white to-indigo-50 p-6 shadow-sm sm:p-8">
                <div className="absolute -right-12 -top-12 h-40 w-40 rounded-full bg-blue-100/70 blur-2xl" />
                <div className="relative">
                  <div className="inline-flex items-center gap-2 rounded-full border border-blue-100 bg-white/80 px-3 py-1.5 text-xs font-semibold text-blue-700"><ShieldCheck size={14}/> COMPANY WORKSPACE</div>
                  <h2 className="mt-5 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">Manage your recruitment with confidence.</h2>
                  <p className="mt-3 max-w-md text-sm leading-6 text-slate-600">Access your VeriSkill company workspace to create interview opportunities and review structured candidate assessments in one place.</p>
                  <div className="mt-7 space-y-4">
                    <div className="flex items-start gap-3"><div className="rounded-xl bg-white p-2.5 text-blue-700 shadow-sm"><FileUp size={18}/></div><div><h3 className="text-sm font-semibold text-slate-800">Create opportunities</h3><p className="mt-1 text-xs leading-5 text-slate-500">Upload a job description and generate a unique invitation code.</p></div></div>
                    <div className="flex items-start gap-3"><div className="rounded-xl bg-white p-2.5 text-indigo-700 shadow-sm"><Trophy size={18}/></div><div><h3 className="text-sm font-semibold text-slate-800">Review candidate performance</h3><p className="mt-1 text-xs leading-5 text-slate-500">Compare completed interviews, scores and candidate rankings.</p></div></div>
                    <div className="flex items-start gap-3"><div className="rounded-xl bg-white p-2.5 text-emerald-700 shadow-sm"><Download size={18}/></div><div><h3 className="text-sm font-semibold text-slate-800">Access assessment reports</h3><p className="mt-1 text-xs leading-5 text-slate-500">View and download individual candidate reports for review.</p></div></div>
                  </div>
                </div>
              </section>
              <section className="flex flex-col justify-center rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
                <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 text-blue-700"><LockKeyhole size={23}/></div>
                <p className="text-xs font-semibold uppercase tracking-[.16em] text-blue-700">Secure access</p><h2 className="mt-2 text-xl font-bold tracking-tight text-slate-900">Welcome, company</h2><p className="mt-2 text-sm leading-6 text-slate-500">Enter your company identifier to continue to the recruitment dashboard.</p>
                <label className="mb-2 mt-6 block text-sm font-semibold text-slate-800" htmlFor="company-identifier">Company identifier</label>
                <input id="company-identifier" value={companyIdentifier} onChange={e => setCompanyIdentifier(e.target.value)} onKeyDown={e => {if(e.key === "Enter") void verifyCompany();}} type="password" inputMode="numeric" autoComplete="off" placeholder="Enter your unique identifier" className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3.5 text-sm outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-100"/>
                <button onClick={verifyCompany} disabled={!companyIdentifier.trim() || busy} className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3.5 text-sm font-semibold text-white shadow-sm shadow-blue-200 transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50">{busy ? <Loader2 className="animate-spin" size={17}/> : <LockKeyhole size={17}/>} {busy ? "Verifying access..." : "Verify company access"}</button>
                <div className="mt-5 flex items-start gap-2 rounded-xl bg-slate-50 p-3 text-xs leading-5 text-slate-500"><ShieldCheck size={15} className="mt-0.5 shrink-0 text-emerald-600"/><span>Your company workspace is restricted to authorised users. Candidate assessment results are available within the company dashboard.</span></div>
              </section>
            </div>
          </> : <>
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-emerald-700"><CheckCircle2 size={16}/> Company access verified</div>
                <h2 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">Recruitment dashboard</h2>
                <p className="mt-1 text-sm text-slate-500">Monitor completed assessments, compare candidate performance and manage interview opportunities.</p>
              </div>
              <div className="flex items-center gap-2">
                <span className="hidden items-center gap-1.5 rounded-full bg-white px-3 py-2 text-xs text-slate-500 shadow-sm ring-1 ring-slate-200 sm:inline-flex"><Activity size={13} className="text-emerald-600"/> Live results</span>
                <button onClick={startOver} className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-semibold text-slate-600 shadow-sm hover:bg-slate-50"><LogOut size={15}/> Exit</button>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <StatCard label="Completed interviews" value={String(candidates.length)} helper="Submitted candidate assessments" icon={Users} tone="blue"/>
              <StatCard label="Average score" value={`${averageScore.toFixed(1)}/100`} helper="Across completed interviews" icon={ChartNoAxesCombined} tone="violet"/>
              <StatCard label="Highest score" value={`${highestScore.toFixed(1)}/100`} helper="Top completed assessment" icon={Trophy} tone="amber"/>
              <StatCard label="Reports available" value={String(candidates.length)} helper="Individual reports ready to download" icon={FileText} tone="emerald"/>
            </div>

            <div className="grid items-start gap-5 xl:grid-cols-[minmax(290px,0.78fr)_minmax(0,1.7fr)]">
              <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                <div className="border-b border-slate-100 bg-gradient-to-r from-blue-50 to-white p-5">
                  <div className="flex items-center gap-2"><div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-100 text-blue-700"><BriefcaseBusiness size={18}/></div><div><h3 className="font-bold text-slate-900">Create interview opportunity</h3><p className="mt-0.5 text-xs text-slate-500">Start a new candidate assessment</p></div></div>
                </div>
                <div className="p-5">
                  <p className="text-sm leading-5 text-slate-500">Upload the role description, configure the interview length, difficulty and competency weightage, then create an invitation code.</p>
                  <label className="mb-2 mt-5 block text-sm font-semibold text-slate-800" htmlFor="job-description">Job description</label>
                  <label htmlFor="job-description" className="group flex cursor-pointer flex-col items-center rounded-xl border-2 border-dashed border-slate-200 bg-slate-50/70 px-4 py-6 text-center transition hover:border-blue-300 hover:bg-blue-50/50">
                    <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-white text-blue-700 shadow-sm"><FileUp size={21}/></span>
                    <span className="mt-3 text-sm font-semibold text-slate-700">{companyFile ? companyFile.name : "Choose a job description file"}</span>
                    <span className="mt-1 text-xs text-slate-400">PDF or DOCX · Select a file from your device</span>
                    <input id="job-description" type="file" accept=".pdf,.docx" onChange={e => setCompanyFile(e.target.files?.[0] || null)} className="sr-only"/>
                  </label>
                  <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-4">
                    <h4 className="text-sm font-bold text-slate-900">Interview configuration</h4>
                    <p className="mt-1 text-xs text-slate-500">Choose the interview length and assessment emphasis for every candidate using this invitation.</p>
                    <label className="mb-2 mt-4 block text-xs font-semibold text-slate-700">Number of questions</label>
                    <div className="grid grid-cols-3 gap-2">{([10,12,15,20,25,30] as const).map(n => <button key={n} type="button" onClick={() => setQuestionCount(n)} className={`rounded-lg border px-3 py-2 text-sm font-bold ${questionCount===n ? "border-blue-600 bg-blue-600 text-white" : "border-slate-200 bg-white text-slate-700 hover:border-blue-300"}`}>{n}</button>)}</div>
                    <label className="mb-2 mt-4 block text-xs font-semibold text-slate-700" htmlFor="technical-level">Technical difficulty</label>
                    <select id="technical-level" value={technicalLevel} onChange={e => setTechnicalLevel(e.target.value as InterviewConfig["technical_level"])} className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 outline-none focus:border-blue-400"><option value="Beginner">Beginner</option><option value="Intermediate">Intermediate</option><option value="Advanced">Advanced</option></select>
                    <div className="mt-4 flex items-center justify-between"><span className="text-xs font-semibold text-slate-700">Assessment weightage</span><span className={`text-xs font-bold ${Object.values(weights).reduce((a,b)=>a+b,0)===100 ? "text-emerald-700" : "text-rose-600"}`}>{Object.values(weights).reduce((a,b)=>a+b,0)}% / 100%</span></div>
                    <p className="mt-1 text-[11px] text-slate-500">Set the importance of each competency. Total must equal 100%.</p>
                    {([ ["technical","Technical questions"], ["coding","Coding & problem solving"], ["project","Project explanation"], ["case_study","Case study"] ] as const).map(([key,label]) => <div key={key} className="mt-3"><div className="mb-1 flex justify-between text-xs"><label className="font-medium text-slate-700" htmlFor={`weight-${key}`}>{label}</label><span className="font-bold text-slate-800">{weights[key]}%</span></div><input id={`weight-${key}`} type="range" min="0" max="100" step="5" value={weights[key]} onChange={e => setWeights(old => ({...old,[key]:Number(e.target.value)}))} className="w-full accent-blue-600"/></div>)}
                    <p className="mt-3 text-[11px] leading-4 text-slate-500">The introductory question is a short, unscored warm-up. Remaining questions are distributed across these four weighted competencies.</p>
                  </div>
                  <button onClick={createCompanyInvite} disabled={!companyFile || busy || Object.values(weights).reduce((a,b)=>a+b,0)!==100} className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white shadow-sm shadow-blue-200 transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50">{busy ? <Loader2 className="animate-spin" size={17}/> : <Sparkles size={17}/>} {busy ? "Analyzing job description..." : "Analyze and create invitation"}</button>
                  {invitationCode && <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
                    <div className="flex items-center gap-2 text-sm font-semibold text-emerald-800"><CheckCircle2 size={17}/> Invitation created</div>
                    <p className="mt-2 text-xs leading-5 text-emerald-800">Share this code with candidates applying for this opportunity.</p>
                    <div className="mt-3 flex items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-white p-2.5"><span className="break-all font-bold tracking-widest text-slate-900">{invitationCode}</span><button onClick={copyCode} className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-700"><Copy size={13}/>{copied ? "Copied" : "Copy code"}</button></div>
                  </div>}
                  <div className="mt-5 rounded-xl bg-slate-50 p-3">
                    <div className="flex items-center gap-2 text-xs font-semibold text-slate-700"><ShieldCheck size={15} className="text-emerald-600"/> What happens next?</div>
                    <p className="mt-1.5 text-xs leading-5 text-slate-500">Candidates use the invitation code to upload their resume, complete skill matching and attend the structured AI interview. Their completed results appear in the leaderboard.</p>
                  </div>
                </div>
              </section>

              <section className="min-w-0 rounded-2xl border border-slate-200 bg-white shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-5">
                  <div><div className="flex items-center gap-2"><div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-amber-600"><Trophy size={18}/></div><h3 className="font-bold text-slate-900">Candidate leaderboard</h3></div><p className="mt-1 text-xs text-slate-500">Ranked by completed interview score, highest first.</p></div>
                  <button onClick={() => void refreshCandidates()} disabled={refreshing} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 disabled:opacity-50"><RefreshCw size={14} className={refreshing ? "animate-spin" : ""}/> {refreshing ? "Refreshing" : "Refresh"}</button>
                </div>
                <div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row">
                  <div className="relative min-w-0 flex-1"><Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"/><input value={candidateSearch} onChange={e => setCandidateSearch(e.target.value)} placeholder="Search candidate or role..." className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-3 text-xs outline-none transition focus:border-blue-400 focus:bg-white focus:ring-2 focus:ring-blue-100"/></div>
                  <div className="relative sm:w-44"><Filter size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"/><select value={scoreFilter} onChange={e => setScoreFilter(e.target.value as typeof scoreFilter)} className="w-full appearance-none rounded-lg border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-3 text-xs text-slate-600 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100"><option value="all">All score ranges</option><option value="high">High · 70–100</option><option value="medium">Medium · 40–69</option><option value="low">Below 40</option></select></div>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[720px] text-left text-sm">
                    <thead className="bg-slate-50 text-[10px] uppercase tracking-wide text-slate-500"><tr><th className="px-4 py-3">Rank</th><th className="px-4 py-3">Candidate</th><th className="px-4 py-3">Interview date</th><th className="px-4 py-3">Role</th><th className="px-4 py-3">Score</th><th className="px-4 py-3 text-right">Report</th></tr></thead>
                    <tbody>
                      {filteredCandidates.map((candidate, index) => {
                        const rank = index + 1;
                        const scoreTone = candidate.score >= 70 ? "bg-emerald-100 text-emerald-700" : candidate.score >= 40 ? "bg-amber-100 text-amber-700" : "bg-slate-100 text-slate-600";
                        return <tr key={candidate.session_id} className="border-b border-slate-100 last:border-0 transition hover:bg-slate-50/70">
                          <td className="px-4 py-3"><span className={`inline-flex h-7 min-w-7 items-center justify-center rounded-full px-2 text-xs font-bold ${rank === 1 ? "bg-amber-100 text-amber-700" : "bg-slate-100 text-slate-600"}`}>{rank}</span></td>
                          <td className="px-4 py-3"><div className="font-semibold text-slate-800">{candidate.candidate_name}</div><div className="mt-0.5 text-[10px] text-slate-400">Completed assessment</div></td>
                          <td className="px-4 py-3 text-xs text-slate-500"><span className="inline-flex items-center gap-1.5"><CalendarDays size={13}/>{formatDate(candidate.completed_at)}</span></td>
                          <td className="px-4 py-3 text-xs text-slate-600">{candidate.job_title}</td>
                          <td className="px-4 py-3"><span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-bold tabular-nums ${scoreTone}`}>{candidate.score.toFixed(1)}/100</span></td>
                          <td className="px-4 py-3 text-right"><button onClick={() => void downloadReport(candidate)} disabled={downloadingId === candidate.session_id} className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-blue-700 disabled:opacity-50">{downloadingId === candidate.session_id ? <Loader2 size={13} className="animate-spin"/> : <Download size={13}/>} Download</button></td>
                        </tr>;
                      })}
                      {filteredCandidates.length === 0 && <tr><td colSpan={6} className="px-4 py-12 text-center"><div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-slate-100 text-slate-400"><Users size={20}/></div><p className="mt-3 text-sm font-semibold text-slate-700">{candidates.length ? "No matching candidates" : "No completed interviews yet"}</p><p className="mt-1 text-xs text-slate-400">{candidates.length ? "Try changing your search or score filter." : "Completed candidate assessments linked to your invitations will appear here automatically."}</p></td></tr>}
                    </tbody>
                  </table>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 px-4 py-3"><p className="text-[11px] text-slate-400">Showing {filteredCandidates.length} of {candidates.length} completed assessments</p><p className="inline-flex items-center gap-1.5 text-[11px] text-slate-400"><Activity size={12} className="text-emerald-600"/> Auto-refreshes every 10 seconds</p></div>
              </section>
            </div>

            <div className="grid gap-5 lg:grid-cols-[1.15fr_0.85fr]">
              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex items-center justify-between gap-3"><div><div className="flex items-center gap-2"><Activity size={18} className="text-blue-600"/><h3 className="font-bold text-slate-900">Recent assessment activity</h3></div><p className="mt-1 text-xs text-slate-500">Latest completed candidate interviews.</p></div><Clock3 size={17} className="text-slate-300"/></div>
                {latestCandidates.length ? <div className="mt-4 divide-y divide-slate-100">{latestCandidates.map(candidate => <div key={candidate.session_id} className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"><div className="min-w-0"><p className="truncate text-sm font-semibold text-slate-800">{candidate.candidate_name}</p><p className="mt-0.5 text-xs text-slate-400">{candidate.job_title} · {formatShortDate(candidate.completed_at)}</p></div><span className="shrink-0 rounded-full bg-blue-50 px-2.5 py-1 text-xs font-bold text-blue-700">{candidate.score.toFixed(1)}/100</span></div>)}</div> : <div className="mt-4 rounded-xl bg-slate-50 px-4 py-6 text-center text-xs text-slate-400">Candidate activity will appear here after interviews are completed.</div>}
              </section>
              <section className="rounded-2xl border border-blue-100 bg-gradient-to-br from-blue-50 via-white to-indigo-50 p-5 shadow-sm">
                <div className="flex items-center gap-2"><div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white text-blue-700 shadow-sm"><BrainCircuit size={18}/></div><h3 className="font-bold text-slate-900">How candidate assessment works</h3></div>
                <div className="mt-4 space-y-3">
                  <div className="flex items-start gap-2.5"><span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-blue-100 text-[10px] font-bold text-blue-700">1</span><p className="text-xs leading-5 text-slate-600"><strong className="text-slate-800">Resume analysis:</strong> Candidate experience and skills are compared with the uploaded job description.</p></div>
                  <div className="flex items-start gap-2.5"><span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-blue-100 text-[10px] font-bold text-blue-700">2</span><p className="text-xs leading-5 text-slate-600"><strong className="text-slate-800">Structured interview:</strong> Candidates complete four rounds of role-related questions.</p></div>
                  <div className="flex items-start gap-2.5"><span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-blue-100 text-[10px] font-bold text-blue-700">3</span><p className="text-xs leading-5 text-slate-600"><strong className="text-slate-800">Evaluation and report:</strong> The completed assessment is scored and made available to the company as a downloadable report.</p></div>
                </div>
                <p className="mt-4 border-t border-blue-100 pt-3 text-[11px] leading-5 text-slate-500">Use AI-generated scores as decision-support information alongside human review and the wider recruitment process.</p>
              </section>
            </div>
          </>}
        </div>}

        {role === "candidate" && <div className="mx-auto w-full max-w-5xl space-y-5">
          <section className="relative overflow-hidden rounded-3xl border border-blue-100 bg-gradient-to-br from-blue-50 via-white to-indigo-50 p-6 shadow-sm sm:p-8">
            <div className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-blue-100/70 blur-3xl" />
            <div className="relative grid gap-6 md:grid-cols-[1.15fr_0.85fr] md:items-center">
              <div>
                <div className="inline-flex items-center gap-2 rounded-full border border-blue-100 bg-white/80 px-3 py-1.5 text-xs font-semibold text-blue-700">
                  <ShieldCheck size={14}/> CANDIDATE ASSESSMENT
                </div>
                <h2 className="mt-5 max-w-xl text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
                  Take the next step in your career with confidence.
                </h2>
                <p className="mt-3 max-w-xl text-sm leading-6 text-slate-600">
                  Enter the invitation code shared by the company to access the role-specific assessment. Once verified, you can upload your resume and continue through the assessment process.
                </p>
                <div className="mt-5 flex flex-wrap gap-2 text-xs font-medium text-slate-600">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-white/90 px-3 py-2 ring-1 ring-slate-200"><LockKeyhole size={13} className="text-emerald-600"/> Secure invitation access</span>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-white/90 px-3 py-2 ring-1 ring-slate-200"><Clock3 size={13} className="text-blue-600"/> Complete at your own pace</span>
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-blue-700"><LockKeyhole size={21}/></div>
                <p className="mt-4 text-xs font-semibold uppercase tracking-[.16em] text-blue-700">Invitation verification</p>
                <h3 className="mt-1 text-lg font-bold text-slate-900">Welcome to VeriSkill</h3>
                <p className="mt-2 text-sm leading-5 text-slate-500">Enter the unique code provided by the hiring company. Check the code carefully before continuing.</p>
                <label className="mb-2 mt-5 block text-sm font-semibold text-slate-800" htmlFor="candidate-invitation-code">Company invitation code</label>
                <input
                  id="candidate-invitation-code"
                  value={candidateCode}
                  onChange={e => setCandidateCode(e.target.value.toUpperCase())}
                  onKeyDown={e => { if (e.key === "Enter") void joinWithCode(); }}
                  autoComplete="off"
                  placeholder="e.g. VS-A1B2C3"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3.5 text-sm uppercase tracking-wider outline-none transition placeholder:normal-case placeholder:tracking-normal placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-100"
                />
                <button onClick={joinWithCode} disabled={!candidateCode.trim() || busy} className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3.5 text-sm font-semibold text-white shadow-sm shadow-blue-200 transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50">
                  {busy ? <Loader2 className="animate-spin" size={17}/> : <ShieldCheck size={17}/>}
                  {busy ? "Verifying invitation..." : "Verify invitation code"}
                </button>
                <p className="mt-3 text-center text-xs text-slate-400">Your code is used to link your assessment to the correct role.</p>
              </div>
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <div className="text-center">
              <h3 className="text-lg font-bold tracking-tight text-slate-900">What to expect</h3>
              <p className="mt-1 text-sm text-slate-500">A clear, structured process from invitation to interview completion.</p>
            </div>
            <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700"><ShieldCheck size={19}/></div>
                <div><p className="text-xs font-bold text-slate-400">STEP 01</p><h4 className="mt-1 text-sm font-semibold text-slate-900">Verify invitation</h4><p className="mt-1 text-xs leading-5 text-slate-500">Use the unique code supplied by the company.</p></div>
              </div>
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-700"><FileText size={19}/></div>
                <div><p className="text-xs font-bold text-slate-400">STEP 02</p><h4 className="mt-1 text-sm font-semibold text-slate-900">Upload your resume</h4><p className="mt-1 text-xs leading-5 text-slate-500">Your experience and skills are reviewed against the role.</p></div>
              </div>
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-violet-700"><UserCheck size={19}/></div>
                <div><p className="text-xs font-bold text-slate-400">STEP 03</p><h4 className="mt-1 text-sm font-semibold text-slate-900">Confirm your skills</h4><p className="mt-1 text-xs leading-5 text-slate-500">Review the extracted skills and indicate your proficiency.</p></div>
              </div>
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700"><MessagesSquare size={19}/></div>
                <div><p className="text-xs font-bold text-slate-400">STEP 04</p><h4 className="mt-1 text-sm font-semibold text-slate-900">Attend the interview</h4><p className="mt-1 text-xs leading-5 text-slate-500">Complete the structured, four-round AI interview.</p></div>
              </div>
            </div>
          </section>

          <section className="flex items-start gap-3 rounded-2xl border border-emerald-100 bg-emerald-50/70 p-4 sm:p-5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-emerald-700 shadow-sm"><ShieldCheck size={19}/></div>
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Your assessment and privacy</h3>
              <p className="mt-1 text-xs leading-5 text-slate-600">After you submit the interview, you will see a completion confirmation. Your assessment score, evaluation feedback and detailed report are shared with the hiring company through its company workspace, rather than shown on your completion screen. AI-generated assessments are intended to support human review.</p>
            </div>
          </section>
        </div>}

        {error && <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div>}
        {role && <button onClick={startOver} className="inline-flex items-center gap-2 self-start text-xs font-semibold text-slate-500 hover:text-slate-800"><ArrowLeft size={14}/> Back to role selection</button>}
      </div>
      <footer className="mt-12 flex items-center justify-center gap-2 text-xs text-slate-400"><MessageCircle size={14}/> Secure, evidence-based AI skills assessment</footer>
    </div>
  </main>;
}
