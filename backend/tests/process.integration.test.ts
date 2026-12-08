import { spawn, type ChildProcess } from "node:child_process";
import { createServer } from "node:net";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";
import mongoose from "mongoose";
import { Redis } from "ioredis";
import { expect, it, vi } from "vitest";

const mongo = process.env.TEST_MONGODB_URI;
const redis = process.env.TEST_REDIS_URL;

async function freePort() {
  const socket = createServer();
  await new Promise<void>((resolve) => socket.listen(0, "127.0.0.1", resolve));
  const address = socket.address();
  if (!address || typeof address === "string") throw new Error("No test port");
  await new Promise<void>((resolve) => socket.close(() => resolve()));
  return address.port;
}

async function stop(child: ChildProcess) {
  if (child.exitCode != null || child.signalCode != null) return;
  const exited = new Promise<void>((resolve) =>
    child.once("exit", () => resolve()),
  );
  child.kill("SIGTERM");
  const deadline = setTimeout(() => child.kill("SIGKILL"), 3000).unref();
  await exited;
  clearTimeout(deadline);
}

it.skipIf(!mongo || !redis)(
  "starts the split roles and processes a queued upload only after the worker starts",
  async () => {
    const release = randomUUID();
    const key = "careerforge:worker:ready:" + release;
    const database = "careerforge_process_" + release.replaceAll("-", "");
    const uri = new URL(mongo!);
    uri.pathname = "/" + database;
    const port = await freePort();
    const origin = "http://127.0.0.1:" + port;
    const children: ChildProcess[] = [];
    const connection = new Redis(redis!, { maxRetriesPerRequest: 1 });
    connection.on("error", () => {});

    function start(role: "api" | "worker") {
      const child = spawn(
        process.execPath,
        ["--import", "tsx", "backend/src/server.ts"],
        {
          env: {
            ...process.env,
            NODE_ENV: "test",
            PORT: String(port),
            FRONTEND_URL: origin,
            MONGODB_URI: uri.toString(),
            REDIS_URL: redis!,
            JWT_ACCESS_SECRET: "a".repeat(40),
            JWT_REFRESH_SECRET: "b".repeat(40),
            PROCESS_ROLE: role,
            PROCESS_RELEASE: release,
          },
          stdio: "ignore",
        },
      );
      children.push(child);
    }

    const api = (route: string, options?: RequestInit) =>
      fetch(origin + "/api/v1" + route, options);
    try {
      start("api");
      await vi.waitFor(
        async () => expect((await api("/health/live")).status).toBe(200),
        { timeout: 15_000 },
      );
      expect((await api("/health/ready")).status).toBe(503);

      const credentials = {
        email: "process-test@example.test",
        password: "process-fixture-password",
      };
      const json = { "Content-Type": "application/json" };
      expect(
        (
          await api("/auth/register", {
            method: "POST",
            headers: json,
            body: JSON.stringify({ ...credentials, name: "Process Tester" }),
          })
        ).status,
      ).toBe(201);
      const login = await api("/auth/login", {
        method: "POST",
        headers: json,
        body: JSON.stringify(credentials),
      });
      expect(login.status).toBe(200);
      const { accessToken } = await login.json();
      const headers = { Authorization: "Bearer " + accessToken };
      const form = new FormData();
      const fixture = await readFile(
        new URL("./fixtures/sample-resume.docx", import.meta.url),
      );
      form.append("file", new Blob([new Uint8Array(fixture)]), "resume.docx");
      const upload = await api("/resumes/upload", {
        method: "POST",
        headers,
        body: form,
      });
      expect(upload.status).toBe(202);
      const resume = await upload.json();
      await delay(250);
      expect(
        await (await api("/resumes/" + resume._id, { headers })).json(),
      ).toMatchObject({ status: "pending" });

      start("worker");
      await vi.waitFor(
        async () => expect((await api("/health/ready")).status).toBe(200),
        { timeout: 15_000 },
      );
      await vi.waitFor(
        async () => {
          const result = await api("/resumes/" + resume._id, { headers });
          expect(await result.json()).toMatchObject({ status: "ready" });
        },
        { timeout: 10_000 },
      );
    } finally {
      await Promise.all(children.map(stop));
      await connection.del(key).catch(() => {});
      connection.disconnect();
      const isolated = await mongoose
        .createConnection(uri.toString(), { serverSelectionTimeoutMS: 3000 })
        .asPromise();
      try {
        await isolated.dropDatabase();
      } finally {
        await isolated.close();
      }
    }
  },
  45_000,
);
