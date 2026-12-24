import { enabled, postLab } from "../lab.js";
import { z } from "zod";
import { Types } from "mongoose";
import {
  DocumentError,
  detectDocument,
  extractDocument,
} from "../career/documents.js";
import { Resume } from "../career/models.js";
import { KnowledgeDocument, KnowledgeChunk } from "./models.js";

export type KnowledgeFormat = "pdf" | "docx" | "txt" | "md";
export type EmbedBatch = (
  owner: string,
  texts: string[],
  signal?: AbortSignal,
) => Promise<number[][]>;
export type VectorConfig = {
  index: string;
  key: string;
  dimensions: number;
  embed: EmbedBatch;
};

export function knowledgeFormat(name: string, file: Buffer): KnowledgeFormat {
  const extension = /\.(txt|md|markdown)$/i.exec(name)?.[1].toLowerCase();
  if (extension) {
    decodeText(file);
    return extension === "txt" ? "txt" : "md";
  }
  return detectDocument(name, file);
}

function decodeText(file: Buffer) {
  if (file.includes(0))
    throw new DocumentError(
      "Text and Markdown uploads must be UTF-8 without null bytes.",
    );
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(file);
  } catch {
    throw new DocumentError("Text and Markdown uploads must be UTF-8.");
  }
}

export function splitDocument(value: string) {
  const text = value
    .normalize("NFKC")
    .replace(/\r\n?/g, "\n")
    .replace(/[^\S\n]+/g, " ")
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "")
    .trim();
  if (text.length < 30)
    throw new DocumentError(
      "Use a document with at least 30 readable characters.",
    );
  if (text.length > 24_000)
    throw new DocumentError(
      "The document exceeds 24,000 extracted characters.",
    );
  const chunks: string[] = [];
  for (let start = 0; start < text.length;) {
    const target = Math.min(start + 850, text.length);
    const newline = text.lastIndexOf("\n", target - 1);
    const space = text.lastIndexOf(" ", target - 1);
    const end =
      target === text.length
        ? target
        : newline >= start + 500
          ? newline
          : space >= start + 500
            ? space
            : target;
    chunks.push(text.slice(start, end).trim());
    if (end === text.length) break;
    const boundary = text.indexOf(" ", end - 95);
    start = boundary >= 0 && boundary < end ? boundary + 1 : end;
  }
  return chunks;
}

async function segment(text: string) {
  const baseline = splitDocument(text);
  if (!enabled("SEMANTIC_CHUNKS")) return baseline;
  try {
    const result = await postLab(
      "/chunks",
      { text },
      z.array(z.string().min(1).max(850)).min(1).max(60),
    );
    const compact = (value: string) => value.replace(/\s/g, "");
    if (compact(result.join("")) === compact(text)) return result;
  } catch {
    /* Optional local encoder may be offline. */
  }
  return baseline;
}
export async function markDocumentFailed(
  id: string,
  revision: number,
  reason: string,
) {
  const failed = await KnowledgeDocument.updateOne(
    { _id: id, revision, status: "pending" },
    { $set: { status: "failed", reason }, $unset: { file: 1 } },
  );
  if (
    !failed.matchedCount &&
    (await KnowledgeDocument.exists({ _id: id, revision, status: "ready" }))
  )
    return;
  await KnowledgeChunk.deleteMany({ document: id, revision });
}

export async function ingestKnowledge(
  id: string,
  revision: number,
  vector?: VectorConfig,
  ocrUrl?: string,
) {
  const document = await KnowledgeDocument.findOne({
    _id: id,
    revision,
    status: "pending",
  }).select("+file");
  if (!document) return;
  let chunks: string[];
  try {
    const format = document.format as KnowledgeFormat;
    if (document.sourceResume) {
      const resume = await Resume.findOne({
        _id: document.sourceResume,
        owner: document.owner,
        status: "ready",
      }).select("+text");
      if (!resume?.text)
        throw new DocumentError("The source resume is unavailable.");
      chunks = await segment(resume.text);
    } else {
      if (!document.file)
        throw new DocumentError(
          "This upload is unavailable. Add the file again.",
        );
      chunks = await segment(
        format === "docx" || format === "pdf"
          ? await extractDocument(document.file, format, ocrUrl)
          : decodeText(document.file),
      );
    }
  } catch (error) {
    await markDocumentFailed(
      id,
      revision,
      error instanceof DocumentError
        ? error.message
        : "This document could not be read. Try a different file.",
    );
    return;
  }
  const vectors = vector
    ? await vector.embed(String(document.owner), chunks)
    : undefined;
  if (
    vector &&
    (!vectors ||
      vectors.length !== chunks.length ||
      vectors.some(
        (item) =>
          item.length !== vector.dimensions ||
          item.some((number) => !Number.isFinite(number)),
      ))
  ) {
    throw new Error("Unexpected embedding dimensions");
  }
  const objectId = new Types.ObjectId(id);
  await KnowledgeChunk.bulkWrite(
    chunks.map((text, ordinal) => ({
      updateOne: {
        filter: {
          owner: document.owner,
          document: objectId,
          revision,
          ordinal,
        },
        update: {
          $set: {
            text,
            ...(vector
              ? { vector: vectors?.[ordinal], embeddingKey: vector.key }
              : {}),
          },
        },
        upsert: true,
      },
    })),
    { ordered: false },
  );
  const done = await KnowledgeDocument.updateOne(
    { _id: id, revision, status: "pending" },
    {
      $set: { status: "ready", chunkCount: chunks.length },
      $unset: { file: 1, reason: 1 },
    },
  );
  if (!done.matchedCount) {
    // A concurrent retry of the same successful revision can leave matchedCount at zero.
    if (
      !(await KnowledgeDocument.exists({ _id: id, revision, status: "ready" }))
    )
      await KnowledgeChunk.deleteMany({ document: id, revision });
    return;
  }
  await KnowledgeChunk.deleteMany({
    owner: document.owner,
    document: id,
    revision: { $lt: revision },
  });
}
