import {
  isValidElement,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import Markdown from "react-markdown";
import highlight from "highlight.js/lib/core";
import javascript from "highlight.js/lib/languages/javascript";
import typescript from "highlight.js/lib/languages/typescript";
import python from "highlight.js/lib/languages/python";
import json from "highlight.js/lib/languages/json";
import bash from "highlight.js/lib/languages/bash";
import {
  ArrowUp,
  BookOpen,
  FileText,
  MessageSquarePlus,
  RotateCcw,
} from "lucide-react";
import type {
  KnowledgeCitation,
  KnowledgeConversation,
  KnowledgeDocument,
  KnowledgeTurn,
  ResumeVersion,
} from "@careerforge/types";
import { api, explain, openApiStream } from "./services/api";

const documentsKey = ["knowledge-documents"];
const conversationsKey = ["knowledge-conversations"];
const threadKey = (id: string) => ["knowledge-thread", id];
const formats = ".pdf,.docx,.txt,.md,.markdown";
for (const [language, syntax] of Object.entries({
  javascript,
  typescript,
  python,
  json,
  bash,
}))
  highlight.registerLanguage(language, syntax);

function CodeBlock({ children }: { children?: ReactNode }) {
  const [copied, setCopied] = useState(false);
  if (!isValidElement<{ className?: string; children?: ReactNode }>(children))
    return <pre>{children}</pre>;
  const text = String(children.props.children ?? "").replace(/\n$/, "");
  const language =
    children.props.className?.match(/^language-(\w+)/)?.[1] ?? "";
  const styled = highlight.getLanguage(language)
    ? highlight.highlight(text, { language, ignoreIllegals: true }).value
    : null;
  return (
    <div className="knowledge-code">
      <button
        type="button"
        className="secondary"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(text);
            setCopied(true);
          } catch {
            setCopied(false);
          }
        }}
      >
        {copied ? "Copied" : "Copy code"}
      </button>
      <pre>
        {styled === null ? (
          <code>{text}</code>
        ) : (
          <code dangerouslySetInnerHTML={{ __html: styled }} />
        )}
      </pre>
    </div>
  );
}

function Answer({ text }: { text: string }) {
  return (
    <div className="knowledge-markdown">
      <Markdown
        skipHtml
        unwrapDisallowed
        allowedElements={[
          "p",
          "strong",
          "em",
          "blockquote",
          "ol",
          "ul",
          "li",
          "code",
          "pre",
          "h1",
          "h2",
          "h3",
          "h4",
          "hr",
          "br",
        ]}
        components={{ pre: CodeBlock }}
      >
        {text}
      </Markdown>
    </div>
  );
}

function useDocuments() {
  return useQuery({
    queryKey: documentsKey,
    queryFn: async () =>
      (await api.get<KnowledgeDocument[]>("/documents")).data,
    refetchInterval: (query) =>
      query.state.data?.some((doc) => doc.status === "pending") ? 1600 : false,
  });
}

function DocumentLibrary({
  documents,
  error,
  pending,
}: {
  documents: KnowledgeDocument[];
  error: unknown;
  pending: boolean;
}) {
  const client = useQueryClient();
  const [editing, setEditing] = useState<{
    id: string;
    mode: "rename" | "replace";
  }>();
  const resumes = useQuery({
    queryKey: ["career-resumes"],
    queryFn: async () => (await api.get<ResumeVersion[]>("/resumes")).data,
  });
  const save = useMutation({
    mutationFn: async (
      input:
        | { kind: "upload"; body: FormData }
        | { kind: "replace"; id: string; body: FormData }
        | { kind: "rename"; id: string; title: string }
        | { kind: "remove"; id: string }
        | { kind: "import"; id: string },
    ) => {
      switch (input.kind) {
        case "upload":
          await api.post("/documents/upload", input.body, { timeout: 45000 });
          break;
        case "replace":
          await api.put("/documents/" + input.id + "/content", input.body, {
            timeout: 45000,
          });
          break;
        case "rename":
          await api.patch("/documents/" + input.id, { title: input.title });
          break;
        case "remove":
          await api.delete("/documents/" + input.id);
          break;
        case "import":
          await api.post(
            "/documents/import-resume",
            { resumeId: input.id },
            { timeout: 45000 },
          );
          break;
      }
    },
    onSuccess: () => {
      setEditing(undefined);
      void client.invalidateQueries({ queryKey: documentsKey });
    },
  });
  const ready = resumes.data?.filter((item) => item.status === "ready") ?? [];
  return (
    <section className="knowledge-library">
      <h2>
        <BookOpen size={17} aria-hidden="true" /> Document library
      </h2>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          const form = event.currentTarget;
          const body = new FormData(form);
          save.mutate(
            { kind: "upload", body },
            { onSuccess: () => form.reset() },
          );
        }}
      >
        <label>
          Source file
          <input name="file" type="file" accept={formats} required />
        </label>
        <p className="career-note">PDF, DOCX, TXT or Markdown · up to 4 MiB</p>
        <button disabled={save.isPending}>Add document</button>
      </form>
      {!!ready.length && (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            const form = event.currentTarget;
            const value = new FormData(form).get("resumeId");
            if (typeof value === "string" && value)
              save.mutate(
                { kind: "import", id: value },
                { onSuccess: () => form.reset() },
              );
          }}
        >
          <label>
            Import a resume
            <select name="resumeId" required>
              <option value="">Choose a ready resume</option>
              {ready.map((item) => (
                <option key={item._id} value={item._id}>
                  {item.filename} · v{item.revision}
                </option>
              ))}
            </select>
          </label>
          <button className="secondary" disabled={save.isPending}>
            Import resume
          </button>
        </form>
      )}
      {pending && <p role="status">Loading documents…</p>}
      {(error || save.error) && (
        <p role="alert">{explain(save.error ?? error)}</p>
      )}
      {!!documents.length && (
        <ul className="knowledge-documents">
          {documents.map((doc) => (
            <li key={doc._id}>
              <div className="document-heading">
                <FileText size={16} aria-hidden="true" />
                <strong>{doc.title}</strong>
              </div>
              <small>
                {doc.status === "ready"
                  ? "Ready"
                  : doc.status === "pending"
                    ? "Indexing…"
                    : "Failed"}{" "}
                · v{doc.revision}
                {doc.chunkCount ? " · " + doc.chunkCount + " passages" : ""}
              </small>
              {doc.reason && <p role="alert">{doc.reason}</p>}
              {editing?.id === doc._id ? (
                <form
                  onSubmit={(event) => {
                    event.preventDefault();
                    const body = new FormData(event.currentTarget);
                    if (editing.mode === "rename")
                      save.mutate({
                        kind: "rename",
                        id: doc._id,
                        title: String(body.get("title")),
                      });
                    else save.mutate({ kind: "replace", id: doc._id, body });
                  }}
                >
                  {editing.mode === "rename" ? (
                    <label>
                      Document title
                      <input
                        name="title"
                        defaultValue={doc.title}
                        maxLength={120}
                        required
                      />
                    </label>
                  ) : (
                    <label>
                      Replacement file
                      <input
                        name="file"
                        type="file"
                        accept={formats}
                        required
                      />
                    </label>
                  )}
                  <div className="career-actions">
                    <button disabled={save.isPending}>
                      {editing.mode === "rename"
                        ? "Save title"
                        : "Replace file"}
                    </button>
                    <button
                      type="button"
                      className="secondary"
                      onClick={() => setEditing(undefined)}
                      disabled={save.isPending}
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              ) : (
                <div className="knowledge-small-actions">
                  <button
                    className="secondary"
                    onClick={() => setEditing({ id: doc._id, mode: "rename" })}
                  >
                    Rename
                  </button>
                  {!doc.sourceResume && doc.status !== "pending" && (
                    <button
                      className="secondary"
                      onClick={() =>
                        setEditing({ id: doc._id, mode: "replace" })
                      }
                    >
                      Replace
                    </button>
                  )}
                  <button
                    className="secondary"
                    disabled={save.isPending}
                    onClick={() => {
                      if (
                        window.confirm(
                          "Remove this document and its indexed passages?",
                        )
                      )
                        save.mutate({ kind: "remove", id: doc._id });
                    }}
                  >
                    Remove
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

type StreamRequest = {
  path: string;
  body: Record<string, unknown>;
  question: string;
};
async function readStream(
  response: Response,
  event: (event: string, data: unknown) => void,
) {
  if (!response.ok) {
    const error = await response.json().catch(() => null);
    throw new Error(error?.message ?? "The server could not start an answer.");
  }
  if (
    !response.body ||
    !response.headers.get("content-type")?.startsWith("text/event-stream")
  )
    throw new Error("The response stream is unavailable.");
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let pending = "",
    doneEvent = false;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      pending += value;
      let boundary: number;
      while ((boundary = pending.indexOf("\n\n")) >= 0) {
        const frame = pending.slice(0, boundary);
        pending = pending.slice(boundary + 2);
        const lines = frame.split("\n");
        const type = lines.find((line) => line.startsWith("event: "))?.slice(7);
        const data = lines.find((line) => line.startsWith("data: "))?.slice(6);
        if (type && data) event(type, JSON.parse(data));
        if (type === "done") doneEvent = true;
      }
      if (pending.length > 64_000)
        throw new Error("The response was too large.");
    }
  } finally {
    await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
  if (!doneEvent)
    throw new Error(
      "The response ended early. Retry to recover a saved answer.",
    );
}

function SourcePreview({
  citation,
  close,
}: {
  citation: KnowledgeCitation;
  close: () => void;
}) {
  const result = useQuery({
    queryKey: ["knowledge-citation", citation.documentId, citation.chunkId],
    queryFn: async () =>
      (
        await api.get<{ text: string }>(
          "/documents/" + citation.documentId + "/chunks/" + citation.chunkId,
        )
      ).data,
  });
  return (
    <aside className="knowledge-source" aria-label="Source passage">
      <div>
        <strong>
          {citation.title} · Passage {citation.ordinal + 1}
        </strong>
        <button className="secondary" onClick={close}>
          Close source
        </button>
      </div>
      {result.isPending ? (
        <p role="status">Loading source…</p>
      ) : result.isError ? (
        <p role="alert">
          This source is no longer available or its revision changed.
        </p>
      ) : (
        <p>{result.data?.text}</p>
      )}
    </aside>
  );
}

function ChatPanel({
  id,
  documents,
}: {
  id: string;
  documents: KnowledgeDocument[];
}) {
  const client = useQueryClient();
  const thread = useQuery({
    queryKey: threadKey(id),
    queryFn: async () =>
      (await api.get<KnowledgeConversation>("/chat/conversations/" + id)).data,
  });
  const [question, setQuestion] = useState("");
  const [scope, setScope] = useState("");
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [live, setLive] = useState<{ question: string; text: string }>();
  const [retry, setRetry] = useState<StreamRequest>();
  const [citation, setCitation] = useState<KnowledgeCitation>();
  const active = useRef<AbortController | undefined>(undefined);
  const path = "/chat/conversations/" + id;
  useEffect(() => () => active.current?.abort(), []);
  const feedback = useMutation({
    mutationFn: ({
      turnId,
      value,
    }: {
      turnId: string;
      value: "helpful" | "unhelpful" | null;
    }) =>
      api.patch(path + "/messages/" + turnId + "/feedback", {
        feedback: value,
      }),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: threadKey(id) });
    },
  });
  async function stream(request: StreamRequest) {
    if (active.current) return;
    const controller = new AbortController();
    active.current = controller;
    setError("");
    setRetry(undefined);
    setStatus("Connecting…");
    setLive({ question: request.question, text: "" });
    try {
      await readStream(
        await openApiStream(request.path, request.body, controller.signal),
        (event, data) => {
          if (event === "error")
            throw new Error((data as { message: string }).message);
          if (event === "status")
            setStatus((data as { message: string }).message);
          if (event === "delta") {
            setStatus("Writing answer…");
            setLive((current) => ({
              question: request.question,
              text: (current?.text ?? "") + (data as { text: string }).text,
            }));
          }
          if (event === "done") {
            const turn = data as KnowledgeTurn;
            client.setQueryData<KnowledgeConversation>(
              threadKey(id),
              (current) => {
                if (!current) return current;
                if (
                  current.turns.some(
                    (item) => item.requestId === turn.requestId,
                  )
                )
                  return current;
                const previous = request.path.endsWith("/regenerate")
                  ? current.turns.slice(0, -1)
                  : current.turns;
                return { ...current, turns: [...previous, turn].slice(-40) };
              },
            );
          }
        },
      );
    } catch (problem) {
      if (controller.signal.aborted) setStatus("Stopped.");
      else {
        setError(
          problem instanceof Error
            ? problem.message
            : "The answer could not be completed.",
        );
        setRetry(request);
      }
    } finally {
      active.current = undefined;
      setLive(undefined);
      if (!controller.signal.aborted) setStatus("");
      void client.invalidateQueries({ queryKey: threadKey(id) });
      void client.invalidateQueries({ queryKey: conversationsKey });
    }
  }
  const turns = thread.data?.turns ?? [];
  const ready = documents.filter((doc) => doc.status === "ready");
  const validScope = !scope || ready.some((doc) => doc._id === scope);
  return (
    <>
      {thread.isPending && <p role="status">Loading conversation…</p>}
      {thread.isError && <p role="alert">{explain(thread.error)}</p>}
      {!turns.length && !live && (
        <div className="knowledge-welcome">
          <BookOpen size={24} aria-hidden="true" />
          <h2>Ask your documents</h2>
          <p>
            Ask a specific question to see the passages that support the answer.
          </p>
          <div className="career-actions">
            {["What skills are described?", "What projects are mentioned?"].map(
              (suggestion) => (
                <button
                  type="button"
                  className="secondary"
                  key={suggestion}
                  onClick={() => setQuestion(suggestion)}
                >
                  {suggestion}
                </button>
              ),
            )}
          </div>
        </div>
      )}
      <div className="knowledge-transcript" aria-label="Conversation">
        {turns.map((turn, index) => (
          <article className="knowledge-turn" key={turn.requestId}>
            <p className="chat-question">{turn.question}</p>
            <div className="chat-answer">
              <Answer text={turn.answer} />
              {!!turn.citations.length && (
                <ul className="knowledge-citations" aria-label="Citations">
                  {turn.citations.map((item, i) => (
                    <li key={item.chunkId}>
                      <button
                        className="secondary"
                        onClick={() => setCitation(item)}
                      >
                        {i + 1}. {item.title} · {item.ordinal + 1}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <div className="knowledge-small-actions">
                <small>
                  {turn.mode === "ai" ? "AI answer" : "Extractive answer"} ·{" "}
                  {turn.retrieval === "atlas"
                    ? "Vector search"
                    : "Keyword search"}
                </small>
                <button
                  type="button"
                  className="secondary"
                  aria-pressed={turn.feedback === "helpful"}
                  disabled={feedback.isPending}
                  onClick={() =>
                    feedback.mutate({
                      turnId: turn.requestId,
                      value: turn.feedback === "helpful" ? null : "helpful",
                    })
                  }
                >
                  Helpful
                </button>
                <button
                  type="button"
                  className="secondary"
                  aria-pressed={turn.feedback === "unhelpful"}
                  disabled={feedback.isPending}
                  onClick={() =>
                    feedback.mutate({
                      turnId: turn.requestId,
                      value: turn.feedback === "unhelpful" ? null : "unhelpful",
                    })
                  }
                >
                  Unhelpful
                </button>
                {index === turns.length - 1 && (
                  <button
                    type="button"
                    className="secondary"
                    disabled={!!live}
                    onClick={() =>
                      void stream({
                        path: path + "/regenerate",
                        question: turn.question,
                        body: {
                          requestId: crypto.randomUUID(),
                          turnId: turn.requestId,
                        },
                      })
                    }
                  >
                    <RotateCcw size={14} aria-hidden="true" /> Regenerate
                  </button>
                )}
              </div>
            </div>
          </article>
        ))}
        {live && (
          <article className="knowledge-turn">
            <p className="chat-question">{live.question}</p>
            <div className="chat-answer">
              <p className="knowledge-stream">{live.text}</p>
            </div>
          </article>
        )}
      </div>
      {citation &&
        (ready.some(
          (doc) =>
            doc._id === citation.documentId &&
            doc.revision === citation.revision,
        ) ? (
          <SourcePreview
            key={citation.chunkId}
            citation={citation}
            close={() => setCitation(undefined)}
          />
        ) : (
          <div className="knowledge-source">
            <p role="status">
              This source is no longer available or its revision changed.
            </p>
            <button
              className="secondary"
              onClick={() => setCitation(undefined)}
            >
              Close source
            </button>
          </div>
        ))}
      {status && <p role="status">{status}</p>}
      {(error || feedback.error) && (
        <p role="alert">{error || explain(feedback.error)}</p>
      )}
      {retry && (
        <button
          className="secondary"
          disabled={!!live}
          onClick={() => void stream(retry)}
        >
          Retry answer
        </button>
      )}
      <form
        className="knowledge-composer"
        onSubmit={(event) => {
          event.preventDefault();
          const query = question.trim();
          if (query.length < 3 || !ready.length || !validScope) return;
          const request = {
            path: path + "/messages",
            question: query,
            body: {
              question: query,
              requestId: crypto.randomUUID(),
              ...(scope ? { documentIds: [scope] } : {}),
            },
          };
          setQuestion("");
          setCitation(undefined);
          void stream(request);
        }}
      >
        <label>
          Search in
          <select
            value={scope}
            onChange={(event) => setScope(event.target.value)}
            disabled={!!live}
          >
            <option value="">All ready documents</option>
            {!validScope && <option value={scope}>Unavailable document</option>}
            {ready.map((doc) => (
              <option key={doc._id} value={doc._id}>
                {doc.title}
              </option>
            ))}
          </select>
        </label>
        <label>
          Your question
          <textarea
            rows={3}
            value={question}
            onChange={(event) => setQuestion(event.target.value)}
            minLength={3}
            maxLength={1200}
            required
            disabled={!!live}
          />
        </label>
        {!ready.length && (
          <p className="career-note">
            Add a document and wait for it to finish indexing.
          </p>
        )}
        <div className="career-actions">
          <button
            disabled={!!live || !ready.length || !validScope || thread.isError}
          >
            <ArrowUp size={16} aria-hidden="true" /> Ask question
          </button>
          {live && (
            <button
              type="button"
              className="secondary"
              onClick={() => active.current?.abort()}
            >
              Stop
            </button>
          )}
        </div>
      </form>
    </>
  );
}

export default function KnowledgeLab() {
  const documents = useDocuments();
  const options = useQuery({
    queryKey: ["knowledge-options"],
    queryFn: async () =>
      (
        await api.get<{ answerMode: string; retrieval: string }>(
          "/knowledge/options",
        )
      ).data,
  });
  const conversations = useQuery({
    queryKey: conversationsKey,
    queryFn: async () =>
      (
        await api.get<
          Pick<KnowledgeConversation, "_id" | "title" | "updatedAt">[]
        >("/chat/conversations")
      ).data,
  });
  const [params, setParams] = useSearchParams();
  const id = params.get("chat") ?? conversations.data?.[0]?._id ?? "";
  const selected = conversations.data?.find((thread) => thread._id === id);
  const [rename, setRename] = useState(false);
  const client = useQueryClient();
  const change = useMutation({
    mutationFn: async (
      task:
        | { kind: "new" }
        | { kind: "rename"; title: string }
        | { kind: "delete" },
    ) => {
      if (task.kind === "new")
        return (
          await api.post<KnowledgeConversation>("/chat/conversations", {})
        ).data;
      if (task.kind === "rename")
        await api.patch("/chat/conversations/" + id, { title: task.title });
      else await api.delete("/chat/conversations/" + id);
    },
    onSuccess: (result, task) => {
      setRename(false);
      if (result) {
        setParams({ chat: result._id });
        client.setQueryData(threadKey(result._id), result);
      } else if (task.kind === "delete") {
        client.removeQueries({ queryKey: threadKey(id) });
        client.setQueryData<typeof conversations.data>(
          conversationsKey,
          (current) => current?.filter((item) => item._id !== id),
        );
        setParams({});
      }
      void client.invalidateQueries({ queryKey: conversationsKey });
    },
  });
  return (
    <>
      <section className="knowledge-hero">
        <h1>Knowledge Lab</h1>
        <p>
          Search your private documents and open the source behind an answer.
        </p>
        {options.data && (
          <small>
            {options.data.retrieval === "atlas"
              ? "Atlas Vector Search"
              : "Local keyword retrieval"}{" "}
            ·{" "}
            {options.data.answerMode === "ai"
              ? "AI-assisted answers"
              : "Extractive answers"}
          </small>
        )}
        {options.data?.retrieval === "atlas" && (
          <p className="career-note">
            Atlas indexing sends the text of added documents to the configured
            embedding provider.
          </p>
        )}
        {options.data?.answerMode === "ai" && (
          <p className="career-note">
            AI answers send your question and retrieved passages to the
            configured model.
          </p>
        )}
      </section>
      <div className="knowledge-grid">
        <section className="knowledge-chat">
          <div className="knowledge-chat-header">
            <h2>Conversations</h2>
            <button
              className="secondary"
              disabled={change.isPending}
              onClick={() => change.mutate({ kind: "new" })}
            >
              <MessageSquarePlus size={16} aria-hidden="true" /> New
              conversation
            </button>
          </div>
          {conversations.isPending && (
            <p role="status">Loading conversations…</p>
          )}
          {(conversations.error || change.error) && (
            <p role="alert">{explain(change.error ?? conversations.error)}</p>
          )}
          {!!conversations.data?.length && (
            <label>
              Conversation
              <select
                value={id}
                disabled={change.isPending}
                onChange={(event) => {
                  setRename(false);
                  setParams({ chat: event.target.value });
                }}
              >
                {conversations.data.map((item) => (
                  <option key={item._id} value={item._id}>
                    {item.title}
                  </option>
                ))}
              </select>
            </label>
          )}
          {selected && (
            <div className="knowledge-small-actions">
              <button
                type="button"
                className="secondary"
                onClick={() => setRename(!rename)}
              >
                Rename conversation
              </button>
              <button
                type="button"
                className="secondary"
                disabled={change.isPending}
                onClick={() => {
                  if (
                    window.confirm(
                      "Delete this conversation and all its answers?",
                    )
                  )
                    change.mutate({ kind: "delete" });
                }}
              >
                Delete conversation
              </button>
            </div>
          )}
          {rename && selected && (
            <form
              onSubmit={(event) => {
                event.preventDefault();
                change.mutate({
                  kind: "rename",
                  title: String(new FormData(event.currentTarget).get("title")),
                });
              }}
            >
              <label>
                Conversation title
                <input
                  name="title"
                  defaultValue={selected.title}
                  maxLength={120}
                  required
                />
              </label>
              <button disabled={change.isPending}>
                Save conversation title
              </button>
            </form>
          )}
          {id ? (
            <ChatPanel key={id} id={id} documents={documents.data ?? []} />
          ) : (
            <p>Start a conversation to ask about your documents.</p>
          )}
        </section>
        <DocumentLibrary
          documents={documents.data ?? []}
          pending={documents.isPending}
          error={documents.error}
        />
      </div>
    </>
  );
}
