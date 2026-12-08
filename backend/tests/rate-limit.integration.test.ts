import { randomUUID } from "node:crypto";
import { Redis } from "ioredis";
import { RedisStore, type RedisReply } from "rate-limit-redis";
import request from "supertest";
import { expect, it } from "vitest";
import { createApp } from "../src/app";
import { parseSettings } from "../src/config/env";

const url = process.env.TEST_REDIS_URL;
it.skipIf(!url)(
  "shares authentication rate limits between API instances",
  async () => {
    const redis = new Redis(url!, {
      lazyConnect: true,
      connectTimeout: 2000,
      maxRetriesPerRequest: 0,
    });
    await redis.connect();
    const prefix = "careerforge:test:" + randomUUID() + ":";
    try {
      const settings = parseSettings({
        FRONTEND_URL: "http://localhost:5173",
        MONGODB_URI: "mongodb://localhost/test",
        JWT_ACCESS_SECRET: "a".repeat(40),
        JWT_REFRESH_SECRET: "b".repeat(40),
      });
      const instance = () =>
        request(
          createApp(settings, async () => true, undefined, undefined, {
            rateLimitStore: new RedisStore({
              prefix,
              sendCommand: (command, ...args) =>
                redis.call(command, ...args) as Promise<RedisReply>,
            }),
          }),
        );
      const first = instance(),
        second = instance();
      for (let index = 0; index < 30; index++)
        await first.get("/api/v1/auth/options").expect(200);
      const denied = await second.get("/api/v1/auth/options").expect(429);
      expect(denied.body.error).toBe("RATE_LIMITED");
    } finally {
      redis.disconnect();
    }
  },
  15000,
);
