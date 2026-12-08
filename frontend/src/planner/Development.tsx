import { useId, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useOutletContext, useSearchParams } from "react-router-dom";
import type {
  CareerApplication,
  CommunicationDraft,
  LearningRoadmap,
  PlannerNotification,
  Profile,
  ResumeVersion,
  SkillAssessment,
} from "@careerforge/types";
import { api, explain } from "../services/api";
import {
  downloadFile,
  learningKey,
  outreachKey,
  plannerKey,
  remindersKey,
} from "./api";

const kinds = [
  ["cover-letter", "Cover letter"],
  ["application-email", "Application email"],
  ["recruiter-message", "Recruiter message"],
  ["connection-request", "Connection request"],
  ["referral-request", "Referral request"],
  ["whatsapp", "WhatsApp draft"],
  ["interview-follow-up", "Interview follow-up"],
  ["thank-you", "Thank-you note"],
  ["salary-negotiation", "Salary negotiation"],
  ["offer-acceptance", "Offer acceptance"],
  ["offer-rejection", "Offer rejection"],
  ["introduction", "Professional introduction"],
] as const;
type DraftRequest = {
  kind: string;
  tone: string;
  company?: string;
  role?: string;
  recipient?: string;
  details?: string;
  resumeId?: string;
  applicationId?: string;
};
const tones = [
  "professional",
  "formal",
  "friendly",
  "concise",
  "confident",
] as const;

function DraftEditor({ draft }: { draft: CommunicationDraft }) {
  const client = useQueryClient();
  const bodyLabelId = useId();
  const [subject, setSubject] = useState(draft.subject);
  const [body, setBody] = useState(draft.body);
  const [copy, setCopy] = useState("");
  const save = useMutation({
    mutationFn: (
      data: Partial<Pick<CommunicationDraft, "subject" | "body" | "favorite">>,
    ) => api.patch("/communications/" + draft._id, data),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: outreachKey });
    },
  });
  return (
    <>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          save.mutate({ subject, body });
        }}
      >
        <label>
          Subject
          <input
            value={subject}
            maxLength={150}
            onChange={(event) => setSubject(event.target.value)}
          />
        </label>
        <label>
          <span id={bodyLabelId}>Draft text</span>
          <textarea
            aria-labelledby={bodyLabelId}
            value={body}
            rows={11}
            maxLength={4500}
            required
            onChange={(event) => setBody(event.target.value)}
          />
        </label>
        <div className="career-actions">
          <button disabled={save.isPending}>Save edits</button>
          <button
            type="button"
            className="secondary"
            aria-pressed={draft.favorite}
            disabled={save.isPending}
            onClick={() => save.mutate({ favorite: !draft.favorite })}
          >
            {draft.favorite ? "Remove favorite" : "Favorite draft"}
          </button>
          <button
            type="button"
            className="secondary"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(
                  [subject, body].filter(Boolean).join("\n\n"),
                );
                setCopy("Copied.");
              } catch {
                setCopy(
                  "Clipboard is unavailable. Download the draft or select the text.",
                );
              }
            }}
          >
            Copy text
          </button>
          <button
            type="button"
            className="secondary"
            onClick={() =>
              downloadFile(
                new Blob([[subject, body].filter(Boolean).join("\n\n")], {
                  type: "text/plain",
                }),
                "careerforge-draft.txt",
              )
            }
          >
            Download text
          </button>
        </div>
      </form>
      {save.isSuccess && <p role="status">Draft saved.</p>}
      {copy && <p role="status">{copy}</p>}
      {save.error && <p role="alert">{explain(save.error)}</p>}
    </>
  );
}

export function Communications() {
  const [params] = useSearchParams();
  const applicationId = params.get("application") ?? "";
  const client = useQueryClient();
  const [selected, setSelected] = useState("");
  const [favorites, setFavorites] = useState(false);
  const history = useQuery({
    queryKey: outreachKey,
    queryFn: async () =>
      (await api.get<CommunicationDraft[]>("/communications/history")).data,
  });
  const resumes = useQuery({
    queryKey: ["career-resumes"],
    queryFn: async () => (await api.get<ResumeVersion[]>("/resumes")).data,
  });
  const application = useQuery({
    queryKey: ["applications", "detail", applicationId],
    enabled: !!applicationId,
    queryFn: async () =>
      (await api.get<CareerApplication>("/applications/" + applicationId)).data,
  });
  const drafts = (history.data ?? []).filter(
    (item) => !favorites || item.favorite,
  );
  const draft = drafts.find((item) => item._id === selected) ?? drafts[0];
  const create = useMutation({
    mutationFn: async (payload: DraftRequest) =>
      (
        await api.post<CommunicationDraft>(
          "/communications/generate",
          payload,
          { timeout: 40000 },
        )
      ).data,
    onSuccess: (result) => {
      setFavorites(false);
      setSelected(result._id);
      client.setQueryData<CommunicationDraft[]>(outreachKey, (old) => [
        result,
        ...(old ?? []),
      ]);
      void client.invalidateQueries({ queryKey: outreachKey });
    },
  });
  const remove = useMutation({
    mutationFn: (id: string) => api.delete("/communications/" + id),
    onSuccess: () => {
      setSelected("");
      void client.invalidateQueries({ queryKey: outreachKey });
    },
  });
  const error =
    create.error ?? remove.error ?? history.error ?? application.error;
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const payload = Object.fromEntries(
      [...form].filter(([, value]) => String(value).trim()),
    ) as DraftRequest;
    create.mutate({ ...payload, ...(applicationId ? { applicationId } : {}) });
  }
  return (
    <>
      <section>
        <h1>Communications</h1>
        <p>
          Prepare a private draft, review the wording, and copy it to your
          preferred channel.
        </p>
        {applicationId && application.isPending ? (
          <p role="status">Loading application…</p>
        ) : (
          <form
            onSubmit={submit}
            key={application.data?._id ?? "general"}
            className="planner-form"
          >
            <div className="planner-fields">
              <label>
                Message type
                <select
                  name="kind"
                  defaultValue={
                    applicationId ? "interview-follow-up" : "cover-letter"
                  }
                >
                  {kinds.map(([key, label]) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Tone
                <select name="tone">
                  {tones.map((tone) => (
                    <option key={tone} value={tone}>
                      {tone[0].toUpperCase() + tone.slice(1)}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Company
                <input
                  name="company"
                  maxLength={100}
                  defaultValue={application.data?.company}
                />
              </label>
              <label>
                Role
                <input
                  name="role"
                  maxLength={120}
                  defaultValue={application.data?.role}
                />
              </label>
              <label>
                Recipient
                <input
                  name="recipient"
                  maxLength={100}
                  defaultValue={application.data?.recruiter}
                />
              </label>
              <label>
                Resume context
                <select name="resumeId">
                  <option value="">None</option>
                  {resumes.data
                    ?.filter((resume) => resume.status === "ready")
                    .map((resume) => (
                      <option key={resume._id} value={resume._id}>
                        {resume.filename} · v{resume.revision}
                      </option>
                    ))}
                </select>
              </label>
            </div>
            <label>
              Details to include
              <textarea name="details" rows={5} maxLength={3500} />
            </label>
            <button disabled={create.isPending || application.isError}>
              {create.isPending ? "Preparing draft…" : "Generate draft"}
            </button>
          </form>
        )}
        {error && <p role="alert">{explain(error)}</p>}
      </section>
      <section>
        <div className="planner-title">
          <h2>Draft history</h2>
          <button
            className="secondary"
            aria-pressed={favorites}
            onClick={() => setFavorites(!favorites)}
          >
            {favorites ? "Show all" : "Show favorites"}
          </button>
        </div>
        {history.isPending && <p role="status">Loading drafts…</p>}
        {!drafts.length && !history.isPending && (
          <p>
            {favorites
              ? "No favorite drafts yet."
              : "Your saved drafts will appear here."}
          </p>
        )}
        {draft && (
          <>
            <label className="planner-wide">
              Saved draft
              <select
                value={draft._id}
                onChange={(event) => setSelected(event.target.value)}
              >
                {drafts.map((item) => (
                  <option key={item._id} value={item._id}>
                    {item.subject ||
                      kinds.find(([key]) => key === item.kind)?.[1] ||
                      "Untitled"}
                  </option>
                ))}
              </select>
            </label>
            <small>
              {draft.source === "ai"
                ? "AI draft · verify the details before sending"
                : "Template draft"}{" "}
              · {draft.tone}
            </small>
            <DraftEditor key={draft._id} draft={draft} />
            <div className="career-actions">
              <button
                className="secondary"
                disabled={create.isPending}
                onClick={() =>
                  create.mutate({
                    kind: draft.kind,
                    tone: draft.tone,
                    ...draft.input,
                  })
                }
              >
                Regenerate as a new draft
              </button>
              <button
                className="danger"
                disabled={remove.isPending}
                onClick={() => {
                  if (window.confirm("Delete this draft?"))
                    remove.mutate(draft._id);
                }}
              >
                Delete draft
              </button>
            </div>
          </>
        )}
      </section>
    </>
  );
}

function Assessment({ assessment }: { assessment: SkillAssessment }) {
  return (
    <div className="planner-assessment">
      <p>
        Compared with the {assessment.source}. Confirmed matches here are
        self-reported skills.
      </p>
      <ul className="career-list">
        {assessment.checks.map((item) => (
          <li key={item.skill}>
            <strong>{item.skill}</strong> · {item.priority} ·{" "}
            {item.matched
              ? "Self-reported"
              : "Gap · ~" + item.estimatedHours + "h of initial practice"}
          </li>
        ))}
      </ul>
    </div>
  );
}
export function Learning() {
  const profile = useOutletContext<Profile>();
  const client = useQueryClient();
  const [params, setParams] = useSearchParams();
  const plans = useQuery({
    queryKey: learningKey,
    queryFn: async () => (await api.get<LearningRoadmap[]>("/roadmaps")).data,
  });
  const plan =
    plans.data?.find((item) => item._id === params.get("plan")) ??
    plans.data?.[0];
  const generate = useMutation({
    mutationFn: async ({
      mode,
      body,
    }: {
      mode: "skills" | "roadmap";
      body: unknown;
    }) => {
      if (mode === "skills")
        return {
          assessment: (await api.post<SkillAssessment>("/skills/analyze", body))
            .data,
        };
      return {
        plan: (
          await api.post<LearningRoadmap>("/roadmaps/generate", body, {
            timeout: 40000,
          })
        ).data,
      };
    },
    onSuccess: (result) => {
      if (result.plan) {
        client.setQueryData<LearningRoadmap[]>(learningKey, (old) => [
          result.plan!,
          ...(old ?? []),
        ]);
        setParams({ plan: result.plan._id });
        void client.invalidateQueries({ queryKey: learningKey });
        void client.invalidateQueries({ queryKey: plannerKey });
      }
    },
  });
  const progress = useMutation({
    mutationFn: async ({
      id,
      stepId,
      completed,
    }: {
      id: string;
      stepId: string;
      completed: boolean;
    }) =>
      (
        await api.patch<LearningRoadmap>("/roadmaps/" + id + "/progress", {
          stepId,
          completed,
        })
      ).data,
    onSuccess: (result) => {
      client.setQueryData<LearningRoadmap[]>(learningKey, (old) =>
        old?.map((item) => (item._id === result._id ? result : item)),
      );
      void client.invalidateQueries({ queryKey: plannerKey });
      void client.invalidateQueries({ queryKey: remindersKey });
    },
  });
  const remove = useMutation({
    mutationFn: (id: string) => api.delete("/roadmaps/" + id),
    onSuccess: () => {
      setParams({});
      void client.invalidateQueries({ queryKey: learningKey });
      void client.invalidateQueries({ queryKey: plannerKey });
    },
  });
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const button = (event.nativeEvent as SubmitEvent)
      .submitter as HTMLButtonElement | null;
    generate.mutate({
      mode: button?.value === "skills" ? "skills" : "roadmap",
      body: {
        role: form.get("role"),
        description: form.get("description"),
        goal: form.get("goal"),
        skills: String(form.get("skills") ?? "")
          .split(",")
          .map((item) => item.trim())
          .filter(Boolean),
        weeklyHours: Number(form.get("weeklyHours")),
      },
    });
  }
  const error = generate.error ?? plans.error ?? progress.error ?? remove.error;
  const done = plan?.steps.filter((step) => !!step.completedAt).length ?? 0;
  return (
    <>
      <section>
        <h1>Learning plans</h1>
        <p>
          Compare your skills with a role and turn the gaps into practice
          milestones.
        </p>
        <form className="planner-form" onSubmit={submit}>
          <div className="planner-fields">
            <label>
              Target role
              <input
                name="role"
                defaultValue={profile.desiredRole}
                maxLength={120}
                required
              />
            </label>
            <label>
              Hours per week
              <input
                name="weeklyHours"
                type="number"
                min={1}
                max={30}
                defaultValue={5}
                required
              />
            </label>
          </div>
          <label>
            Additional skills
            <input
              name="skills"
              maxLength={1200}
              placeholder="Separate skills with commas"
            />
          </label>
          <label>
            Career goal
            <input name="goal" maxLength={340} />
          </label>
          <label>
            Job description (optional)
            <textarea name="description" rows={4} maxLength={5000} />
          </label>
          <div className="career-actions">
            <button
              className="secondary"
              value="skills"
              disabled={generate.isPending}
            >
              Check skill gaps
            </button>
            <button value="roadmap" disabled={generate.isPending}>
              {generate.isPending ? "Preparing…" : "Create learning plan"}
            </button>
          </div>
        </form>
        {error && <p role="alert">{explain(error)}</p>}
        {generate.data?.assessment && (
          <Assessment assessment={generate.data.assessment} />
        )}
      </section>
      {plan && (
        <section>
          <div className="planner-title">
            <h2>Saved learning plans</h2>
            <button
              className="danger"
              disabled={remove.isPending}
              onClick={() => {
                if (window.confirm("Delete this learning plan?"))
                  remove.mutate(plan._id);
              }}
            >
              Delete plan
            </button>
          </div>
          <label className="planner-wide">
            Learning plan
            <select
              value={plan._id}
              onChange={(event) => setParams({ plan: event.target.value })}
            >
              {plans.data?.map((item) => (
                <option key={item._id} value={item._id}>
                  {item.role} · {item.weeklyHours}h/week
                </option>
              ))}
            </select>
          </label>
          <p>
            {done} of {plan.steps.length} milestones complete ·{" "}
            {plan.source === "ai" ? "AI-assisted" : "Rules-based"}
          </p>
          <progress
            value={done}
            max={plan.steps.length}
            aria-label="Learning progress"
          />
          <details>
            <summary>Skill assessment</summary>
            <Assessment assessment={plan.assessment} />
          </details>
          <ol className="planner-steps">
            {plan.steps.map((step) => (
              <li key={step.id}>
                <div>
                  <small>
                    Week {step.week} · {step.hours}h · Due {step.dueOn} (UTC)
                  </small>
                  <h3>{step.title}</h3>
                  <p>{step.exercise}</p>
                  <p>
                    <strong>Deliverable:</strong> {step.deliverable}
                  </p>
                </div>
                <button
                  className="secondary"
                  aria-pressed={!!step.completedAt}
                  disabled={progress.isPending}
                  onClick={() =>
                    progress.mutate({
                      id: plan._id,
                      stepId: step.id,
                      completed: !step.completedAt,
                    })
                  }
                >
                  {step.completedAt ? "Undo completion" : "Mark complete"}
                </button>
              </li>
            ))}
          </ol>
        </section>
      )}
    </>
  );
}

export function Notifications() {
  const client = useQueryClient();
  const preferenceKey = ["planner-notification-preferences"];
  const preference = useQuery({
    queryKey: preferenceKey,
    queryFn: async () =>
      (
        await api.get<{
          email: boolean;
          verified: boolean;
          emailAvailable: boolean;
        }>("/notifications/preferences")
      ).data,
  });
  const updatePreference = useMutation({
    mutationFn: (email: boolean) =>
      api.patch("/notifications/preferences", { email }),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: preferenceKey });
    },
  });
  const notices = useQuery({
    queryKey: remindersKey,
    queryFn: async () =>
      (await api.get<PlannerNotification[]>("/notifications")).data,
    refetchInterval: 30_000,
  });
  const mark = useMutation({
    mutationFn: (id?: string) =>
      api.patch(
        id ? "/notifications/" + id + "/read" : "/notifications/read-all",
      ),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: remindersKey });
      void client.invalidateQueries({ queryKey: plannerKey });
    },
  });
  const unread = notices.data?.filter((item) => !item.readAt).length ?? 0;
  return (
    <section>
      <div className="planner-title">
        <div>
          <h1>Notifications</h1>
          <p>Follow-ups, interviews and study reminders.</p>
        </div>
        {!!unread && (
          <button
            className="secondary"
            disabled={mark.isPending}
            onClick={() => mark.mutate(undefined)}
          >
            Mark all read
          </button>
        )}
      </div>
      {notices.isPending && <p role="status">Checking reminders…</p>}
      {(notices.error || mark.error) && (
        <p role="alert">{explain(notices.error ?? mark.error)}</p>
      )}
      {notices.data?.length === 0 && <p>No reminders are due.</p>}
      {preference.data && (
        <div className="planner-reminder-settings">
          <label>
            <input
              type="checkbox"
              checked={preference.data.email}
              disabled={
                updatePreference.isPending ||
                (!preference.data.verified && !preference.data.email)
              }
              onChange={(event) =>
                updatePreference.mutate(event.target.checked)
              }
            />{" "}
            Email me due reminders
          </label>
          {!preference.data.verified && (
            <p className="career-note">
              <Link to="/resend-verification">Verify your email</Link> to enable
              reminder delivery.
            </p>
          )}
          {!preference.data.emailAvailable && (
            <p className="career-note">
              Email delivery requires a configured mail adapter and Redis
              worker. In-app reminders are available here.
            </p>
          )}
        </div>
      )}
      {(preference.error || updatePreference.error) && (
        <p role="alert">
          {explain(preference.error ?? updatePreference.error)}
        </p>
      )}
      <ul className="planner-notices">
        {notices.data?.map((item) => (
          <li key={item._id}>
            <div>
              <Link to={item.link}>{item.title}</Link>
              <small>
                {item.dueOn} (UTC) · {item.readAt ? "Read" : "Unread"}
              </small>
            </div>
            {!item.readAt && (
              <button
                className="secondary"
                disabled={mark.isPending}
                onClick={() => mark.mutate(item._id)}
              >
                Mark read
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
