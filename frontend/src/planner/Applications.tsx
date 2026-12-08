import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import { CalendarDays, Download, LayoutGrid, List, Plus } from "lucide-react";
import type {
  ApplicationStage,
  CareerApplication,
  JobMatch,
  ResumeVersion,
} from "@careerforge/types";
import { api, explain } from "../services/api";
import {
  applicationsKey,
  downloadExport,
  plannerKey,
  remindersKey,
  stageLabel,
  stages,
} from "./api";

type Page = {
  items: CareerApplication[];
  total: number;
  page: number;
  pageSize: number;
};
const blank = "new";
const stageOptions = stages.map(([key, label]) => (
  <option key={key} value={key}>
    {label}
  </option>
));
const fields = [
  ["company", "Company", 100],
  ["role", "Job title", 120],
  ["location", "Location", 150],
  ["jobUrl", "Job URL", 500],
  ["recruiter", "Recruiter", 120],
  ["contact", "Recruiter contact", 200],
  ["salary", "Salary range", 150],
] as const;
const dates = [
  ["appliedOn", "Applied on"],
  ["interviewOn", "Interview date"],
  ["followUpOn", "Follow-up date"],
] as const;

function ApplicationForm({
  item,
  save,
  busy,
}: {
  item?: CareerApplication;
  save: (data: Record<string, unknown>) => void;
  busy: boolean;
}) {
  const resumes = useQuery({
    queryKey: ["career-resumes"],
    queryFn: async () => (await api.get<ResumeVersion[]>("/resumes")).data,
  });
  const matches = useQuery({
    queryKey: ["matches"],
    queryFn: async () => (await api.get<JobMatch[]>("/jobs/matches")).data,
  });
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values: Record<string, unknown> = Object.fromEntries(
      new FormData(event.currentTarget),
    );
    for (const key of [
      "appliedOn",
      "interviewOn",
      "followUpOn",
      "resumeId",
      "matchId",
    ])
      if (!values[key]) values[key] = null;
    save(values);
  }
  return (
    <form onSubmit={submit} className="planner-form">
      <div className="planner-fields">
        {fields.map(([key, label, max]) => (
          <label key={key}>
            {label}
            <input
              name={key}
              defaultValue={item?.[key]}
              type={key === "jobUrl" ? "url" : "text"}
              maxLength={max}
              required={key === "company" || key === "role"}
            />
          </label>
        ))}
        <label>
          Status
          <select name="status" defaultValue={item?.status ?? "saved"}>
            {stageOptions}
          </select>
        </label>
        <label>
          Work mode
          <select
            name="workMode"
            defaultValue={item?.workMode ?? "unspecified"}
          >
            <option value="unspecified">Unspecified</option>
            <option value="remote">Remote</option>
            <option value="hybrid">Hybrid</option>
            <option value="onsite">On-site</option>
          </select>
        </label>
        {dates.map(([key, label]) => (
          <label key={key}>
            {label}
            <input name={key} type="date" defaultValue={item?.[key]} />
          </label>
        ))}
        <label>
          Resume version
          <select name="resumeId" defaultValue={item?.resumeId ?? ""}>
            <option value="">None</option>
            {item?.resumeId &&
              !resumes.data?.some(
                (resume) =>
                  resume._id === item.resumeId && resume.status === "ready",
              ) && (
                <option value={item.resumeId}>Previously linked version</option>
              )}
            {resumes.data
              ?.filter((resume) => resume.status === "ready")
              .map((resume) => (
                <option key={resume._id} value={resume._id}>
                  {resume.filename} · v{resume.revision}
                </option>
              ))}
          </select>
        </label>
        <label>
          Job match
          <select name="matchId" defaultValue={item?.matchId ?? ""}>
            <option value="">None</option>
            {item?.matchId &&
              !matches.data?.some((match) => match._id === item.matchId) && (
                <option value={item.matchId}>Previously linked match</option>
              )}
            {matches.data?.map((match) => (
              <option key={match._id} value={match._id}>
                {match.title} · {match.overall}/100
              </option>
            ))}
          </select>
        </label>
      </div>
      <label>
        Job description
        <textarea
          name="description"
          rows={4}
          maxLength={6500}
          defaultValue={item?.description}
        />
      </label>
      <label>
        Notes
        <textarea
          name="notes"
          rows={3}
          maxLength={4500}
          defaultValue={item?.notes}
        />
      </label>
      <button disabled={busy}>
        {busy ? "Saving…" : item ? "Save application" : "Add application"}
      </button>
    </form>
  );
}

function ApplicationCalendar({ open }: { open: (id: string) => void }) {
  const [month, setMonth] = useState(() =>
    new Date().toISOString().slice(0, 7),
  );
  const calendar = useQuery({
    queryKey: [...applicationsKey, "calendar", month],
    enabled: /^20\d{2}-\d{2}$/.test(month),
    queryFn: async () =>
      (
        await api.get<CareerApplication[]>("/applications/calendar", {
          params: { month },
        })
      ).data,
  });
  const first = new Date(month + "-01T00:00:00Z");
  const days = Number.isNaN(first.getTime())
    ? 0
    : new Date(
        Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0),
      ).getUTCDate();
  const labels = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  return (
    <div className="planner-calendar">
      <label>
        Calendar month
        <input
          type="month"
          value={month}
          onChange={(event) => setMonth(event.target.value)}
        />
      </label>
      {calendar.isPending && month && <p role="status">Loading dates…</p>}
      {calendar.error && <p role="alert">{explain(calendar.error)}</p>}
      {!!days && (
        <div className="planner-calendar-grid">
          {labels.map((day) => (
            <small key={day}>{day}</small>
          ))}
          {Array.from({ length: first.getUTCDay() }, (_, index) => (
            <span key={"empty" + index} aria-hidden="true" />
          ))}
          {Array.from({ length: days }, (_, index) => {
            const date = month + "-" + String(index + 1).padStart(2, "0");
            return (
              <div key={date}>
                <time dateTime={date}>{index + 1}</time>
                {calendar.data?.flatMap((item) =>
                  [
                    ["Interview", item.interviewOn],
                    ["Follow-up", item.followUpOn],
                  ]
                    .filter(([, value]) => date === value)
                    .map(([label]) => (
                      <button
                        className="secondary"
                        key={item._id + label}
                        onClick={() => open(item._id)}
                        title={label + " · " + item.company}
                      >
                        {label} · {item.company}
                      </button>
                    )),
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function Applications() {
  const client = useQueryClient();
  const [params, setParams] = useSearchParams();
  const editing = params.get("edit") ?? "";
  const [view, setView] = useState<"board" | "list" | "calendar">("board");
  const [filters, setFilters] = useState({
    q: "",
    status: "",
    sort: "recent",
    page: 1,
  });
  const queryParams = {
    q: filters.q,
    sort: filters.sort,
    page: filters.page,
    ...(filters.status ? { status: filters.status } : {}),
  };
  const query = useQuery({
    queryKey: [...applicationsKey, queryParams],
    queryFn: async () =>
      (await api.get<Page>("/applications", { params: queryParams })).data,
  });
  const selected = useQuery({
    queryKey: [...applicationsKey, "detail", editing],
    enabled: !!editing && editing !== blank,
    queryFn: async () =>
      (await api.get<CareerApplication>("/applications/" + editing)).data,
  });
  const [dragged, setDragged] = useState<CareerApplication>();
  const open = (id: string) => setParams(id ? { edit: id } : {});
  function refresh() {
    void client.invalidateQueries({ queryKey: applicationsKey });
    void client.invalidateQueries({ queryKey: plannerKey });
    void client.invalidateQueries({ queryKey: remindersKey });
  }
  const save = useMutation({
    mutationFn: async (input: {
      item?: CareerApplication;
      values: Record<string, unknown>;
      close?: boolean;
    }) => {
      if (input.item)
        await api.patch("/applications/" + input.item._id, {
          ...input.values,
          revision: input.item.revision,
        });
      else await api.post("/applications", input.values);
    },
    onSuccess: (_result, input) => {
      refresh();
      if (input.close) open("");
    },
    onError: refresh,
  });
  const remove = useMutation({
    mutationFn: (id: string) => api.delete("/applications/" + id),
    onSuccess: () => {
      refresh();
      open("");
    },
  });
  const exportCsv = useMutation({
    mutationFn: () =>
      downloadExport(
        "/applications/export",
        "careerforge-applications.csv",
        queryParams,
      ),
  });
  const changeStage = (item: CareerApplication, status: ApplicationStage) => {
    if (status !== item.status) save.mutate({ item, values: { status } });
  };
  const items = query.data?.items ?? [];
  const current = selected.data;
  const error =
    query.error ??
    selected.error ??
    save.error ??
    remove.error ??
    exportCsv.error;
  return (
    <>
      <section>
        <div className="planner-title">
          <div>
            <h1>Applications</h1>
            <p>Track roles, interviews and follow-up dates in one place.</p>
          </div>
          <button onClick={() => open(blank)}>
            <Plus size={16} aria-hidden="true" />
            New application
          </button>
        </div>
        {error && <p role="alert">{explain(error)}</p>}
        <div className="planner-view">
          <div className="career-actions">
            {(
              [
                ["board", "Board", LayoutGrid],
                ["list", "List", List],
                ["calendar", "Calendar", CalendarDays],
              ] as const
            ).map(([key, label, Icon]) => (
              <button
                key={key}
                className="secondary"
                aria-pressed={view === key}
                onClick={() => setView(key)}
              >
                <Icon size={15} aria-hidden="true" />
                {label}
              </button>
            ))}
          </div>
          <button
            className="secondary"
            disabled={exportCsv.isPending}
            onClick={() => exportCsv.mutate()}
          >
            <Download size={15} aria-hidden="true" />
            Export CSV
          </button>
        </div>
        {view !== "calendar" && (
          <div className="planner-filters">
            <label>
              Search applications
              <input
                value={filters.q}
                placeholder="Company, role or location"
                onChange={(event) =>
                  setFilters({ ...filters, q: event.target.value, page: 1 })
                }
              />
            </label>
            <label>
              Filter by status
              <select
                value={filters.status}
                onChange={(event) =>
                  setFilters({
                    ...filters,
                    status: event.target.value,
                    page: 1,
                  })
                }
              >
                <option value="">All stages</option>
                {stageOptions}
              </select>
            </label>
            <label>
              Sort by
              <select
                value={filters.sort}
                onChange={(event) =>
                  setFilters({ ...filters, sort: event.target.value, page: 1 })
                }
              >
                <option value="recent">Recent changes</option>
                <option value="company">Company</option>
                <option value="follow-up">Follow-up date</option>
              </select>
            </label>
          </div>
        )}
      </section>
      {editing && (editing === blank || current) && (
        <section>
          <div className="planner-title">
            <h2>{current ? "Edit application" : "New application"}</h2>
            <button className="secondary" onClick={() => open("")}>
              Close editor
            </button>
          </div>
          <ApplicationForm
            key={editing + ":" + (current?.revision ?? 0)}
            item={current}
            busy={save.isPending}
            save={(values) =>
              save.mutate({ item: current, values, close: true })
            }
          />
          {current && (
            <div className="career-actions">
              <Link
                to={
                  "/workspace/planner/communications?application=" + current._id
                }
              >
                Draft a follow-up
              </Link>
              <button
                className="danger"
                disabled={remove.isPending}
                onClick={() => {
                  if (window.confirm("Delete this application?"))
                    remove.mutate(current._id);
                }}
              >
                Delete application
              </button>
            </div>
          )}
          {!!current?.history.length && (
            <details>
              <summary>Status history</summary>
              <ul className="career-list">
                {current.history.map((entry, index) => (
                  <li key={index}>
                    {stageLabel(entry.status)} ·{" "}
                    {new Date(entry.at).toLocaleString()}
                  </li>
                ))}
              </ul>
            </details>
          )}
        </section>
      )}
      <section>
        {view === "calendar" ? (
          <ApplicationCalendar open={open} />
        ) : (
          <>
            {query.isPending && <p role="status">Loading applications…</p>}
            {!query.isPending && !items.length && (
              <p>No applications match these filters.</p>
            )}
            {view === "board" && (
              <div className="planner-board">
                {stages
                  .filter(([key]) => !filters.status || filters.status === key)
                  .map(([key, label]) => (
                    <div
                      className="planner-lane"
                      key={key}
                      onDragOver={(event) => {
                        if (dragged) {
                          event.preventDefault();
                          event.dataTransfer.dropEffect = "move";
                        }
                      }}
                      onDrop={(event) => {
                        event.preventDefault();
                        if (dragged) changeStage(dragged, key);
                        setDragged(undefined);
                      }}
                    >
                      <h2>
                        {label}{" "}
                        <small>
                          {items.filter((item) => item.status === key).length}
                        </small>
                      </h2>
                      {items
                        .filter((item) => item.status === key)
                        .map((item) => (
                          <article
                            className="planner-card"
                            key={item._id}
                            draggable={!save.isPending}
                            onDragStart={(event) => {
                              event.dataTransfer.setData(
                                "text/plain",
                                item._id,
                              );
                              event.dataTransfer.effectAllowed = "move";
                              setDragged(item);
                            }}
                            onDragEnd={() => setDragged(undefined)}
                          >
                            <button
                              type="button"
                              className="planner-text-button"
                              onClick={() => open(item._id)}
                            >
                              {item.role}
                            </button>
                            <p>{item.company}</p>
                            {item.matchScore != null && (
                              <small>Job match {item.matchScore}/100</small>
                            )}
                            {item.followUpOn && (
                              <small>Follow-up {item.followUpOn}</small>
                            )}
                            <label>
                              Move to
                              <select
                                aria-label={
                                  "Move " + item.role + " at " + item.company
                                }
                                value={item.status}
                                disabled={save.isPending}
                                onChange={(event) =>
                                  changeStage(
                                    item,
                                    event.target.value as ApplicationStage,
                                  )
                                }
                              >
                                {stageOptions}
                              </select>
                            </label>
                          </article>
                        ))}
                    </div>
                  ))}
              </div>
            )}
            {view === "list" && !!items.length && (
              <div className="planner-table">
                <table>
                  <thead>
                    <tr>
                      <th>Role</th>
                      <th>Company</th>
                      <th>Stage</th>
                      <th>Follow-up</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((item) => (
                      <tr key={item._id}>
                        <td>
                          <button
                            className="planner-text-button"
                            onClick={() => open(item._id)}
                          >
                            {item.role}
                          </button>
                        </td>
                        <td>{item.company}</td>
                        <td>{stageLabel(item.status)}</td>
                        <td>{item.followUpOn ?? "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {!!query.data && query.data.total > query.data.pageSize && (
              <div className="career-actions">
                <button
                  className="secondary"
                  disabled={filters.page <= 1}
                  onClick={() =>
                    setFilters({ ...filters, page: filters.page - 1 })
                  }
                >
                  Previous
                </button>
                <small>
                  Page {filters.page} of{" "}
                  {Math.ceil(query.data.total / query.data.pageSize)}
                </small>
                <button
                  className="secondary"
                  disabled={
                    filters.page * query.data.pageSize >= query.data.total
                  }
                  onClick={() =>
                    setFilters({ ...filters, page: filters.page + 1 })
                  }
                >
                  Next
                </button>
              </div>
            )}
          </>
        )}
      </section>
    </>
  );
}
