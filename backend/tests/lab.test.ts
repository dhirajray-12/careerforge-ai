import { afterEach, expect, it, vi } from "vitest";
import { enabled, service } from "../src/modules/lab";
import { groundAnswer, insufficient } from "../src/modules/knowledge/retrieval";
import type { StructuredAI } from "../src/modules/career/ai";
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
it("requires opt in and refuses cleartext nonlocal endpoints", async () => {
  vi.stubEnv("CF_AI_URL", "http://example.org")
    .stubEnv("CF_AI_SECRET", "a".repeat(32))
    .stubEnv("CF_GATEWAY", "0");
  expect(enabled("GATEWAY")).toBe(false);
  await expect(service("/rank", {})).rejects.toThrow(/TLS/);
});
it("abstains when one claim lacks support even with an in-range citation", async () => {
  vi.stubEnv("CF_AI_URL", "http://localhost:9999")
    .stubEnv("CF_AI_SECRET", "a".repeat(32))
    .stubEnv("CF_VERIFY_CLAIMS", "1");
  let calls = 0;
  const ai: StructuredAI = async (_owner, _task, _data, schema) =>
    schema.parse(
      ++calls === 1
        ? { answer: "Uses React. Employs 100 people.", sources: [1] }
        : { supported: [true, false] },
    );
  const answer = await groundAnswer(
    "user",
    "Who?",
    "Who?",
    [
      {
        documentId: "d",
        ordinal: 1,
        revision: 1,
        title: "Tech",
        chunkId: "c",
        text: "Uses React.",
      },
    ],
    ai,
  );
  expect(answer.answer).toBe(insufficient);
  expect(answer.citations).toEqual([]);
});
