import { enabled } from "../lab.js";
import { randomUUID } from "node:crypto";
import { setTimeout as wait } from "node:timers/promises";
import { Router, type Request, type Response } from "express";
import { rateLimit } from "express-rate-limit";
import multer from "multer";
import { z } from "zod";
import { CareerError, type StructuredAI } from "../career/ai.js";
import { uploadLimit } from "../career/documents.js";
import { Resume } from "../career/models.js";
import { User } from "../users/models.js";
import {
  ingestKnowledge,
  knowledgeFormat,
  markDocumentFailed,
  type VectorConfig,
} from "./ingest.js";
import {
  deleteKnowledgeData,
  KnowledgeChunk,
  KnowledgeConversation,
  KnowledgeDocument,
} from "./models.js";
import { contextualQuery, groundAnswer, retrieve } from "./retrieval.js";

export type KnowledgeTools = {
  ai?: StructuredAI;
  vector?: VectorConfig;
  enqueue?: (id: string, revision: number) => Promise<void>;
  ocrUrl?: string;
};
const id = z.string().regex(/^[a-f\d]{24}$/i);
const uuid = z.string().uuid();
const name = z.string().trim().min(1).max(120);
const docMeta =
  "title filename format status revision reason sourceResume chunkCount createdAt updatedAt";
const upload = multer({
  limits: {
    fileSize: uploadLimit,
    files: 1,
    fields: 1,
    fieldSize: 480,
    parts: 3,
  },
}).single("file");
const ask = z
  .object({
    requestId: uuid,
    question: z.string().trim().min(3).max(1200),
    documentIds: z.array(id).max(12).optional(),
  })
  .strict();
const regenerate = z.object({ requestId: uuid, turnId: uuid }).strict();
const ownerOf = (res: Response) => String(res.locals.user);
const missing = () =>
  new CareerError(404, "NOT_FOUND", "This item is unavailable.");
const busy = () =>
  new CareerError(
    409,
    "CHAT_BUSY",
    "A response is already being generated. Wait or stop the current request.",
  );
const quota = (message: string) =>
  new CareerError(409, "KNOWLEDGE_LIMIT", message);

export function knowledgeRouter({
  ai,
  vector,
  enqueue,
  ocrUrl,
}: KnowledgeTools = {}) {
  const router = Router();
  const limit = rateLimit({
    windowMs: 60_000,
    limit: 15,
    keyGenerator: (_req, res) => ownerOf(res),
    standardHeaders: "draft-7",
    legacyHeaders: false,
    message: { error: "RATE_LIMITED" },
  });
  async function checkAccount(owner: string) {
    if (await User.exists({ _id: owner })) return;
    await deleteKnowledgeData(owner);
    throw missing();
  }
  async function schedule(owner: string, id: string, revision: number) {
    try {
      if (enqueue) await enqueue(id, revision);
      else await ingestKnowledge(id, revision, vector, ocrUrl);
    } catch (error) {
      await markDocumentFailed(
        id,
        revision,
        error instanceof CareerError
          ? error.message
          : "The indexing service did not finish. Try replacing the document.",
      );
    }
    await checkAccount(owner);
  }
  async function readDocument(owner: string, docId: string) {
    const doc = await KnowledgeDocument.findOne({ _id: docId, owner })
      .select(docMeta)
      .lean();
    if (!doc) throw missing();
    return doc;
  }
  function inputFile(req: Request) {
    if (!req.file)
      throw new CareerError(
        400,
        "MISSING_FILE",
        "Choose a PDF, DOCX, TXT or Markdown document.",
      );
    const { title } = z
      .object({ title: name.optional() })
      .strict()
      .parse(req.body ?? {});
    const filename =
      req.file.originalname
        .split(/[\\/]/)
        .at(-1)
        ?.replace(/[\u0000-\u001f\u007f]/g, "")
        .slice(0, 180) || "document";
    const format = knowledgeFormat(filename, req.file.buffer);
    return {
      title: title ?? filename.slice(0, 120),
      filename,
      format,
      file: req.file.buffer,
    };
  }
  async function capDocuments(owner: string) {
    if ((await KnowledgeDocument.countDocuments({ owner })) >= 40)
      throw quota(
        "Remove a document before adding another. The library holds 40 documents.",
      );
  }
  router.get("/knowledge/options", (_req, res) =>
    res.json({
      answerMode: ai ? "ai" : "extractive",
      retrieval: vector ? "atlas" : "lexical",
    }),
  );
  router.get("/documents", async (_req, res) => {
    res.json(
      await KnowledgeDocument.find({ owner: ownerOf(res) })
        .select(docMeta)
        .sort({ updatedAt: -1, _id: -1 })
        .limit(40)
        .lean(),
    );
  });
  router.post("/documents/upload", limit, upload, async (req, res) => {
    const owner = ownerOf(res);
    const file = inputFile(req);
    await capDocuments(owner);
    const doc = await KnowledgeDocument.create({
      owner,
      ...file,
      revision: 1,
      status: "pending",
    });
    await schedule(owner, String(doc._id), 1);
    res
      .status(enqueue ? 202 : 201)
      .json(await readDocument(owner, String(doc._id)));
  });
  router.post("/documents/import-resume", limit, async (req, res) => {
    const owner = ownerOf(res);
    const { resumeId } = z.object({ resumeId: id }).strict().parse(req.body);
    const resume = await Resume.findOne({
      _id: resumeId,
      owner,
      status: "ready",
    })
      .select("format filename revision")
      .lean();
    if (!resume) throw missing();
    await capDocuments(owner);
    const doc = await KnowledgeDocument.create({
      owner,
      title: (resume.filename + " · resume v" + resume.revision).slice(0, 120),
      filename: resume.filename,
      status: "pending",
      format: resume.format,
      sourceResume: resume._id,
      revision: 1,
    });
    // Resume deletion can race with this import. The ingest worker checks again before reading.
    if (!(await Resume.exists({ _id: resumeId, owner }))) {
      await doc.deleteOne();
      throw missing();
    }
    await schedule(owner, String(doc._id), 1);
    res
      .status(enqueue ? 202 : 201)
      .json(await readDocument(owner, String(doc._id)));
  });
  for (const path of ["/documents/:id", "/documents/:id/status"])
    router.get(path, async (req, res) => {
      res.json(await readDocument(ownerOf(res), id.parse(req.params.id)));
    });
  router.patch("/documents/:id", async (req, res) => {
    const { title } = z.object({ title: name }).strict().parse(req.body);
    const doc = await KnowledgeDocument.findOneAndUpdate(
      { _id: id.parse(req.params.id), owner: ownerOf(res) },
      { $set: { title } },
      { returnDocument: "after" },
    )
      .select(docMeta)
      .lean();
    if (!doc) throw missing();
    res.json(doc);
  });
  router.put("/documents/:id/content", limit, upload, async (req, res) => {
    const owner = ownerOf(res),
      docId = id.parse(req.params.id);
    const previous = await readDocument(owner, docId);
    if (previous.sourceResume)
      throw new CareerError(
        409,
        "RESUME_LINKED",
        "Import a newer resume version to update this linked document.",
      );
    if (previous.status === "pending")
      throw new CareerError(
        409,
        "DOCUMENT_PENDING",
        "Wait for the current document version to finish.",
      );
    const input = inputFile(req);
    const doc = await KnowledgeDocument.findOneAndUpdate(
      {
        _id: docId,
        owner,
        revision: previous.revision,
        status: { $ne: "pending" },
      },
      {
        $set: { ...input, status: "pending" },
        $inc: { revision: 1 },
        $unset: { reason: 1, chunkCount: 1 },
      },
      { returnDocument: "after" },
    )
      .select(docMeta)
      .lean();
    if (!doc)
      throw new CareerError(
        409,
        "DOCUMENT_CHANGED",
        "The document changed. Refresh and try again.",
      );
    // Old revisions are no longer eligible for retrieval as soon as the revision changes.
    await KnowledgeChunk.deleteMany({
      owner,
      document: docId,
      revision: { $lt: doc.revision },
    });
    await schedule(owner, docId, doc.revision);
    res.status(enqueue ? 202 : 200).json(await readDocument(owner, docId));
  });
  router.delete("/documents/:id", async (req, res) => {
    const owner = ownerOf(res),
      docId = id.parse(req.params.id);
    if (
      !(await KnowledgeDocument.deleteOne({ _id: docId, owner })).deletedCount
    )
      throw missing();
    await KnowledgeChunk.deleteMany({ owner, document: docId });
    res.sendStatus(204);
  });
  router.get("/documents/:id/chunks/:chunkId", async (req, res) => {
    const owner = ownerOf(res),
      docId = id.parse(req.params.id);
    const doc = await readDocument(owner, docId);
    if (doc.status !== "ready") throw missing();
    const chunk = await KnowledgeChunk.findOne({
      _id: id.parse(req.params.chunkId),
      document: docId,
      owner,
      revision: doc.revision,
    })
      .select("ordinal revision text")
      .lean();
    if (!chunk) throw missing();
    res.json({ title: doc.title, ...chunk });
  });

  router.post("/chat/conversations", async (req, res) => {
    const owner = ownerOf(res);
    const { title } = z
      .object({ title: name.default("New conversation") })
      .strict()
      .parse(req.body ?? {});
    if ((await KnowledgeConversation.countDocuments({ owner })) >= 35)
      throw quota(
        "Delete a conversation before starting another. The limit is 35.",
      );
    const thread = await KnowledgeConversation.create({ owner, title });
    await checkAccount(owner);
    res
      .status(201)
      .json({ _id: thread._id, title, turns: [], updatedAt: thread.updatedAt });
  });
  router.get("/chat/conversations", async (_req, res) => {
    res.json(
      await KnowledgeConversation.find({ owner: ownerOf(res) })
        .select("title updatedAt")
        .sort({ updatedAt: -1, _id: -1 })
        .limit(35)
        .lean(),
    );
  });
  router.get("/chat/conversations/:id", async (req, res) => {
    const thread = await KnowledgeConversation.findOne({
      _id: id.parse(req.params.id),
      owner: ownerOf(res),
    })
      .select("title turns updatedAt")
      .lean();
    if (!thread) throw missing();
    res.json(thread);
  });
  router.patch("/chat/conversations/:id", async (req, res) => {
    const { title } = z.object({ title: name }).strict().parse(req.body);
    const thread = await KnowledgeConversation.findOneAndUpdate(
      { _id: id.parse(req.params.id), owner: ownerOf(res) },
      { $set: { title } },
      { returnDocument: "after" },
    )
      .select("title updatedAt")
      .lean();
    if (!thread) throw missing();
    res.json(thread);
  });
  router.delete("/chat/conversations/:id", async (req, res) => {
    if (
      !(
        await KnowledgeConversation.deleteOne({
          _id: id.parse(req.params.id),
          owner: ownerOf(res),
        })
      ).deletedCount
    )
      throw missing();
    res.sendStatus(204);
  });
  router.patch(
    "/chat/conversations/:id/messages/:turnId/feedback",
    async (req, res) => {
      const { feedback } = z
        .object({ feedback: z.enum(["helpful", "unhelpful"]).nullable() })
        .strict()
        .parse(req.body);
      const updated = await KnowledgeConversation.updateOne(
        {
          _id: id.parse(req.params.id),
          owner: ownerOf(res),
          "turns.requestId": uuid.parse(req.params.turnId),
        },
        { $set: { "turns.$.feedback": feedback } },
      );
      if (!updated.matchedCount) throw missing();
      res.sendStatus(204);
    },
  );

  function sse(res: Response) {
    res.status(200).set({
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-store, no-transform",
      "X-Accel-Buffering": "no",
    });
    res.flushHeaders();
    return (event: string, data: unknown) => {
      if (!res.destroyed)
        res.write(
          "event: " + event + "\ndata: " + JSON.stringify(data) + "\n\n",
        );
    };
  }

  async function generate(req: Request, res: Response, retry: boolean) {
    const owner = ownerOf(res),
      threadId = id.parse(req.params.id);
    const original = await KnowledgeConversation.findOne({
      _id: threadId,
      owner,
    })
      .select("turns")
      .lean();
    if (!original) throw missing();
    const payload = retry ? regenerate.parse(req.body) : ask.parse(req.body);
    const saved = original.turns.find(
      (turn) => turn.requestId === payload.requestId,
    );
    if (saved) {
      if (
        "question" in payload &&
        (saved.question !== payload.question ||
          JSON.stringify(saved.documentIds ?? null) !==
            JSON.stringify(payload.documentIds ?? null))
      )
        throw new CareerError(
          409,
          "REQUEST_ID_REUSED",
          "This request identifier belongs to another question.",
        );
      sse(res)("done", saved);
      res.end();
      return;
    }
    const last = original.turns.at(-1);
    if ("turnId" in payload && last?.requestId !== payload.turnId)
      throw new CareerError(
        409,
        "CHAT_CHANGED",
        "You can regenerate the latest answer.",
      );
    const requestId = payload.requestId;
    const lease = randomUUID();
    const thread = await KnowledgeConversation.findOneAndUpdate(
      {
        _id: threadId,
        owner,
        $or: [{ busyUntil: null }, { busyUntil: { $lte: new Date() } }],
      },
      { $set: { busyId: lease, busyUntil: new Date(Date.now() + 45_000) } },
      { returnDocument: "after", timestamps: false },
    )
      .select("title turns")
      .lean();
    if (!thread) throw busy();
    const controller = new AbortController();
    const deadline = setTimeout(() => controller.abort(), 39_000);
    const close = () => controller.abort();
    res.once("close", close);
    let emit: ReturnType<typeof sse> | undefined;
    try {
      if (res.destroyed) return;
      const previous = thread.turns.at(-1);
      const repeated = thread.turns.find(
        (turn) => turn.requestId === requestId,
      );
      emit = sse(res);
      if (repeated) {
        if (
          "question" in payload &&
          (repeated.question !== payload.question ||
            JSON.stringify(repeated.documentIds ?? null) !==
              JSON.stringify(payload.documentIds ?? null))
        )
          throw new CareerError(
            409,
            "REQUEST_ID_REUSED",
            "This request identifier belongs to another question.",
          );
        emit("done", repeated);
        return;
      }
      if (
        "turnId" in payload &&
        (!previous || previous.requestId !== payload.turnId)
      ) {
        throw new CareerError(
          409,
          "CHAT_CHANGED",
          "The conversation changed. Refresh and try again.",
        );
      }
      const question =
        "question" in payload ? payload.question : previous!.question;
      const documentIds =
        ("question" in payload ? payload.documentIds : previous!.documentIds) ??
        undefined;
      let query = contextualQuery(
        question,
        (retry ? thread.turns.at(-2) : previous)?.question,
      );
      if (enabled("REWRITE") && ai) {
        const history = thread.turns
          .slice(retry ? -4 : -3, retry ? -1 : undefined)
          .filter(
            (t) =>
              JSON.stringify(t.documentIds ?? []) ===
              JSON.stringify(documentIds ?? []),
          )
          .map((t) => t.question);
        if (history.length) {
          try {
            const rewritten = await ai(
              owner,
              "Rewrite the final question as a standalone search query. Use earlier questions only to resolve references. Do not answer.",
              { history, question },
              z.object({ query: z.string().min(3).max(1200) }),
              controller.signal,
            );
            query = rewritten.query;
          } catch {
            controller.signal.throwIfAborted();
          }
        }
      }
      emit("status", { message: "Looking for relevant passages…" });
      const { sources, retrieval } = await retrieve(
        owner,
        query,
        documentIds,
        vector,
        controller.signal,
      );
      if (ai && sources.length)
        emit("status", { message: "Checking the answer against sources…" });
      const answer = await groundAnswer(
        owner,
        question,
        query,
        sources,
        ai,
        controller.signal,
      );
      const revisions = new Map(
        answer.citations.map((item) => [item.documentId, item.revision]),
      );
      if (revisions.size) {
        const stillActive = await KnowledgeDocument.countDocuments({
          owner,
          status: "ready",
          $or: [...revisions].map(([_id, revision]) => ({ _id, revision })),
        });
        if (stillActive !== revisions.size)
          throw new CareerError(
            409,
            "SOURCE_CHANGED",
            "A source changed while answering. Ask again to use the current versions.",
          );
      }
      controller.signal.throwIfAborted();
      const turn = {
        requestId,
        question,
        documentIds,
        retrieval,
        createdAt: new Date(),
        ...answer,
      };
      const result = await KnowledgeConversation.updateOne(
        { _id: threadId, owner, busyId: lease },
        retry
          ? {
              $set: { ["turns." + (thread.turns.length - 1)]: turn },
              $unset: { busyId: 1, busyUntil: 1 },
            }
          : {
              $push: { turns: { $each: [turn], $slice: -40 } },
              $unset: { busyId: 1, busyUntil: 1 },
            },
      );
      if (!result.matchedCount) throw missing();
      // Release only complete, citation-checked text to the client.
      const characters = Array.from(answer.answer);
      for (let cursor = 0; cursor < characters.length; cursor += 40) {
        emit("delta", { text: characters.slice(cursor, cursor + 40).join("") });
        await wait(6, undefined, { signal: controller.signal });
      }
      emit("done", turn);
    } catch (error) {
      if (!res.destroyed && emit)
        emit("error", {
          code: controller.signal.aborted
            ? "CHAT_TIMEOUT"
            : error instanceof CareerError
              ? error.code
              : "CHAT_FAILED",
          message: controller.signal.aborted
            ? "The response timed out. Try again."
            : error instanceof CareerError
              ? error.message
              : "The answer could not be completed. Try again.",
        });
      else if (!emit) throw error;
    } finally {
      clearTimeout(deadline);
      res.off("close", close);
      if (emit && !res.destroyed) res.end();
      await KnowledgeConversation.updateOne(
        { _id: threadId, owner, busyId: lease },
        { $unset: { busyId: 1, busyUntil: 1 } },
        { timestamps: false },
      );
    }
  }
  router.post("/chat/conversations/:id/messages", limit, (req, res) =>
    generate(req, res, false),
  );
  router.post("/chat/conversations/:id/regenerate", limit, (req, res) =>
    generate(req, res, true),
  );
  return router;
}
