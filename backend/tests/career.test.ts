import { readFile } from "node:fs/promises";
import { buffer } from "node:stream/consumers";
import PDFDocument from "pdfkit";
import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";
import type { StructuredAI } from "../src/modules/career/ai";
import {
  detectDocument,
  extractDocument,
} from "../src/modules/career/documents";
import {
  analyze,
  evidence,
  evaluateAnswer,
  matchJob,
  similarity,
} from "../src/modules/career/scoring";

describe("career tools", () => {
  it("extracts text from a genuine DOCX and rejects unidentified uploads", async () => {
    const file = await readFile(
      new URL("./fixtures/sample-resume.docx", import.meta.url),
    );
    expect(detectDocument("resume.docx", file)).toBe("docx");
    expect(await extractDocument(file, "docx")).toContain(
      "Python, TypeScript and PostgreSQL",
    );
    expect(() => detectDocument("resume.pdf", file)).toThrow("valid PDF");
  });
  it("sends only scanned PDF pages to OCR and keeps the original page order", async () => {
    const scan = await sharp({
      create: { width: 40, height: 40, channels: 3, background: "white" },
    })
      .png()
      .toBuffer();
    const document = new PDFDocument();
    const output = buffer(document);
    document.text("First page already contains selectable text.");
    document.addPage().image(scan, 72, 72);
    document.end();
    const url = "http://127.0.0.1:18092/v1/ocr-image";
    const request = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(Response.json({ text: "Second page from OCR." }));
    try {
      expect(await extractDocument(await output, "pdf", url)).toMatch(
        /First page already contains selectable text\.\s+Second page from OCR\./,
      );
      expect(request).toHaveBeenCalledTimes(1);
      expect(request).toHaveBeenCalledWith(
        url,
        expect.objectContaining({
          method: "POST",
          headers: { "Content-Type": "image/png" },
          body: expect.any(Buffer),
        }),
      );
      const image = request.mock.calls[0][1]?.body as Buffer;
      expect(image.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
    } finally {
      request.mockRestore();
    }
  });
  it("does not mistake JavaScript for Java and preserves evidence", () => {
    expect(
      evidence("Built JavaScript and C++ libraries", "Java"),
    ).toBeUndefined();
    expect(evidence("Built JavaScript and C++ libraries", "C++")).toBe(
      "Built JavaScript and C++ libraries",
    );
    expect(similarity("React projects", "React projects")).toBe(100);
    expect(similarity("React", "agriculture")).toBe(0);
  });
  it("produces explainable scores and optional-skill distinctions", async () => {
    const text =
      "Experience\nBuilt TypeScript services and reduced latency by 25%.\nSkills\nTypeScript and SQL";
    const report = await analyze("synthetic", text);
    expect(report.criteria).toHaveLength(8);
    expect(
      report.criteria.every(
        (item) =>
          item.score >= 0 && item.score <= 100 && item.reason.length > 0,
      ),
    ).toBe(true);
    const result = await matchJob(
      "synthetic",
      text,
      "Required skills: TypeScript and Java.\nPreferred: Kubernetes.",
    );
    expect(result.checks).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          skill: "TypeScript",
          evidence: expect.stringContaining("TypeScript"),
        }),
        expect.objectContaining({
          skill: "Java",
          priority: "required",
          evidence: undefined,
        }),
        expect.objectContaining({
          skill: "Kubernetes",
          priority: "preferred",
          evidence: undefined,
        }),
      ]),
    );
  });
  it("labels offline feedback and leaves technical accuracy unscored", async () => {
    const feedback = await evaluateAnswer(
      "synthetic",
      "How do you test releases?",
      "First I test critical tasks because regressions are costly.",
    );
    expect(feedback.source).toBe("rules");
    expect(feedback.scores).not.toHaveProperty("accuracy");
  });
  it("validates provider-backed feedback while redacting contact details", async () => {
    const ai: StructuredAI = async (_owner, _task, data, schema) => {
      expect(JSON.stringify(data)).not.toContain("private@example.test");
      return schema.parse({
        suggestions: ["Explain the latency outcome."],
        summary: "Built a TypeScript service.",
      });
    };
    const report = await analyze(
      "synthetic",
      "private@example.test\nExperience\nBuilt a TypeScript service.",
      ai,
    );
    expect(report.contact.email).toBe("private@example.test");
    expect(report.source).toBe("ai");
    expect(report.feedback).toEqual(["Explain the latency outcome."]);
  });
});
