import { randomUUID } from "node:crypto";
import mongoose from "mongoose";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../src/app";
import { parseSettings } from "../src/config/env";
import {
  Application,
  Communication,
  PlannerNotice,
  ResumeDraft,
  Roadmap,
} from "../src/modules/planner/models";
import {
  collectPlannerNotices,
  deliverPlannerEmails,
  utcDay,
} from "../src/modules/planner/notifications";
import { Session, User } from "../src/modules/users/models";

const uri = process.env.TEST_MONGODB_URI;
const password = "planner-synthetic-password";
describe.skipIf(!uri)("Phase 5 career planning", () => {
  const dbName = "careerforge_planner_" + randomUUID().replaceAll("-", "");
  const config = parseSettings({
    FRONTEND_URL: "http://localhost:5173",
    MONGODB_URI: uri ?? "mongodb://localhost/test",
    JWT_ACCESS_SECRET: "p".repeat(40),
    JWT_REFRESH_SECRET: "q".repeat(40),
  });
  const app = createApp(config, async () => true);
  beforeAll(async () => {
    await mongoose.connect(uri!, { dbName, serverSelectionTimeoutMS: 5000 });
    await Promise.all([
      User.init(),
      Session.init(),
      Application.init(),
      Communication.init(),
      PlannerNotice.init(),
      ResumeDraft.init(),
      Roadmap.init(),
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
      .send({ name: "Planner Tester", email, password })
      .expect(201);
    const result = await request(app)
      .post("/api/v1/auth/login")
      .send({ email, password })
      .expect(200);
    return "Bearer " + result.body.accessToken;
  }
  it("shares an application between native and browser sessions for the same account", async () => {
    const email = "planner-parity@example.test";
    const browser = await login(email);
    const native = await request(app)
      .post("/api/v1/auth/login")
      .set("X-CareerForge-Client", "mobile")
      .send({ email, password })
      .expect(200);
    const application = await request(app)
      .post("/api/v1/applications")
      .auth(native.body.accessToken, { type: "bearer" })
      .send({ company: "Example Works", role: "Mobile Engineer" })
      .expect(201);
    const url = "/api/v1/applications/" + application.body._id;
    await request(app)
      .patch(url)
      .set("Authorization", browser)
      .send({ revision: application.body.revision, status: "applied" })
      .expect(200);
    const restored = await request(app)
      .post("/api/v1/auth/refresh")
      .set("X-CareerForge-Client", "mobile")
      .send({ refreshToken: native.body.refreshToken })
      .expect(200);
    await request(app)
      .get(url)
      .auth(restored.body.accessToken, { type: "bearer" })
      .expect(200)
      .expect(({ body }) => {
        expect(body.revision).toBe(application.body.revision + 1);
        expect(body.status).toBe("applied");
      });
  });
  it("keeps the tracker private, records transitions, protects exports and deduplicates reminders", async () => {
    const email = "tracker@example.test",
      owner = await login(email);
    const stranger = await login("tracker-stranger@example.test");
    const today = utcDay();
    await request(app).get("/api/v1/applications").expect(401);
    const item = await request(app)
      .post("/api/v1/applications")
      .set("Authorization", owner)
      .send({
        company: "Example Works",
        role: "Frontend Engineer",
        followUpOn: today,
        interviewOn: today,
        notes: "=SUM(1,2)",
      })
      .expect(201);
    const url = "/api/v1/applications/" + item.body._id;
    await request(app).get(url).set("Authorization", stranger).expect(404);
    await request(app)
      .patch(url)
      .set("Authorization", stranger)
      .send({ revision: 1, status: "applied" })
      .expect(404);
    const changed = await request(app)
      .patch(url)
      .set("Authorization", owner)
      .send({ revision: 1, status: "interview-scheduled" })
      .expect(200);
    expect(
      changed.body.history.map((entry: { status: string }) => entry.status),
    ).toEqual(["saved", "interview-scheduled"]);
    await request(app)
      .patch(url)
      .set("Authorization", owner)
      .send({ revision: 1, status: "withdrawn" })
      .expect(409);
    const ownerRecord = await User.findOne({ email });
    await Promise.all([
      collectPlannerNotices(String(ownerRecord!._id)),
      collectPlannerNotices(String(ownerRecord!._id)),
    ]);
    const notices = await request(app)
      .get("/api/v1/notifications")
      .set("Authorization", owner)
      .expect(200);
    expect(notices.body).toHaveLength(2);
    await request(app)
      .patch("/api/v1/notifications/preferences")
      .set("Authorization", owner)
      .send({ email: true })
      .expect(409);
    await User.updateOne(
      { _id: ownerRecord!._id },
      { $set: { emailVerifiedAt: new Date() } },
    );
    await request(app)
      .patch("/api/v1/notifications/preferences")
      .set("Authorization", owner)
      .send({ email: true })
      .expect(204);
    const notifications = await PlannerNotice.find({ owner: ownerRecord!._id })
      .select("key")
      .lean();
    const sent: string[] = [];
    const send = async (mail: { to: string; text: string }) => {
      expect(mail.to).toBe(email);
      sent.push(mail.text);
    };
    const keys = notifications.map((item) => item.key);
    await Promise.all([
      deliverPlannerEmails(
        String(ownerRecord!._id),
        keys,
        send,
        config.FRONTEND_URL,
      ),
      deliverPlannerEmails(
        String(ownerRecord!._id),
        keys,
        send,
        config.FRONTEND_URL,
      ),
    ]);
    expect(sent).toHaveLength(2);
    await request(app)
      .patch("/api/v1/notifications/" + notices.body[0]._id + "/read")
      .set("Authorization", stranger)
      .expect(404);
    await request(app)
      .patch("/api/v1/notifications/read-all")
      .set("Authorization", owner)
      .expect(204);
    expect(
      await PlannerNotice.countDocuments({
        owner: ownerRecord!._id,
        readAt: null,
      }),
    ).toBe(0);
    const listing = await request(app)
      .get("/api/v1/applications")
      .query({ q: "example", status: "interview-scheduled" })
      .set("Authorization", owner)
      .expect(200);
    expect(listing.body.total).toBe(1);
    const calendar = await request(app)
      .get("/api/v1/applications/calendar")
      .query({ month: today.slice(0, 7) })
      .set("Authorization", owner)
      .expect(200);
    expect(calendar.body).toHaveLength(1);
    const csv = await request(app)
      .get("/api/v1/applications/export")
      .set("Authorization", owner)
      .expect(200);
    expect(csv.text).toContain("'=SUM(1,2)");
    await request(app)
      .get("/api/v1/planner/dashboard")
      .set("Authorization", owner)
      .expect(200)
      .expect((response) => expect(response.body.breakdown[0].count).toBe(1));
    const draft = await request(app)
      .post("/api/v1/communications/generate")
      .set("Authorization", owner)
      .send({
        kind: "interview-follow-up",
        tone: "professional",
        applicationId: item.body._id,
      })
      .expect(201);
    expect(draft.body.body).toContain("Example Works");
    await request(app)
      .patch("/api/v1/communications/" + draft.body._id)
      .set("Authorization", owner)
      .send({ favorite: true, body: "Edited draft" })
      .expect(200);
    await request(app)
      .post("/api/v1/communications/generate")
      .set("Authorization", stranger)
      .send({
        kind: "interview-follow-up",
        tone: "professional",
        applicationId: item.body._id,
      })
      .expect(404);
  }, 30000);
  it("saves resume revisions and both exports, tracks plan completion and erases the account's records", async () => {
    const email = "draft-builder@example.test",
      auth = await login(email);
    const content = {
      label: "Designer resume",
      template: "modern",
      name: "Taylor",
      headline: "Developer",
      contact: "taylor@example.test",
      sections: [
        {
          id: randomUUID(),
          heading: "Experience",
          body: "Built a dashboard using React.",
        },
      ],
    };
    const draft = await request(app)
      .post("/api/v1/resume-drafts")
      .set("Authorization", auth)
      .send(content)
      .expect(201);
    const path = "/api/v1/resume-drafts/" + draft.body._id;
    const saved = await request(app)
      .put(path)
      .set("Authorization", auth)
      .send({
        revision: 1,
        content: { ...content, headline: "Frontend Developer" },
      })
      .expect(200);
    expect(saved.body.revision).toBe(2);
    expect(saved.body.history[0].content.headline).toBe("Developer");
    await request(app)
      .get(path + "/export/pdf")
      .set("Authorization", auth)
      .expect("Content-Type", /pdf/)
      .expect(200);
    await request(app)
      .get(path + "/export/docx")
      .set("Authorization", auth)
      .expect("Content-Type", /wordprocessingml/)
      .expect(200);
    await request(app)
      .post(path + "/duplicate")
      .set("Authorization", auth)
      .expect(201);
    const plan = await request(app)
      .post("/api/v1/roadmaps/generate")
      .set("Authorization", auth)
      .send({
        role: "Frontend Developer",
        skills: ["JavaScript"],
        weeklyHours: 4,
      })
      .expect(201);
    const progressed = await request(app)
      .patch("/api/v1/roadmaps/" + plan.body._id + "/progress")
      .set("Authorization", auth)
      .send({ stepId: plan.body.steps[0].id, completed: true })
      .expect(200);
    expect(progressed.body.steps[0].completedAt).toBeTruthy();
    const exported = await request(app)
      .get("/api/v1/users/me/export")
      .set("Authorization", auth)
      .expect(200);
    expect(exported.body.planner.resumeDrafts).toHaveLength(2);
    const owner = await User.findOne({ email });
    await request(app)
      .delete("/api/v1/users/me")
      .set("Authorization", auth)
      .send({ password })
      .expect(204);
    expect(await Roadmap.countDocuments({ owner: owner!._id })).toBe(0);
    expect(await ResumeDraft.countDocuments({ owner: owner!._id })).toBe(0);
  }, 28000);
});
