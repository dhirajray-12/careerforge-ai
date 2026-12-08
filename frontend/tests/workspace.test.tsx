// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import { App } from "../src/App";
import KnowledgeLab from "../src/KnowledgeLab";
import { api } from "../src/services/api";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function visit(path: string, page = <App />, suppliedClient?: QueryClient) {
  const client =
    suppliedClient ??
    new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>{page}</MemoryRouter>
    </QueryClientProvider>,
  );
}

it("renders knowledge answers without external links, images or executable HTML", () => {
  const documentId = "65fa22d9ca7c7e221f666aaa";
  const threadId = "65fa22d9ca7c7e221f666aab";
  const chunkId = "65fa22d9ca7c7e221f666aac";
  const records: Record<string, unknown> = {
    "/documents": [
      {
        _id: documentId,
        title: "Guide",
        filename: "guide.txt",
        format: "txt",
        status: "ready",
        revision: 1,
      },
    ],
    "/resumes": [],
    "/knowledge/options": { retrieval: "lexical", answerMode: "extractive" },
    "/chat/conversations": [
      {
        _id: threadId,
        title: "Knowledge test",
        updatedAt: "2026-12-08T10:00:00.000Z",
      },
    ],
    ["/chat/conversations/" + threadId]: {
      _id: threadId,
      title: "Knowledge test",
      updatedAt: "2026-12-08T10:00:00.000Z",
      turns: [
        {
          requestId: "60d70ef6-22f4-457d-81a3-bd90c3069001",
          question: "What is in the guide?",
          answer:
            "Read [external](https://example.test) and ![tracking pixel](https://example.test/pixel.png).\n\n<script>alert('unsafe')</script>\n\n```javascript\nconst html = '<img src=x>';\n```",
          retrieval: "lexical",
          mode: "extractive",
          createdAt: "2026-12-08T10:00:00.000Z",
          citations: [
            { chunkId, documentId, revision: 1, ordinal: 0, title: "Guide" },
          ],
        },
      ],
    },
    ["/documents/" + documentId + "/chunks/" + chunkId]: {
      text: "This is the authorized source text.",
    },
  };
  const client = new QueryClient({
    defaultOptions: { queries: { staleTime: Infinity, retry: false } },
  });
  client.setQueryData(["knowledge-documents"], records["/documents"]);
  client.setQueryData(["career-resumes"], records["/resumes"]);
  client.setQueryData(["knowledge-options"], records["/knowledge/options"]);
  client.setQueryData(
    ["knowledge-conversations"],
    records["/chat/conversations"],
  );
  client.setQueryData(
    ["knowledge-thread", threadId],
    records["/chat/conversations/" + threadId],
  );
  client.setQueryData(
    ["knowledge-citation", documentId, chunkId],
    records["/documents/" + documentId + "/chunks/" + chunkId],
  );
  const view = visit("/workspace/knowledge", <KnowledgeLab />, client);
  expect(screen.getByRole("button", { name: "Copy code" })).toBeTruthy();
  expect(screen.queryByRole("link", { name: "external" })).toBeNull();
  expect(screen.queryByRole("img", { name: "tracking pixel" })).toBeNull();
  expect(view.container.querySelector("script, img")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "1. Guide · 1" }));
  expect(screen.getByText("This is the authorized source text.")).toBeTruthy();
});

it("shows an OAuth entry point only when the API enables it", async () => {
  vi.spyOn(api, "get").mockResolvedValue({ data: { google: true } });
  visit("/login");
  const link = await screen.findByRole("link", {
    name: "Continue with Google",
  });
  expect(link.getAttribute("href")).toBe("/api/v1/auth/google");
});

it("validates and saves career preferences from the onboarding screen", async () => {
  const data = {
    name: "Career Tester",
    email: "profile@example.test",
    desiredRole: "",
    skills: [],
  };
  vi.spyOn(api, "get").mockResolvedValue({ data });
  const put = vi.spyOn(api, "put").mockResolvedValue({
    data: {
      ...data,
      desiredRole: "Engineer",
      experienceLevel: "entry",
      skills: ["TypeScript"],
    },
  });
  visit("/workspace/onboarding");
  await screen.findByRole("heading", { name: "Career preferences" });
  fireEvent.change(screen.getByLabelText("Target role"), {
    target: { value: "Engineer" },
  });
  fireEvent.change(screen.getByLabelText("Experience level"), {
    target: { value: "entry" },
  });
  fireEvent.change(screen.getByLabelText("Skills"), {
    target: { value: " TypeScript, " },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save preferences" }));
  expect((await screen.findByRole("status")).textContent).toBe(
    "Preferences saved.",
  );
  expect(put).toHaveBeenCalledWith(
    "/users/me/onboarding",
    expect.objectContaining({
      name: "Career Tester",
      desiredRole: "Engineer",
      experienceLevel: "entry",
      skills: ["TypeScript"],
    }),
  );
});
