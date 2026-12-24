import { InterviewHint } from "./InterviewHint";
import { PracticePlan } from "./PracticePlan";
import { useEffect, useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowUpRight, FileText, MessageSquare, Target } from "lucide-react";
import type {
  CareerDashboard,
  InterviewSession,
  JobMatch,
  ResumeReport,
  ResumeVersion,
} from "@careerforge/types";
import { api, explain } from "./services/api";

const overviewKey = ["career-dashboard"];
const processingTimeout = { timeout: 45_000 };
const resumesKey = ["career-resumes"];
const interviewsKey = ["career-interviews"];
const matchesKey = ["career-matches"];
const interviewKey = (id: string) => ["career-interview", id];

function useDashboard() {
  return useQuery({
    queryKey: overviewKey,
    queryFn: async () =>
      (await api.get<CareerDashboard>("/career/dashboard")).data,
  });
}
function useResumes() {
  return useQuery({
    queryKey: resumesKey,
    queryFn: async () => (await api.get<ResumeVersion[]>("/resumes")).data,
    refetchInterval: (query) =>
      query.state.data?.some((resume) => resume.status === "pending")
        ? 1800
        : false,
  });
}
function ModeNote() {
  const { data, isError } = useDashboard();
  if (isError) return <p>The coaching mode could not be checked.</p>;
  if (!data) return null;
  return (
    <p className="career-note">
      {data.mode === "ai"
        ? "AI coaching is enabled. Analysis and practice requests send their relevant text to the configured AI provider."
        : "Practice mode uses local rules and guided questions. It gives actionable feedback without assessing technical correctness."}
    </p>
  );
}

export function CareerOverview() {
  const { data, isError } = useDashboard();
  return (
    <div className="career-overview">
      <h2>Career tools</h2>
      {isError && <p role="alert">Tool activity could not be loaded.</p>}
      <div className="career-grid">
        <Link to="/workspace/resumes">
          <FileText size={21} aria-hidden="true" />
          <strong>Resume Studio</strong>
          <span>
            {data
              ? data.resumes + " resume versions"
              : "Upload and analyze a resume"}
          </span>
          <ArrowUpRight size={16} aria-hidden="true" />
        </Link>
        <Link to="/workspace/matching">
          <Target size={21} aria-hidden="true" />
          <strong>Job Match</strong>
          <span>
            {data
              ? data.matches + " saved comparisons"
              : "Compare a resume to a role"}
          </span>
          <ArrowUpRight size={16} aria-hidden="true" />
        </Link>
        <Link to="/workspace/interviews">
          <MessageSquare size={21} aria-hidden="true" />
          <strong>Interview Lab</strong>
          <span>
            {data
              ? data.interviews + " completed interviews"
              : "Practice one question at a time"}
          </span>
          <ArrowUpRight size={16} aria-hidden="true" />
        </Link>
      </div>
      {data?.reports[0] && (
        <p className="career-note">
          Latest resume score estimate{" "}
          <strong>{data.reports[0].overall}/100</strong>
        </p>
      )}
      {data?.usage && (
        <p className="career-note">
          AI usage today <strong>{data.usage.calls} requests</strong> ·{" "}
          {data.usage.inputTokens + data.usage.outputTokens} tokens
        </p>
      )}
    </div>
  );
}

function ResumeOption({ resume }: { resume: ResumeVersion }) {
  return (
    <option value={resume._id}>
      {resume.filename} · v{resume.revision}
    </option>
  );
}

async function downloadReport(id: string) {
  const { data } = await api.get<Blob>("/resumes/" + id + "/export", {
    responseType: "blob",
  });
  const url = URL.createObjectURL(data);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = "careerforge-resume-analysis.pdf";
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function List({ items }: { items: string[] }) {
  if (!items.length) return null;
  return (
    <ul className="career-list">
      {items.map((item, index) => (
        <li key={index}>{item}</li>
      ))}
    </ul>
  );
}
function Assessment({ report }: { report: ResumeReport }) {
  return (
    <div className="assessment">
      <div className="score-head">
        <strong>
          {report.overall}
          <small>/100</small>
        </strong>
        <div>
          <h2>Estimated ATS compatibility</h2>
          <p>Employer screening systems may score it differently.</p>
        </div>
      </div>
      <div className="criteria">
        {report.criteria.map((item) => (
          <div key={item.label}>
            <strong>
              {item.label} · {item.score}/100
            </strong>
            <meter
              aria-label={item.label}
              min={0}
              max={100}
              value={item.score}
            />
            <p>{item.reason}</p>
          </div>
        ))}
      </div>
      {report.skills.length > 0 && (
        <>
          <h2>Recognized skills</h2>
          <ul className="skill-chips">
            {report.skills.map((skill) => (
              <li key={skill}>{skill}</li>
            ))}
          </ul>
        </>
      )}
      {!!report.details?.length && (
        <details>
          <summary>Extracted resume sections</summary>
          {(report.contact?.email || report.contact?.phone) && (
            <p>
              {[report.contact.email, report.contact.phone]
                .filter(Boolean)
                .join(" · ")}
            </p>
          )}
          {report.details.map((group) => (
            <div key={group.label}>
              <h2>{group.label}</h2>
              <List items={group.lines} />
            </div>
          ))}
        </details>
      )}
      {report.feedback.length > 0 && (
        <>
          <h2>{report.source === "ai" ? "AI feedback" : "Suggestions"}</h2>
          <List items={report.feedback} />
        </>
      )}
      {report.summary && (
        <>
          <h2>Draft summary</h2>
          <p>{report.summary}</p>
        </>
      )}
    </div>
  );
}

export function ResumeStudio() {
  const client = useQueryClient();
  const collection = useResumes();
  const resumes = collection.data ?? [];
  const [selected, setSelected] = useState("");
  const current =
    resumes.find((resume) => resume._id === selected) ?? resumes[0];
  const activeId = current?._id ?? "";
  const [comparison, setComparison] = useState("");
  const reports = useQuery({
    queryKey: ["resume-reports", activeId],
    enabled: current?.status === "ready",
    queryFn: async () =>
      (await api.get<ResumeReport[]>("/resumes/" + activeId + "/analyses"))
        .data,
  });
  const compare = useQuery({
    queryKey: ["resume-reports", comparison],
    enabled: !!comparison && comparison !== activeId,
    queryFn: async () =>
      (await api.get<ResumeReport[]>("/resumes/" + comparison + "/analyses"))
        .data,
  });
  const upload = useMutation({
    mutationFn: async (data: FormData) =>
      (
        await api.post<ResumeVersion>(
          "/resumes/upload",
          data,
          processingTimeout,
        )
      ).data,
    onSuccess: (resume) => {
      setSelected(resume._id);
      setComparison("");
      void client.invalidateQueries({ queryKey: resumesKey });
      void client.invalidateQueries({ queryKey: overviewKey });
    },
  });
  const analyze = useMutation({
    mutationFn: async (id: string) =>
      api.post("/resumes/" + id + "/analyze", undefined, processingTimeout),
    onSuccess: (_result, id) => {
      void client.invalidateQueries({ queryKey: ["resume-reports", id] });
      void client.invalidateQueries({ queryKey: overviewKey });
    },
  });
  const download = useMutation({ mutationFn: downloadReport });
  const remove = useMutation({
    mutationFn: async (id: string) => api.delete("/resumes/" + id),
    onSuccess: () => {
      setSelected("");
      setComparison("");
      void client.invalidateQueries({ queryKey: resumesKey });
      void client.invalidateQueries({ queryKey: overviewKey });
    },
  });
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const body = new FormData(form);
    if (!body.get("versionOf")) body.delete("versionOf");
    upload.mutate(body, { onSuccess: () => form.reset() });
  }
  const latest = reports.data?.[0],
    previous = compare.data?.[0];
  const error =
    collection.error ??
    upload.error ??
    analyze.error ??
    reports.error ??
    download.error ??
    remove.error ??
    compare.error;
  return (
    <>
      <section>
        <h1>Resume Studio</h1>
        <ModeNote />
        <form onSubmit={submit}>
          <label>
            Resume file
            <input name="file" type="file" accept=".pdf,.docx" required />
          </label>
          <p>PDF or DOCX, up to 4 MiB. Use a text-based file.</p>
          <label>
            Upload as
            <select name="versionOf">
              <option value="">New resume</option>
              {resumes.map((resume) => (
                <ResumeOption key={resume._id} resume={resume} />
              ))}
            </select>
          </label>
          <button disabled={upload.isPending}>
            {upload.isPending ? "Uploading…" : "Upload resume"}
          </button>
        </form>
        {collection.isPending && <p role="status">Loading resumes…</p>}
        {error && <p role="alert">{explain(error)}</p>}
      </section>
      {current && (
        <section>
          <h2>Saved versions</h2>
          <label className="career-field">
            Resume version
            <select
              value={activeId}
              onChange={(event) => {
                setSelected(event.target.value);
                setComparison("");
              }}
            >
              {resumes.map((resume) => (
                <ResumeOption key={resume._id} resume={resume} />
              ))}
            </select>
          </label>
          {current.status === "pending" && (
            <p role="status">Extracting your resume text…</p>
          )}
          {current.status === "failed" && <p role="alert">{current.failure}</p>}
          <div className="career-actions">
            {current.status === "ready" && (
              <button
                disabled={analyze.isPending}
                onClick={() => analyze.mutate(activeId)}
              >
                {analyze.isPending ? "Analyzing…" : "Analyze resume"}
              </button>
            )}
            {latest && (
              <button
                className="secondary"
                disabled={download.isPending}
                onClick={() => download.mutate(activeId)}
              >
                Download PDF report
              </button>
            )}
            <button
              className="secondary"
              disabled={remove.isPending}
              onClick={() => {
                if (
                  window.confirm(
                    "Delete this resume version and its reports and job matches?",
                  )
                )
                  remove.mutate(activeId);
              }}
            >
              Delete version
            </button>
          </div>
          {latest && <Assessment report={latest} />}
          {latest &&
            resumes.some(
              (item) =>
                item.family === current.family &&
                item._id !== activeId &&
                item.status === "ready",
            ) && (
              <label className="career-field">
                Compare with earlier or later version
                <select
                  value={comparison}
                  onChange={(event) => setComparison(event.target.value)}
                >
                  <option value="">Choose version</option>
                  {resumes
                    .filter(
                      (item) =>
                        item.family === current.family &&
                        item._id !== activeId &&
                        item.status === "ready",
                    )
                    .map((resume) => (
                      <ResumeOption key={resume._id} resume={resume} />
                    ))}
                </select>
              </label>
            )}
          {previous && (
            <p>
              Selected version <strong>{latest?.overall}/100</strong> · Compared
              version <strong>{previous.overall}/100</strong>
            </p>
          )}
          {comparison && compare.isSuccess && !previous && (
            <p>Analyze the other version to compare its score.</p>
          )}
          {(reports.data?.length ?? 0) > 1 && (
            <details>
              <summary>Analysis history</summary>
              <ul className="career-list">
                {reports.data?.map((item) => (
                  <li key={item._id}>
                    {new Date(item.createdAt).toLocaleString()} · {item.overall}
                    /100
                  </li>
                ))}
              </ul>
            </details>
          )}
        </section>
      )}
    </>
  );
}

export function JobMatching() {
  const client = useQueryClient();
  const {
    data: resumes,
    error: resumeError,
    isPending: resumesPending,
  } = useResumes();
  const ready = (resumes ?? []).filter((resume) => resume.status === "ready");
  const matches = useQuery({
    queryKey: matchesKey,
    queryFn: async () => (await api.get<JobMatch[]>("/jobs/matches")).data,
  });
  const [selected, setSelected] = useState("");
  const active =
    matches.data?.find((result) => result._id === selected) ??
    matches.data?.[0];
  const create = useMutation({
    mutationFn: async (data: Record<string, FormDataEntryValue>) =>
      (await api.post<JobMatch>("/jobs/match", data, processingTimeout)).data,
    onSuccess: (result) => {
      setSelected(result._id);
      client.setQueryData<JobMatch[]>(matchesKey, (old) => [
        result,
        ...(old ?? []),
      ]);
      void client.invalidateQueries({ queryKey: overviewKey });
    },
  });
  const remove = useMutation({
    mutationFn: (id: string) => api.delete("/jobs/matches/" + id),
    onSuccess: () => {
      setSelected("");
      void client.invalidateQueries({ queryKey: matchesKey });
      void client.invalidateQueries({ queryKey: overviewKey });
    },
  });
  const error = matches.error ?? create.error ?? remove.error ?? resumeError;
  return (
    <>
      <section>
        <h1>Job Match</h1>
        <ModeNote />
        {resumesPending ? (
          <p role="status">Loading resumes…</p>
        ) : ready.length ? (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              create.mutate(
                Object.fromEntries(new FormData(event.currentTarget)),
              );
            }}
          >
            <label>
              Resume
              <select name="resumeId" aria-label="Resume" required>
                <option value="">Choose a resume</option>
                {ready.map((resume) => (
                  <ResumeOption key={resume._id} resume={resume} />
                ))}
              </select>
            </label>
            <label>
              Job title
              <input name="title" required minLength={2} maxLength={120} />
            </label>
            <label>
              Job description
              <textarea
                name="description"
                rows={8}
                required
                minLength={40}
                maxLength={10000}
              />
            </label>
            <button disabled={create.isPending}>
              {create.isPending ? "Comparing…" : "Compare with resume"}
            </button>
          </form>
        ) : (
          <p>
            <Link to="/workspace/resumes">Upload a resume</Link> before running
            a comparison.
          </p>
        )}
        {error && <p role="alert">{explain(error)}</p>}
      </section>
      {active && (
        <section>
          <h2>Saved comparisons</h2>
          <label className="career-field">
            Comparison
            <select
              value={active._id}
              onChange={(event) => setSelected(event.target.value)}
            >
              {matches.data?.map((result) => (
                <option key={result._id} value={result._id}>
                  {result.title}
                </option>
              ))}
            </select>
          </label>
          <div className="score-head">
            <strong>
              {active.overall}
              <small>/100</small>
            </strong>
            <div>
              <h2>{active.title}</h2>
              <p>
                {active.similarityMethod === "semantic"
                  ? "Semantic similarity"
                  : "Text similarity"}{" "}
                {active.similarity}%. The score combines required skills,
                preferred skills and similarity.
              </p>
            </div>
          </div>
          {import.meta.env.VITE_CF_PLANS === "1" && (
            <PracticePlan key={active._id} id={active._id} />
          )}
          <div className="career-checks">
            {active.checks.map((check, index) => (
              <div key={index}>
                <strong>{check.skill}</strong>
                <small>
                  {check.priority === "required" ? "Required" : "Preferred"}
                </small>
                <p>
                  {check.evidence || "No matching evidence in this resume."}
                </p>
              </div>
            ))}
          </div>
          {active.checks.length === 0 && (
            <p>
              No known skills were found. The estimate uses similarity alone.
            </p>
          )}
          {active.requirements.length > 0 && (
            <>
              <h2>Experience and education requirements</h2>
              <List items={active.requirements} />
            </>
          )}
          {active.responsibilities.length > 0 && (
            <>
              <h2>Responsibilities</h2>
              <List items={active.responsibilities} />
            </>
          )}
          {active.recommendations.length > 0 && (
            <>
              <h2>Next steps</h2>
              <List items={active.recommendations} />
            </>
          )}
          {active.questions.length > 0 && (
            <>
              <h2>Practice questions</h2>
              <List items={active.questions} />
            </>
          )}
          <button
            className="secondary"
            disabled={remove.isPending}
            onClick={() => {
              if (window.confirm("Delete this saved comparison?"))
                remove.mutate(active._id);
            }}
          >
            Delete comparison
          </button>
        </section>
      )}
    </>
  );
}

function InterviewTimer({ start, finish }: { start: string; finish?: string }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (finish) return;
    const interval = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(interval);
  }, [finish]);
  const seconds = Math.max(
    0,
    Math.floor(
      ((finish ? Date.parse(finish) : now) - Date.parse(start)) / 1000,
    ),
  );
  return (
    <small>
      Elapsed {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}
    </small>
  );
}

export function InterviewLab() {
  const client = useQueryClient();
  const { data: resumes } = useResumes();
  const [params, setParams] = useSearchParams();
  const id = params.get("id") ?? "";
  const sessions = useQuery({
    queryKey: interviewsKey,
    queryFn: async () =>
      (await api.get<InterviewSession[]>("/interviews")).data,
  });
  const active = useQuery({
    queryKey: interviewKey(id),
    enabled: !!id,
    queryFn: async () =>
      (await api.get<InterviewSession>("/interviews/" + id)).data,
  });
  const current = active.data;
  const report = useQuery({
    queryKey: ["interview-report", id],
    enabled: !!current?.completedAt,
    queryFn: async () =>
      (
        await api.get<{ overall: number | null }>(
          "/interviews/" + id + "/report",
        )
      ).data,
  });
  function save(result: InterviewSession) {
    client.setQueryData(interviewKey(result._id), result);
    void client.invalidateQueries({ queryKey: interviewsKey });
    void client.invalidateQueries({ queryKey: overviewKey });
  }
  const start = useMutation({
    mutationFn: async (form: FormData) => {
      const { resumeId, total, ...values } = Object.fromEntries(form);
      return (
        await api.post<InterviewSession>(
          "/interviews/start",
          {
            ...values,
            total: Number(total),
            ...(resumeId ? { resumeId } : {}),
          },
          processingTimeout,
        )
      ).data;
    },
    onSuccess: (result) => {
      save(result);
      setParams({ id: result._id });
    },
  });
  const next = useMutation({
    mutationFn: async ({
      answer,
      position,
    }: {
      answer: FormDataEntryValue | null;
      position: number;
    }) =>
      (
        await api.post<InterviewSession>(
          "/interviews/" + id + "/answer",
          {
            answer,
            position,
          },
          processingTimeout,
        )
      ).data,
    onSuccess: save,
    onError: () => {
      void active.refetch();
    },
  });
  const finish = useMutation({
    mutationFn: async () =>
      (await api.post<InterviewSession>("/interviews/" + id + "/complete"))
        .data,
    onSuccess: save,
  });
  const error =
    active.error ??
    start.error ??
    next.error ??
    finish.error ??
    sessions.error ??
    report.error;
  return (
    <>
      <section>
        <h1>Interview Lab</h1>
        <ModeNote />
        {!id && (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              start.mutate(new FormData(event.currentTarget));
            }}
          >
            <label>
              Target role
              <input
                name="role"
                required
                minLength={2}
                maxLength={120}
                placeholder="e.g. Frontend engineer"
              />
            </label>
            <label>
              Interview category
              <select name="category">
                <option value="behavioral">Behavioral</option>
                <option value="technical">Technical</option>
                <option value="system-design">System design</option>
                <option value="coding">Coding discussion</option>
                <option value="hr">HR</option>
              </select>
            </label>
            <label>
              Difficulty
              <select name="level">
                <option value="entry">Entry level</option>
                <option value="mid">Mid level</option>
                <option value="senior">Senior</option>
              </select>
            </label>
            <label>
              Questions
              <select name="total">
                <option>3</option>
                <option>4</option>
                <option>5</option>
              </select>
            </label>
            <label>
              Resume context (optional)
              <select name="resumeId">
                <option value="">None</option>
                {resumes
                  ?.filter((resume) => resume.status === "ready")
                  .map((resume) => (
                    <ResumeOption key={resume._id} resume={resume} />
                  ))}
              </select>
            </label>
            <label>
              Job description or topic (optional)
              <textarea name="context" rows={4} maxLength={6500} />
            </label>
            <button disabled={start.isPending}>
              {start.isPending ? "Preparing interview…" : "Start interview"}
            </button>
          </form>
        )}
        {id && (
          <button
            className="secondary"
            onClick={() => {
              next.reset();
              finish.reset();
              setParams({});
            }}
          >
            New interview or history
          </button>
        )}
        {id && active.isPending && <p role="status">Loading interview…</p>}
        {error && <p role="alert">{explain(error)}</p>}
      </section>
      {current && !current.completedAt && (
        <section>
          <InterviewTimer start={current.createdAt} />
          <h2>
            {current.role} · Question {current.position + 1} of {current.total}
          </h2>
          <p className="interview-question">{current.question}</p>
          {import.meta.env.VITE_CF_HINTS === "1" && id && (
            <InterviewHint key={id + ":" + current.position} id={id} />
          )}
          <form
            key={current.position}
            onSubmit={(event) => {
              event.preventDefault();
              next.mutate({
                answer: new FormData(event.currentTarget).get("answer"),
                position: current.position,
              });
            }}
          >
            <label>
              Your answer
              <textarea
                name="answer"
                minLength={10}
                maxLength={4000}
                rows={7}
                required
              />
            </label>
            <div className="career-actions">
              <button disabled={next.isPending || finish.isPending}>
                {next.isPending ? "Evaluating…" : "Submit answer"}
              </button>
              {current.position > 0 && (
                <button
                  type="button"
                  className="secondary"
                  disabled={next.isPending || finish.isPending}
                  onClick={() => finish.mutate()}
                >
                  Finish early
                </button>
              )}
            </div>
          </form>
        </section>
      )}
      {current && current.turns.length > 0 && (
        <section>
          <h2>
            {current.completedAt ? "Interview report" : "Answer feedback"}
          </h2>
          {current.completedAt && (
            <InterviewTimer
              start={current.createdAt}
              finish={current.completedAt}
            />
          )}
          {current.completedAt && report.data?.overall != null && (
            <p>
              Overall practice score <strong>{report.data.overall}/100</strong>
            </p>
          )}
          <div className="interview-turns">
            {current.turns.map((turn, index) => (
              <details
                key={index}
                open={
                  current.completedAt !== undefined ||
                  index === current.turns.length - 1
                }
              >
                <summary>{turn.question}</summary>
                <p>{turn.answer}</p>
                <p>{turn.feedback}</p>
                <p>
                  {Object.entries(turn.scores)
                    .filter(([, value]) => typeof value === "number")
                    .map(([label, value]) => label + ": " + value + "/100")
                    .join(" · ")}
                </p>
                <p>
                  <strong>Example approach</strong> {turn.example}
                </p>
              </details>
            ))}
          </div>
        </section>
      )}
      {!id && !!sessions.data?.length && (
        <section>
          <h2>Interview history</h2>
          <ul className="career-list">
            {sessions.data.map((session) => (
              <li key={session._id}>
                <Link to={"?id=" + session._id}>
                  {session.role} ·{" "}
                  {session.completedAt ? "Report" : "Resume interview"}
                </Link>{" "}
                <small>
                  {new Date(session.createdAt).toLocaleDateString()}
                </small>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
