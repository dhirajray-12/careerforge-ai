import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app";
import { parseSettings } from "../src/config/env";
import { tokens } from "../src/modules/auth/tokens";
import { register, profile } from "@careerforge/validation";
const cfg = parseSettings({
  FRONTEND_URL: "http://localhost:5173",
  MONGODB_URI: "mongodb://localhost/test",
  REDIS_URL: "redis://localhost",
  JWT_ACCESS_SECRET: "a".repeat(40),
  JWT_REFRESH_SECRET: "b".repeat(40),
});
const app = createApp(cfg, async () => false);
describe("foundation", () => {
  it("reports liveness while dependencies are down", async () => {
    await request(app)
      .get("/api/v1/health/live")
      .expect(200, { status: "live" });
    await request(app)
      .get("/api/v1/health/ready")
      .expect(503, { status: "unavailable" });
  });
  it("reports ready when storage is available", async () => {
    await request(createApp(cfg, async () => true))
      .get("/api/v1/health/ready")
      .expect(200, { status: "ready" });
  });
  it("rejects foreign origins before cookie operations", async () => {
    await request(app)
      .post("/api/v1/auth/refresh")
      .set("Origin", "https://foreign.example")
      .expect(403);
  });
  it("requires a credential for profiles", async () => {
    await request(app).get("/api/v1/users/me").expect(401);
  });
  it("validates input before database access", async () => {
    await request(app)
      .post("/api/v1/auth/register")
      .send({ email: { $gt: "" } })
      .expect(400);
  });
  it("rejects a privileged profile field", () =>
    expect(
      profile.safeParse({
        name: "Casey",
        desiredRole: "Engineer",
        role: "admin",
      }).success,
    ).toBe(false));
  it("normalizes identity and rejects excessive password bytes", () => {
    const fields = {
      email: " CASE@Example.com ",
      password: "example123456",
      name: "Case",
    };
    expect(register.parse(fields).email).toBe("case@example.com");
    expect(
      register.safeParse({ ...fields, password: "界".repeat(25) }).success,
    ).toBe(false);
  });
  it("enforces separate token purposes and expiry", async () => {
    const t = tokens(cfg);
    const now = Math.floor(Date.now() / 1000);
    const valid = await t.issue("user", "sid", false, now + 60);
    expect((await t.verify(valid, false)).user).toBe("user");
    await expect(t.verify(valid, true)).rejects.toThrow();
    await expect(
      t.verify(await t.issue("user", "sid", false, now - 1), false),
    ).rejects.toThrow();
  });
  it("rejects absent or shared signing keys", () => {
    expect(() => parseSettings({})).toThrow();
    expect(() =>
      parseSettings({
        ...cfg,
        PORT: "5000",
        JWT_REFRESH_SECRET: cfg.JWT_ACCESS_SECRET,
      }),
    ).toThrow();
  });
});
