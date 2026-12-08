import { randomUUID } from "node:crypto";
import mongoose from "mongoose";
import request from "supertest";
import { afterAll, beforeAll, expect, it, describe, vi } from "vitest";
import type { Mail } from "../src/modules/auth/mail";
import { createHash } from "node:crypto";
import sharp from "sharp";
import { createApp } from "../src/app";
import { User, Session } from "../src/modules/users/models";
import { parseSettings } from "../src/config/env";

const uri = process.env.TEST_MONGODB_URI;
describe.skipIf(!uri)("MongoDB account lifecycle", () => {
  const database = "careerforge_test_" + randomUUID().replaceAll("-", "");
  const settings = parseSettings({
    MONGODB_URI: uri || "mongodb://localhost/test",
    REDIS_URL: "redis://localhost",
    FRONTEND_URL: "http://localhost:5173",
    JWT_ACCESS_SECRET: "t".repeat(40),
    JWT_REFRESH_SECRET: "r".repeat(40),
  });
  const app = createApp(settings, async () => true);
  const outbox: Mail[] = [];
  const emailApp = createApp(
    settings,
    async () => true,
    undefined,
    async (mail) => {
      outbox.push(mail);
    },
  );
  async function linkToken(to: string, subject: string) {
    return vi.waitFor(
      () => {
        const mail = outbox.find(
          (item) => item.to === to && item.subject === subject,
        );
        const url = mail?.text.match(/https?:\/\/\S+/)?.[0];
        if (!url) throw new Error("Waiting for account link");
        return new URLSearchParams(new URL(url).hash.slice(1)).get("token");
      },
      { timeout: 3000 },
    );
  }
  beforeAll(async () => {
    await mongoose.connect(settings.MONGODB_URI, {
      dbName: database,
      serverSelectionTimeoutMS: 4000,
    });
    await Promise.all([User.init(), Session.init()]);
  });
  afterAll(async () => {
    if (mongoose.connection.name === database)
      await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });
  it("persists onboarding, rejects cross-account session revocation, and protects account administration", async () => {
    const password = "foundation-original-password";
    const ownerEmail = "foundation-owner@example.test";
    const otherEmail = "foundation-other@example.test";
    const own = request.agent(app),
      other = request.agent(app);
    for (const [agent, email] of [
      [own, ownerEmail],
      [other, otherEmail],
    ] as const)
      await agent
        .post("/api/v1/auth/register")
        .send({ email, password, name: "Foundation" })
        .expect(201);
    const ownLogin = await own
      .post("/api/v1/auth/login")
      .send({ email: ownerEmail, password })
      .expect(200);
    const otherLogin = await other
      .post("/api/v1/auth/login")
      .send({ email: otherEmail, password })
      .expect(200);
    const ownToken = ownLogin.body.accessToken,
      otherToken = otherLogin.body.accessToken;
    await own
      .put("/api/v1/users/me/onboarding")
      .auth(ownToken, { type: "bearer" })
      .send({
        name: "Foundation",
        desiredRole: "Engineer",
        experienceLevel: "entry",
        skills: ["TypeScript", "TypeScript"],
      })
      .expect(200)
      .expect((response) =>
        expect(response.body.skills).toEqual(["TypeScript"]),
      );
    const exported = await own
      .get("/api/v1/users/me/export")
      .auth(ownToken, { type: "bearer" })
      .expect(200);
    expect(exported.headers["content-disposition"]).toContain(
      "careerforge-account.json",
    );
    expect(exported.body.profile.desiredRole).toBe("Engineer");
    expect(exported.body.profile.passwordHash).toBeUndefined();
    expect(exported.body.sessions[0].nonceHash).toBeUndefined();
    const photo = await sharp({
      create: { width: 8, height: 8, channels: 3, background: "#46a080" },
    })
      .png()
      .toBuffer();
    await own
      .put("/api/v1/users/me/photo")
      .auth(ownToken, { type: "bearer" })
      .attach("photo", Buffer.from("invalid image"), "invalid.png")
      .expect(400);
    await own
      .put("/api/v1/users/me/photo")
      .auth(ownToken, { type: "bearer" })
      .attach("photo", photo, "valid.png")
      .expect(204);
    await own
      .get("/api/v1/users/me/photo")
      .auth(ownToken, { type: "bearer" })
      .expect("Content-Type", /image\/jpeg/)
      .expect(200);
    await other
      .get("/api/v1/users/me/photo")
      .auth(otherToken, { type: "bearer" })
      .expect(404);
    await own
      .delete("/api/v1/users/me/photo")
      .auth(ownToken, { type: "bearer" })
      .expect(204);
    const active = await own
      .get("/api/v1/users/me/sessions")
      .auth(ownToken, { type: "bearer" })
      .expect(200);
    const path = "/api/v1/users/me/sessions/" + active.body[0].id;
    await other.delete(path).auth(otherToken, { type: "bearer" }).expect(404);
    await own
      .get("/api/v1/admin/summary")
      .auth(ownToken, { type: "bearer" })
      .expect(403);
    await User.updateOne({ email: otherEmail }, { $set: { role: "admin" } });
    await other
      .get("/api/v1/admin/summary")
      .auth(otherToken, { type: "bearer" })
      .expect(200);
    await own.delete(path).auth(ownToken, { type: "bearer" }).expect(204);
    await own
      .get("/api/v1/users/me")
      .auth(ownToken, { type: "bearer" })
      .expect(401);
    await other
      .delete("/api/v1/users/me")
      .auth(otherToken, { type: "bearer" })
      .send({ password: "wrong-test-password" })
      .expect(403);
    await other
      .delete("/api/v1/users/me")
      .auth(otherToken, { type: "bearer" })
      .send({ password })
      .expect(204);
    await other
      .get("/api/v1/users/me")
      .auth(otherToken, { type: "bearer" })
      .expect(401);
    expect(await User.exists({ email: otherEmail })).toBeNull();
  }, 30000);
  it("changes a signed-in password and revokes existing credentials", async () => {
    const email = "password-change@example.test";
    const password = "foundation-initial-password";
    const replacement = "foundation-updated-password";
    const agent = request.agent(app);
    await agent
      .post("/api/v1/auth/register")
      .send({ email, password, name: "Change" })
      .expect(201);
    const signIn = await agent
      .post("/api/v1/auth/login")
      .send({ email, password })
      .expect(200);
    const bearer = { type: "bearer" } as const;
    await agent
      .post("/api/v1/users/me/password")
      .auth(signIn.body.accessToken, bearer)
      .send({ currentPassword: password, password: replacement })
      .expect(204);
    await agent
      .get("/api/v1/users/me")
      .auth(signIn.body.accessToken, bearer)
      .expect(401);
    await agent
      .post("/api/v1/auth/login")
      .send({ email, password: replacement })
      .expect(200);
  }, 20000);
  it("uses OAuth state and PKCE, then issues the existing browser session cookie", async () => {
    let pkceChallenge = "";
    const identity = {
      sub: "synthetic-google-id",
      email: "careerforge-example@gmail.com",
      name: "Google Test",
      authoritative: true,
    };
    const oauth = createApp(settings, async () => true, undefined, undefined, {
      googleMobile: async (token) => {
        expect(token).toBe("synthetic-mobile-id-token");
        return identity;
      },
      google: {
        authorizationUrl: (state, challenge) => {
          pkceChallenge = challenge;
          return "https://accounts.google.com/example?state=" + state;
        },
        verifyCode: async (code, verifier) => {
          expect(code).toBe("synthetic-code");
          expect(
            createHash("sha256").update(verifier).digest("base64url"),
          ).toBe(pkceChallenge);
          return identity;
        },
      },
    });
    const failed = request.agent(oauth);
    await failed.get("/api/v1/auth/google").expect(302);
    await failed
      .get("/api/v1/auth/google/callback?state=wrong&code=synthetic-code")
      .expect(302)
      .expect("Location", settings.FRONTEND_URL + "/login?oauth=failed");
    const agent = request.agent(oauth);
    const start = await agent.get("/api/v1/auth/google").expect(302);
    const state = new URL(start.headers.location).searchParams.get("state");
    await agent
      .get("/api/v1/auth/google/callback")
      .query({ state, code: "synthetic-code" })
      .expect(302)
      .expect("Location", settings.FRONTEND_URL + "/workspace");
    const refreshed = await agent.post("/api/v1/auth/refresh").expect(200);
    const profile = await agent
      .get("/api/v1/users/me")
      .auth(refreshed.body.accessToken, { type: "bearer" })
      .expect(200);
    expect(profile.body.emailVerifiedAt).toBeTruthy();
    expect(profile.body.googleSub).toBeUndefined();
    const nativeRoute = "/api/v1/auth/google/mobile";
    const payload = { idToken: "synthetic-mobile-id-token" };
    await request(oauth)
      .post(nativeRoute)
      .set("Origin", settings.FRONTEND_URL)
      .set("X-CareerForge-Client", "mobile")
      .send(payload)
      .expect(401);
    const mobile = await request(oauth)
      .post(nativeRoute)
      .set("X-CareerForge-Client", "mobile")
      .send(payload)
      .expect(200);
    expect(mobile.headers["set-cookie"]).toBeUndefined();
    expect(mobile.body.refreshToken).toEqual(expect.any(String));
    const mobileProfile = await request(oauth)
      .get("/api/v1/users/me")
      .auth(mobile.body.accessToken, { type: "bearer" })
      .expect(200);
    expect(mobileProfile.body).toEqual(profile.body);
    expect(await User.countDocuments({ email: identity.email })).toBe(1);
  }, 15000);
  it("verifies email and atomically invalidates prior credentials on a single-use reset", async () => {
    const email = "links@example.test";
    const password = "old-synthetic-password";
    const replacement = "new-synthetic-password";
    await request(emailApp)
      .post("/api/v1/auth/register")
      .send({ name: "Links", email, password })
      .expect(201);
    const verification = await linkToken(
      email,
      "Verify your CareerForge email",
    );
    await request(emailApp)
      .post("/api/v1/auth/verify-email")
      .send({ token: verification })
      .expect(204);
    await request(emailApp)
      .post("/api/v1/auth/verify-email")
      .send({ token: verification })
      .expect(400);
    const before = await request(emailApp)
      .post("/api/v1/auth/login")
      .send({ email, password })
      .expect(200);
    const profile = await request(emailApp)
      .get("/api/v1/users/me")
      .auth(before.body.accessToken, { type: "bearer" })
      .expect(200);
    expect(profile.body.emailVerifiedAt).toBeTruthy();
    expect(profile.body.verifyDigest).toBeUndefined();
    await request(emailApp)
      .post("/api/v1/auth/forgot-password")
      .send({ email: "missing@example.test" })
      .expect(202);
    await request(emailApp)
      .post("/api/v1/auth/forgot-password")
      .send({ email })
      .expect(202);
    const reset = await linkToken(email, "Reset your CareerForge password");
    const results = await Promise.all(
      [replacement, replacement].map((password) =>
        request(emailApp)
          .post("/api/v1/auth/reset-password")
          .send({ token: reset, password }),
      ),
    );
    expect(results.map((result) => result.status).sort()).toEqual([204, 400]);
    await request(emailApp)
      .get("/api/v1/users/me")
      .auth(before.body.accessToken, { type: "bearer" })
      .expect(401);
    await request(emailApp)
      .post("/api/v1/auth/refresh")
      .set("Cookie", before.headers["set-cookie"][0].split(";")[0])
      .expect(401);
    await request(emailApp)
      .post("/api/v1/auth/login")
      .send({ email, password })
      .expect(401);
    const after = await request(emailApp)
      .post("/api/v1/auth/login")
      .send({ email, password: replacement })
      .expect(200);
    await request(emailApp)
      .get("/api/v1/users/me")
      .auth(after.body.accessToken, { type: "bearer" })
      .expect(200);
  }, 25000);
  it("persists only the owner's edits and revokes a replayed session", async () => {
    const credentials = {
      email: "one@example.test",
      password: "synthetic-password",
    };
    await request(app)
      .post("/api/v1/auth/register")
      .send({ ...credentials, name: "One" })
      .expect(201);
    await request(app)
      .post("/api/v1/auth/register")
      .send({ ...credentials, name: "One" })
      .expect(409);
    const other = { ...credentials, email: "two@example.test" };
    await request(app)
      .post("/api/v1/auth/register")
      .send({ ...other, name: "Two" })
      .expect(201);
    const first = await request(app)
      .post("/api/v1/auth/login")
      .send(credentials)
      .expect(200);
    const second = await request(app)
      .post("/api/v1/auth/login")
      .send(other)
      .expect(200);
    await request(app)
      .patch("/api/v1/users/me")
      .auth(first.body.accessToken, { type: "bearer" })
      .send({ name: "One", desiredRole: "Developer" })
      .expect(200);
    const own = await request(app)
      .get("/api/v1/users/me")
      .auth(second.body.accessToken, { type: "bearer" })
      .expect(200);
    expect(own.body.desiredRole).toBe("");
    expect(own.body.passwordHash).toBeUndefined();
    const cookie = first.headers["set-cookie"][0].split(";")[0];
    const rotated = await request(app)
      .post("/api/v1/auth/refresh")
      .set("Cookie", cookie)
      .expect(200);
    await request(app)
      .post("/api/v1/auth/refresh")
      .set("Cookie", cookie)
      .expect(401);
    await request(app)
      .get("/api/v1/users/me")
      .auth(rotated.body.accessToken, { type: "bearer" })
      .expect(401);
    await request(app)
      .post("/api/v1/auth/logout")
      .set("Cookie", second.headers["set-cookie"][0].split(";")[0])
      .expect(204);
    await request(app)
      .get("/api/v1/users/me")
      .auth(second.body.accessToken, { type: "bearer" })
      .expect(401);
  }, 15000);
  it("rotates native credentials and revokes every session on logout-all", async () => {
    const credentials = {
      email: "mobile@example.test",
      password: "synthetic-password",
    };
    const clientHeader = { "X-CareerForge-Client": "mobile" };
    await request(app)
      .post("/api/v1/auth/register")
      .send({ ...credentials, name: "Mobile" })
      .expect(201);
    const first = await request(app)
      .post("/api/v1/auth/login")
      .set(clientHeader)
      .send(credentials)
      .expect(200);
    const second = await request(app)
      .post("/api/v1/auth/login")
      .set(clientHeader)
      .send(credentials)
      .expect(200);
    expect(first.headers["set-cookie"]).toBeUndefined();
    const refreshed = await request(app)
      .post("/api/v1/auth/refresh")
      .set(clientHeader)
      .send({ refreshToken: first.body.refreshToken })
      .expect(200);
    expect(refreshed.body.refreshToken).not.toBe(first.body.refreshToken);
    const access = { Authorization: "Bearer " + refreshed.body.accessToken };
    const sessions = await request(app)
      .get("/api/v1/users/me/sessions")
      .set(access)
      .expect(200);
    expect(sessions.body).toHaveLength(2);
    expect(
      sessions.body.filter((session: { current: boolean }) => session.current),
    ).toHaveLength(1);
    await request(app).post("/api/v1/auth/logout-all").set(access).expect(204);
    await request(app)
      .get("/api/v1/users/me")
      .auth(second.body.accessToken, { type: "bearer" })
      .expect(401);
    await request(app)
      .post("/api/v1/auth/refresh")
      .set(clientHeader)
      .send({ refreshToken: refreshed.body.refreshToken })
      .expect(401);
  }, 15000);
});
