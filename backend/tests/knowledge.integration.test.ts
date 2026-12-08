import { randomUUID } from "node:crypto";
import mongoose from "mongoose";
import pino from "pino";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app";
import { parseSettings } from "../src/config/env";
import { Resume } from "../src/modules/career/models";
import type { StructuredAI } from "../src/modules/career/ai";
import { User, Session } from "../src/modules/users/models";
import {
  KnowledgeChunk,
  KnowledgeConversation,
  KnowledgeDocument,
} from "../src/modules/knowledge/models";
import { createKnowledgeQueue } from "../src/modules/knowledge/queue";

const uri = process.env.TEST_MONGODB_URI;
const password = "synthetic-knowledge-password";
const turn = (response: { text: string }) =>
  JSON.parse(/event: done\ndata: (.+)/.exec(response.text)?.[1] ?? "null");
describe.skipIf(!uri)("private knowledge API", () => {
  const dbName = "careerforge_knowledge_" + randomUUID().replaceAll("-", "");
  const cfg = parseSettings({
    FRONTEND_URL: "http://localhost:5173",
    MONGODB_URI: uri ?? "mongodb://localhost/example",
    JWT_ACCESS_SECRET: "k".repeat(40),
    JWT_REFRESH_SECRET: "j".repeat(40),
  });
  const app = createApp(cfg, async () => true);
  beforeAll(async () => {
    await mongoose.connect(uri!, { dbName, serverSelectionTimeoutMS: 5000 });
    await Promise.all([
      User.init(),
      Session.init(),
      Resume.init(),
      KnowledgeDocument.init(),
      KnowledgeChunk.init(),
      KnowledgeConversation.init(),
    ]);
  });
  afterAll(async () => {
    if (mongoose.connection.name === dbName)
      await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });
  async function login(email: string) {
    await request(app)
      .post("/api/v1/auth/register")
      .send({ name: "Knowledge Tester", email, password })
      .expect(201);
    const result = await request(app)
      .post("/api/v1/auth/login")
      .send({ email, password })
      .expect(200);
    return "Bearer " + result.body.accessToken;
  }
  function upload(auth: string, text: string, filename = "notes.md") {
    return request(app)
      .post("/api/v1/documents/upload")
      .set("Authorization", auth)
      .attach("file", Buffer.from(text), filename);
  }
  async function conversation(auth: string) {
    const result = await request(app)
      .post("/api/v1/chat/conversations")
      .set("Authorization", auth)
      .send({ title: "Private practice" })
      .expect(201);
    return "/api/v1/chat/conversations/" + result.body._id;
  }
  it("streams cited answers, deduplicates retries and revokes passages when versions change", async () => {
    const auth = await login("knowledge-owner@example.test");
    const stranger = await login("knowledge-stranger@example.test");
    await request(app).get("/api/v1/documents").expect(401);
    const doc = await upload(
      auth,
      "# Backups\nOur PostgreSQL backup schedule is Tuesday at 03:00 UTC.",
    ).expect(201);
    expect(doc.body.status).toBe("ready");
    expect(doc.body.file).toBeUndefined();
    expect(
      (await KnowledgeDocument.findById(doc.body._id).select("+file"))?.file,
    ).toBeUndefined();
    await upload(
      stranger,
      "# Backups\nOur PostgreSQL backup schedule includes the secret marker HIDDEN-42.",
    ).expect(201);
    const thread = await conversation(auth);
    const payload = {
      requestId: randomUUID(),
      question: "What is the PostgreSQL backup schedule?",
    };
    const response = await request(app)
      .post(thread + "/messages")
      .set("Authorization", auth)
      .send(payload)
      .expect(200);
    expect(response.headers["content-type"]).toMatch(/text\/event-stream/);
    expect(response.text).toContain("event: delta");
    expect(response.text).not.toContain("HIDDEN-42");
    const first = turn(response);
    expect(first.answer).toContain("Tuesday");
    const citation = first.citations[0];
    const source =
      "/api/v1/documents/" +
      citation.documentId +
      "/chunks/" +
      citation.chunkId;
    await request(app).get(source).set("Authorization", stranger).expect(404);
    await request(app).get(source).set("Authorization", auth).expect(200);
    await request(app).get(thread).set("Authorization", stranger).expect(404);
    const replay = await request(app)
      .post(thread + "/messages")
      .set("Authorization", auth)
      .send(payload)
      .expect(200);
    expect(turn(replay).requestId).toBe(first.requestId);
    await request(app)
      .post(thread + "/messages")
      .set("Authorization", auth)
      .send({ ...payload, question: "Different question?" })
      .expect(409);
    await request(app)
      .patch(thread + "/messages/" + first.requestId + "/feedback")
      .set("Authorization", auth)
      .send({ feedback: "helpful" })
      .expect(204);
    await request(app)
      .patch(thread)
      .set("Authorization", auth)
      .send({ title: "Backup facts" })
      .expect(200);
    const renamed = await request(app)
      .patch("/api/v1/documents/" + doc.body._id)
      .set("Authorization", auth)
      .send({ title: "Operations guide" })
      .expect(200);
    expect(renamed.body.title).toBe("Operations guide");
    const replaced = await request(app)
      .put("/api/v1/documents/" + doc.body._id + "/content")
      .set("Authorization", auth)
      .attach(
        "file",
        Buffer.from("PostgreSQL backup schedule: Friday at 05:00 UTC."),
        "updated.txt",
      )
      .expect(200);
    expect(replaced.body.revision).toBe(2);
    await request(app).get(source).set("Authorization", auth).expect(404);
    const regenerated = await request(app)
      .post(thread + "/regenerate")
      .set("Authorization", auth)
      .send({ requestId: randomUUID(), turnId: first.requestId })
      .expect(200);
    expect(turn(regenerated).answer).toContain("Friday");
    const history = await request(app)
      .get(thread)
      .set("Authorization", auth)
      .expect(200);
    expect(history.body.turns).toHaveLength(1);
    expect(history.body.title).toBe("Backup facts");
    await request(app)
      .delete("/api/v1/documents/" + doc.body._id)
      .set("Authorization", auth)
      .expect(204);
    expect(
      await KnowledgeChunk.countDocuments({ document: doc.body._id }),
    ).toBe(0);
    const empty = await request(app)
      .post(thread + "/messages")
      .set("Authorization", auth)
      .send({
        requestId: randomUUID(),
        question: "What is the backup schedule?",
      })
      .expect(200);
    expect(turn(empty).citations).toEqual([]);
    await request(app).delete(thread).set("Authorization", auth).expect(204);
  }, 35000);
  it("removes imported resume passages and all knowledge data upon account deletion", async () => {
    const email = "knowledge-import@example.test";
    const auth = await login(email);
    const account = await User.findOne({ email });
    const resume = await Resume.create({
      owner: account!._id,
      family: new mongoose.Types.ObjectId(),
      revision: 1,
      filename: "resume.pdf",
      size: 90,
      format: "pdf",
      status: "ready",
      text: "Experience: evaluated backend platforms and managed a successful cloud migration.",
    });
    const imported = await request(app)
      .post("/api/v1/documents/import-resume")
      .set("Authorization", auth)
      .send({ resumeId: String(resume._id) })
      .expect(201);
    expect(imported.body.status).toBe("ready");
    await request(app)
      .delete("/api/v1/resumes/" + resume._id)
      .set("Authorization", auth)
      .expect(204);
    expect(
      await KnowledgeDocument.exists({ _id: imported.body._id }),
    ).toBeNull();
    await upload(
      auth,
      "This document is private and must be erased with this account.",
      "notes.txt",
    ).expect(201);
    await conversation(auth);
    const exported = await request(app)
      .get("/api/v1/users/me/export")
      .set("Authorization", auth)
      .expect(200);
    expect(exported.body.knowledge.chunks).toHaveLength(1);
    expect(exported.body.knowledge.chunks[0].vector).toBeUndefined();
    await request(app)
      .delete("/api/v1/users/me")
      .set("Authorization", auth)
      .send({ password })
      .expect(204);
    expect(await KnowledgeChunk.countDocuments({ owner: account!._id })).toBe(
      0,
    );
    expect(
      await KnowledgeConversation.countDocuments({ owner: account!._id }),
    ).toBe(0);
  }, 25000);
  it("rejects parallel answers on the same thread while the provider is running", async () => {
    const auth = await login("knowledge-lease@example.test");
    await upload(
      auth,
      "The PostgreSQL upgrade is scheduled on Friday and requires a rollback plan.",
    ).expect(201);
    const thread = await conversation(auth);
    let enter!: () => void, release!: () => void;
    const started = new Promise<void>((resolve) => (enter = resolve));
    const gate = new Promise<void>((resolve) => (release = resolve));
    const ai: StructuredAI = async (_owner, _task, _data, schema) => {
      enter();
      await gate;
      return schema.parse({
        answer: "The upgrade is scheduled on Friday.",
        sources: [1],
      });
    };
    const delayed = createApp(cfg, async () => true, undefined, undefined, {
      knowledge: { ai },
    });
    const payload = {
      requestId: randomUUID(),
      question: "When is the PostgreSQL upgrade scheduled?",
    };
    const running = request(delayed)
      .post(thread + "/messages")
      .set("Authorization", auth)
      .send(payload)
      .expect(200)
      .then((result) => result);
    try {
      await started;
      await request(delayed)
        .post(thread + "/messages")
        .set("Authorization", auth)
        .send({ ...payload, requestId: randomUUID() })
        .expect(409);
    } finally {
      release();
    }
    expect(turn(await running).answer).toContain("Friday");
  }, 20000);
  it.skipIf(!process.env.TEST_REDIS_URL)(
    "indexes a knowledge document through BullMQ",
    async () => {
      const queue = createKnowledgeQueue(
        process.env.TEST_REDIS_URL!,
        pino({ level: "silent" }),
        undefined,
        "knowledge-test-" + randomUUID(),
      );
      try {
        const owner = await User.create({
          name: "Worker",
          email: "knowledge-queue@example.test",
        });
        const doc = await KnowledgeDocument.create({
          owner: owner._id,
          title: "Worker",
          filename: "worker.txt",
          format: "txt",
          status: "pending",
          revision: 1,
          file: Buffer.from(
            "This queued document describes how to validate deployments and check the results.",
          ),
        });
        await queue.enqueue(String(doc._id), 1);
        await vi.waitFor(
          async () => {
            expect(
              (await KnowledgeDocument.findById(doc._id).lean())?.status,
            ).toBe("ready");
            expect(
              await KnowledgeChunk.countDocuments({ document: doc._id }),
            ).toBe(1);
          },
          { timeout: 10000, interval: 200 },
        );
      } finally {
        await queue.close();
      }
    },
    20000,
  );
});
