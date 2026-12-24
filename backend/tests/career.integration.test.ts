import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import mongoose from "mongoose";
import PDFDocument from "pdfkit";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import pino from "pino";
import { createResumeQueue } from "../src/modules/career/queue";
import { createApp } from "../src/app";
import { parseSettings } from "../src/config/env";
import {
  AiUsage,
  Interview,
  Match,
  Report,
  Resume,
} from "../src/modules/career/models";
import { User, Session } from "../src/modules/users/models";

const uri = process.env.TEST_MONGODB_URI;
function pdfFixture(): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const parts: Buffer[] = [];
    const pdf = new PDFDocument();
    pdf.on("data", (part) => parts.push(part));
    pdf.on("end", () => resolve(Buffer.concat(parts)));
    pdf.on("error", reject);
    pdf.text(
      "Candidate Example\nExperience\nBuilt and tested TypeScript services. Reduced response time by 25%.\nSkills\nTypeScript and SQL",
    );
    pdf.end();
  });
}
describe.skipIf(!uri)("Career Phase 3 API", () => {
  const dbName = "careerforge_career_" + randomUUID().replaceAll("-", "");
  const app = createApp(
    parseSettings({
      FRONTEND_URL: "http://localhost:5173",
      MONGODB_URI: uri ?? "mongodb://localhost/test",
      JWT_ACCESS_SECRET: "m".repeat(40),
      JWT_REFRESH_SECRET: "n".repeat(40),
    }),
    async () => true,
  );
  beforeAll(async () => {
    await mongoose.connect(uri!, { dbName, serverSelectionTimeoutMS: 5000 });
    await Promise.all([
      User.init(),
      Session.init(),
      Resume.init(),
      Report.init(),
      Match.init(),
      Interview.init(),
      AiUsage.init(),
    ]);
  });
  afterAll(async () => {
    if (mongoose.connection.name === dbName)
      await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });
  async function session(email: string) {
    const password = "phase-three-synthetic";
    await request(app)
      .post("/api/v1/auth/register")
      .send({ email, password, name: "Career Tester" })
      .expect(201);
    const result = await request(app)
      .post("/api/v1/auth/login")
      .send({ email, password })
      .expect(200);
    return "Bearer " + result.body.accessToken;
  }
  it.skipIf(!process.env.TEST_REDIS_URL)(
    "extracts an uploaded document with BullMQ on disposable Redis",
    async () => {
      const queue = createResumeQueue(
        process.env.TEST_REDIS_URL!,
        pino({ level: "silent" }),
      );
      try {
        const owner = await User.create({
          email: "queue@example.test",
          name: "Queue Test",
        });
        const file = await readFile(
          new URL("./fixtures/sample-resume.docx", import.meta.url),
        );
        const resume = await Resume.create({
          owner: owner._id,
          family: new mongoose.Types.ObjectId(),
          revision: 1,
          filename: "queue.docx",
          size: file.length,
          format: "docx",
          status: "pending",
          file,
        });
        await queue.enqueue(String(resume._id));
        await vi.waitFor(
          async () => {
            const processed = await Resume.findById(resume._id)
              .select("+file +text")
              .lean();
            expect(processed?.status).toBe("ready");
            expect(processed?.text).toContain("TypeScript");
            expect(processed?.file).toBeUndefined();
          },
          { timeout: 12000, interval: 200 },
        );
      } finally {
        await queue.close();
      }
    },
    20000,
  );
  it("processes and versions uploads, saves and exports analyses, and isolates job-match evidence", async () => {
    const auth = await session("documents@example.test");
    const stranger = await session("stranger@example.test");
    const pdf = await pdfFixture();
    await request(app).get("/api/v1/resumes").expect(401);
    await request(app)
      .post("/api/v1/resumes/upload")
      .set("Authorization", auth)
      .attach("file", Buffer.from("not PDF"), "invalid.pdf")
      .expect(400);
    const first = await request(app)
      .post("/api/v1/resumes/upload")
      .set("Authorization", auth)
      .attach("file", pdf, "first.pdf")
      .expect(201);
    expect(first.body.status).toBe("ready");
    const rule = await request(app)
      .post("/api/v1/resumes/" + first.body._id + "/analyze")
      .set("Authorization", auth)
      .expect(201);
    expect(rule.body.source).toBe("rules");
    expect(rule.body.criteria).toHaveLength(8);
    await request(app)
      .get("/api/v1/resumes/" + first.body._id + "/export")
      .set("Authorization", auth)
      .expect("Content-Type", /pdf/)
      .expect(200);
    await request(app)
      .get("/api/v1/resumes/" + first.body._id)
      .set("Authorization", stranger)
      .expect(404);
    const docx = await readFile(
      new URL("./fixtures/sample-resume.docx", import.meta.url),
    );
    const second = await request(app)
      .post("/api/v1/resumes/upload")
      .set("Authorization", auth)
      .field("versionOf", first.body._id)
      .attach("file", docx, "second.docx")
      .expect(201);
    expect(second.body).toMatchObject({
      revision: 2,
      status: "ready",
      family: first.body.family,
    });
    const body = {
      resumeId: second.body._id,
      title: "Backend engineer",
      description:
        "Required skills: TypeScript and Java.\nPreferred: Kubernetes. Bachelor degree.",
    };
    await request(app)
      .post("/api/v1/jobs/match")
      .set("Authorization", stranger)
      .send(body)
      .expect(404);
    const match = await request(app)
      .post("/api/v1/jobs/match")
      .set("Authorization", auth)
      .send(body)
      .expect(201);
    expect(match.body.checks).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          skill: "TypeScript",
          evidence: expect.stringContaining("TypeScript"),
        }),
      ]),
    );
    expect(match.body.description).toBeUndefined();
    if (process.env.CF_TEST_LAB === "1") {
      const url = "/api/v1/jobs/matches/" + match.body._id + "/practice";
      await request(app)
        .post(url)
        .set("Authorization", stranger)
        .send({})
        .expect(404);
      await request(app)
        .post(url)
        .set("Authorization", auth)
        .send({ company: "Example" })
        .expect(403);
      const saved = await request(app)
        .post(url)
        .set("Authorization", auth)
        .send({})
        .expect(200);
      expect(saved.body.question).toBeTruthy();
      const restored = await request(app)
        .get(url)
        .set("Authorization", auth)
        .expect(200);
      expect(restored.body).toEqual(saved.body);
      await request(app).get(url).set("Authorization", stranger).expect(404);
    }
    await request(app)
      .get("/api/v1/jobs/matches/" + match.body._id)
      .set("Authorization", stranger)
      .expect(404);
    await request(app)
      .delete("/api/v1/resumes/" + second.body._id)
      .set("Authorization", auth)
      .expect(204);
    await request(app)
      .get("/api/v1/jobs/matches/" + match.body._id)
      .set("Authorization", auth)
      .expect(404);
  }, 40000);
  it("resumes a persisted interview and prevents duplicate turn commits", async () => {
    const auth = await session("interview@example.test");
    const start = await request(app)
      .post("/api/v1/interviews/start")
      .set("Authorization", auth)
      .send({ role: "Engineer", category: "technical", level: "mid", total: 3 })
      .expect(201);
    const path = "/api/v1/interviews/" + start.body._id;
    const answer =
      "First I tested the implementation because the change affected response time. The result improved by 20 percent.";
    const burst = await Promise.all(
      [0, 0].map((position) =>
        request(app)
          .post(path + "/answer")
          .set("Authorization", auth)
          .send({ position, answer }),
      ),
    );
    expect(burst.map((result) => result.status).sort()).toEqual([200, 409]);
    await request(app)
      .get(path)
      .set("Authorization", auth)
      .expect(200)
      .expect((response) => expect(response.body.position).toBe(1));
    for (const position of [1, 2])
      await request(app)
        .post(path + "/answer")
        .set("Authorization", auth)
        .send({ position, answer })
        .expect(200);
    const report = await request(app)
      .get(path + "/report")
      .set("Authorization", auth)
      .expect(200);
    expect(report.body.interview.turns).toHaveLength(3);
    expect(report.body.overall).toBeGreaterThan(0);
    const dashboard = await request(app)
      .get("/api/v1/career/dashboard")
      .set("Authorization", auth)
      .expect(200);
    expect(dashboard.body).toMatchObject({ interviews: 1, mode: "practice" });
    await request(app)
      .delete("/api/v1/users/me")
      .set("Authorization", auth)
      .send({ password: "phase-three-synthetic" })
      .expect(204);
    expect(await Interview.exists({ _id: start.body._id })).toBeNull();
  }, 30000);
});
