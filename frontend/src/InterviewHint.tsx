import { useEffect, useRef, useState } from "react";
import { api } from "./services/api";
export function InterviewHint({ id }: { id: string }) {
  const [hint, setHint] = useState("");
  const [busy, setBusy] = useState(false);
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);
  async function ask() {
    const controller = new AbortController();
    request.current = controller;
    setHint("");
    setBusy(true);
    try {
      const response = await api.post<ReadableStream<Uint8Array>>(
        "/interviews/" + id + "/hint",
        {},
        {
          adapter: "fetch",
          responseType: "stream",
          signal: controller.signal,
          timeout: 25000,
        },
      );
      const reader = response.data.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      while (true) {
        const { value, done } = await reader.read();
        if (done) throw new Error("Incomplete stream");
        buffer += decoder.decode(value, { stream: true });
        const messages = buffer.split("\n\n");
        buffer = messages.pop() ?? "";
        for (const message of messages) {
          if (message.startsWith("event: done")) return;
          if (!message.startsWith("data: "))
            throw new Error("Hint unavailable");
          const { text } = JSON.parse(message.slice(6));
          if (typeof text === "string") setHint((prev) => prev + text);
        }
      }
    } catch {
      if (!controller.signal.aborted)
        setHint("Hint unavailable. You can still answer the question.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div>
      <button
        type="button"
        onClick={() => (busy ? request.current?.abort() : void ask())}
      >
        {busy ? "Stop hint" : "Get an AI hint"}
      </button>
      <p aria-live="polite">{hint}</p>
    </div>
  );
}
