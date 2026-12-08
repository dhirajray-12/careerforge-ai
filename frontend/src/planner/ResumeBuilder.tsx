import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { BuiltResume, Profile, ResumeContent } from "@careerforge/types";
import { useOutletContext } from "react-router-dom";
import { api, explain } from "../services/api";
import { downloadExport, draftKey, plannerKey } from "./api";

function Editor({
  initial,
  remove,
}: {
  initial: BuiltResume;
  remove: () => void;
}) {
  const client = useQueryClient();
  const [content, setContent] = useState(initial.content);
  const [saved, setSaved] = useState(initial);
  const [selected, setSelected] = useState(
    initial.content.sections[0]?.id ?? "",
  );
  const [operation, setOperation] = useState("bullets");
  const [target, setTarget] = useState("");
  const [dragged, setDragged] = useState("");
  const [dirtyError, setDirtyError] = useState("");
  const dirty = JSON.stringify(content) !== JSON.stringify(saved.content);
  const current =
    content.sections.find((item) => item.id === selected) ??
    content.sections[0];
  const save = useMutation({
    mutationFn: async (snapshot: ResumeContent) =>
      (
        await api.put<BuiltResume>("/resume-drafts/" + initial._id, {
          revision: saved.revision,
          content: snapshot,
        })
      ).data,
    onSuccess: (result, snapshot) => {
      setContent((current) =>
        JSON.stringify(current) === JSON.stringify(snapshot)
          ? result.content
          : current,
      );
      setSaved(result);
      setDirtyError("");
      client.setQueryData([...draftKey, result._id], result);
      void client.invalidateQueries({ queryKey: draftKey, exact: true });
    },
    onError: (error) => setDirtyError(explain(error)),
  });
  const { mutate: saveDraft, isPending } = save;
  useEffect(() => {
    if (
      !dirty ||
      isPending ||
      dirtyError ||
      !content.label.trim() ||
      !content.name.trim() ||
      content.sections.some((item) => !item.heading.trim())
    )
      return;
    const timer = window.setTimeout(() => saveDraft(content), 700);
    return () => window.clearTimeout(timer);
  }, [content, dirty, isPending, dirtyError, saveDraft]);
  const download = useMutation({
    mutationFn: (format: "pdf" | "docx") =>
      downloadExport(
        "/resume-drafts/" + initial._id + "/export/" + format,
        "careerforge-resume." + format,
      ),
  });
  const polish = useMutation({
    mutationFn: async (input: { source: string; sectionId: string }) => {
      const { data } = await api.post<{ text: string; source: string }>(
        "/resume-drafts/polish",
        { operation, source: input.source, target },
        { timeout: 40000 },
      );
      return { ...data, sectionId: input.sectionId };
    },
  });
  function updateField<K extends keyof ResumeContent>(
    key: K,
    value: ResumeContent[K],
  ) {
    setContent((previous) => ({ ...previous, [key]: value }));
  }
  function reorder(sectionId: string, destination: number) {
    setContent((previous) => {
      const from = previous.sections.findIndex((item) => item.id === sectionId);
      if (
        from < 0 ||
        destination < 0 ||
        destination >= previous.sections.length ||
        from === destination
      )
        return previous;
      const sections = [...previous.sections];
      const [item] = sections.splice(from, 1);
      sections.splice(destination, 0, item);
      return { ...previous, sections };
    });
  }
  const restore = (value: ResumeContent) => {
    if (window.confirm("Replace the current draft text with this version?")) {
      setContent(value);
      setDirtyError("");
    }
  };
  return (
    <div className="planner-builder">
      <section>
        <div className="planner-title">
          <h2>Draft editor</h2>
          <small role="status">
            {dirtyError
              ? "Save failed"
              : isPending
                ? "Saving…"
                : dirty
                  ? "Unsaved changes"
                  : "Saved · v" + saved.revision}
          </small>
        </div>
        <div className="planner-fields">
          <label>
            Draft name
            <input
              value={content.label}
              maxLength={100}
              onChange={(event) => updateField("label", event.target.value)}
              required
            />
          </label>
          <label>
            Template
            <select
              value={content.template}
              onChange={(event) =>
                updateField(
                  "template",
                  event.target.value as ResumeContent["template"],
                )
              }
            >
              <option value="classic">Classic</option>
              <option value="modern">Modern</option>
            </select>
          </label>
          <label>
            Full name
            <input
              value={content.name}
              maxLength={120}
              onChange={(event) => updateField("name", event.target.value)}
              required
            />
          </label>
          <label>
            Headline
            <input
              value={content.headline}
              maxLength={150}
              onChange={(event) => updateField("headline", event.target.value)}
            />
          </label>
        </div>
        <label className="planner-wide">
          Contact details
          <input
            value={content.contact}
            maxLength={200}
            onChange={(event) => updateField("contact", event.target.value)}
          />
        </label>
        <div className="planner-sections">
          {content.sections.map((section, index) => (
            <article
              key={section.id}
              onDragOver={(event) => {
                if (dragged) event.preventDefault();
              }}
              onDrop={(event) => {
                event.preventDefault();
                reorder(dragged, index);
                setDragged("");
              }}
            >
              <div className="planner-title">
                <small
                  draggable
                  onDragStart={(event) => {
                    event.dataTransfer.setData("text/plain", section.id);
                    setDragged(section.id);
                  }}
                  onDragEnd={() => setDragged("")}
                >
                  Drag to reorder
                </small>
                <div className="career-actions">
                  <button
                    type="button"
                    className="secondary"
                    disabled={index === 0}
                    aria-label={"Move " + section.heading + " up"}
                    onClick={() => reorder(section.id, index - 1)}
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    className="secondary"
                    disabled={index === content.sections.length - 1}
                    aria-label={"Move " + section.heading + " down"}
                    onClick={() => reorder(section.id, index + 1)}
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    className="secondary"
                    disabled={content.sections.length === 1}
                    onClick={() =>
                      updateField(
                        "sections",
                        content.sections.filter(
                          (item) => item.id !== section.id,
                        ),
                      )
                    }
                  >
                    Remove
                  </button>
                </div>
              </div>
              <label>
                Section heading
                <input
                  value={section.heading}
                  maxLength={80}
                  onChange={(event) =>
                    updateField(
                      "sections",
                      content.sections.map((item) =>
                        item.id === section.id
                          ? { ...item, heading: event.target.value }
                          : item,
                      ),
                    )
                  }
                />
              </label>
              <label>
                Section text
                <textarea
                  rows={4}
                  value={section.body}
                  maxLength={2600}
                  onChange={(event) =>
                    updateField(
                      "sections",
                      content.sections.map((item) =>
                        item.id === section.id
                          ? { ...item, body: event.target.value }
                          : item,
                      ),
                    )
                  }
                />
              </label>
            </article>
          ))}
        </div>
        <div className="career-actions">
          <button
            className="secondary"
            disabled={content.sections.length >= 12}
            onClick={() =>
              updateField("sections", [
                ...content.sections,
                { id: crypto.randomUUID(), heading: "New section", body: "" },
              ])
            }
          >
            Add section
          </button>
          <button
            disabled={isPending || !dirty}
            onClick={() => {
              setDirtyError("");
              saveDraft(content);
            }}
          >
            Save now
          </button>
        </div>
        {dirtyError && (
          <p role="alert">
            {dirtyError} Keep this tab open until your changes are saved.
          </p>
        )}
        <details className="planner-wide">
          <summary>Writing assistant</summary>
          <div className="planner-fields">
            <label>
              Section to improve
              <select
                value={current?.id ?? ""}
                onChange={(event) => {
                  setSelected(event.target.value);
                  polish.reset();
                }}
              >
                {content.sections.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.heading}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Improve as
              <select
                value={operation}
                onChange={(event) => setOperation(event.target.value)}
              >
                <option value="bullets">Bullet points</option>
                <option value="summary">Summary</option>
                <option value="project">Project description</option>
                <option value="tailor">Tailor to a role</option>
              </select>
            </label>
          </div>
          <label>
            Target role or focus
            <input
              value={target}
              maxLength={300}
              onChange={(event) => setTarget(event.target.value)}
            />
          </label>
          <button
            className="secondary"
            disabled={!current?.body.trim() || polish.isPending}
            onClick={() =>
              current &&
              polish.mutate({ source: current.body, sectionId: current.id })
            }
          >
            Suggest revision
          </button>
          {polish.error && <p role="alert">{explain(polish.error)}</p>}
          {polish.data && (
            <div className="planner-suggestion">
              <small>
                {polish.data.source === "ai"
                  ? "AI draft · verify every claim"
                  : "Local formatting suggestion"}
              </small>
              <p>{polish.data.text}</p>
              <button
                className="secondary"
                onClick={() => {
                  const suggestion = polish.data;
                  if (suggestion)
                    updateField(
                      "sections",
                      content.sections.map((item) =>
                        item.id === suggestion.sectionId
                          ? { ...item, body: suggestion.text }
                          : item,
                      ),
                    );
                  polish.reset();
                }}
              >
                Use suggestion
              </button>
            </div>
          )}
        </details>
        {!!saved.history?.length && (
          <details className="planner-wide">
            <summary>Saved versions</summary>
            <ul className="career-list">
              {[...saved.history].reverse().map((item) => (
                <li key={item.revision}>
                  Version {item.revision} · {new Date(item.at).toLocaleString()}{" "}
                  <button
                    className="secondary"
                    onClick={() => restore(item.content)}
                  >
                    Restore
                  </button>
                </li>
              ))}
            </ul>
          </details>
        )}
      </section>
      <section className="planner-preview">
        <div className="planner-title">
          <h2>Preview</h2>
          <small>Single-column layout</small>
        </div>
        <div
          className={"resume-sheet " + content.template}
          aria-label="Resume preview"
        >
          <h3>{content.name}</h3>
          {content.headline && <strong>{content.headline}</strong>}
          {content.contact && <p>{content.contact}</p>}
          {content.sections.map((item) => (
            <div key={item.id}>
              <h4>{item.heading}</h4>
              <p>{item.body}</p>
            </div>
          ))}
        </div>
        <div className="career-actions">
          <button
            className="secondary"
            disabled={dirty || download.isPending}
            onClick={() => download.mutate("pdf")}
          >
            Download PDF
          </button>
          <button
            className="secondary"
            disabled={dirty || download.isPending}
            onClick={() => download.mutate("docx")}
          >
            Download DOCX
          </button>
          <button className="danger" disabled={isPending} onClick={remove}>
            Delete draft
          </button>
        </div>
        {download.error && <p role="alert">{explain(download.error)}</p>}
      </section>
    </div>
  );
}

export function ResumeBuilder() {
  const profile = useOutletContext<Profile>();
  const client = useQueryClient();
  const [id, setId] = useState("");
  const drafts = useQuery({
    queryKey: draftKey,
    queryFn: async () => (await api.get<BuiltResume[]>("/resume-drafts")).data,
  });
  const active = id || drafts.data?.[0]?._id || "";
  const detail = useQuery({
    queryKey: [...draftKey, active],
    enabled: !!active,
    queryFn: async () =>
      (await api.get<BuiltResume>("/resume-drafts/" + active)).data,
  });
  const change = useMutation({
    mutationFn: async (kind: "new" | "duplicate" | "remove") => {
      if (kind === "remove") {
        await api.delete("/resume-drafts/" + active);
        return null;
      }
      if (kind === "duplicate")
        return (
          await api.post<BuiltResume>("/resume-drafts/" + active + "/duplicate")
        ).data;
      return (
        await api.post<BuiltResume>("/resume-drafts", {
          label: "New resume",
          template: "modern",
          name: profile.name,
          headline: profile.desiredRole ?? "",
          contact: profile.email,
          sections: ["Summary", "Experience", "Skills", "Education"].map(
            (heading) => ({
              id: crypto.randomUUID(),
              heading,
              body:
                heading === "Skills" ? (profile.skills ?? []).join(", ") : "",
            }),
          ),
        })
      ).data;
    },
    onSuccess: (result) => {
      if (result) client.setQueryData([...draftKey, result._id], result);
      else
        client.setQueryData<BuiltResume[]>(draftKey, (current) =>
          current?.filter((item) => item._id !== active),
        );
      setId(result?._id ?? "");
      void client.invalidateQueries({ queryKey: draftKey, exact: true });
      void client.invalidateQueries({ queryKey: plannerKey });
    },
  });
  return (
    <>
      <section>
        <div className="planner-title">
          <div>
            <h1>Resume Builder</h1>
            <p>
              Edit the preview, save versions, and export a document you can
              share.
            </p>
          </div>
          <button
            disabled={change.isPending}
            onClick={() => change.mutate("new")}
          >
            New resume draft
          </button>
        </div>
        {!!drafts.data?.length && (
          <div className="career-actions">
            <label>
              Draft
              <select
                value={active}
                onChange={(event) => setId(event.target.value)}
              >
                {drafts.data.map((draft) => (
                  <option key={draft._id} value={draft._id}>
                    {draft.content.label}
                  </option>
                ))}
              </select>
            </label>
            <button
              className="secondary"
              disabled={!detail.data || change.isPending}
              onClick={() => change.mutate("duplicate")}
            >
              Duplicate draft
            </button>
          </div>
        )}
        {(drafts.error || detail.error || change.error) && (
          <p role="alert">
            {explain(drafts.error ?? detail.error ?? change.error)}
          </p>
        )}
      </section>
      {detail.data && (
        <Editor
          key={active}
          initial={detail.data}
          remove={() => {
            if (
              window.confirm("Delete this resume draft and its saved versions?")
            )
              change.mutate("remove");
          }}
        />
      )}
    </>
  );
}
