import { gatewayAI } from "./modules/career/ai.js";
import { enabled } from "./modules/lab.js";
import mongoose from "mongoose";
import { Redis } from "ioredis";
import pino from "pino";
import type { Server } from "node:http";
import { parseSettings } from "./config/env.js";
import { createApp } from "./app.js";
import { User, Session } from "./modules/users/models.js";
import { createMailer } from "./modules/auth/mail.js";
import {
  createGoogleMobile,
  createGoogleOAuth,
} from "./modules/auth/google.js";
import { RedisStore, type RedisReply } from "rate-limit-redis";
import {
  AiUsage,
  Interview,
  Match,
  Report,
  Resume,
} from "./modules/career/models.js";
import {
  createCareerAI,
  createKnowledgeEmbeddings,
  createSimilarity,
} from "./modules/career/ai.js";
import { createResumeQueue } from "./modules/career/queue.js";
import {
  KnowledgeChunk,
  KnowledgeConversation,
  KnowledgeDocument,
} from "./modules/knowledge/models.js";
import { createKnowledgeQueue } from "./modules/knowledge/queue.js";
import {
  Application,
  Communication,
  PlannerNotice,
  ResumeDraft,
  Roadmap,
} from "./modules/planner/models.js";
import { startPlannerReminders } from "./modules/planner/notifications.js";

const config = parseSettings(process.env);
const log = pino();
const startupDeadline = setTimeout(() => {
  log.error("Startup did not finish within the configured deadline");
  process.exit(1);
}, 50_000).unref();
const consume = config.PROCESS_ROLE !== "api";
const heartbeatKey = "careerforge:worker:ready:" + config.PROCESS_RELEASE;
const redis = config.REDIS_URL
  ? new Redis(config.REDIS_URL, {
      enableOfflineQueue: false,
      maxRetriesPerRequest: 1,
      commandTimeout: 2000,
      lazyConnect: true,
      connectTimeout: 4000,
    })
  : undefined;
redis?.on("error", () => log.warn("Redis unavailable"));
await mongoose.connect(config.MONGODB_URI, { serverSelectionTimeoutMS: 4000 });
await Promise.all([
  User.init(),
  Session.init(),
  Resume.init(),
  Report.init(),
  Match.init(),
  Interview.init(),
  AiUsage.init(),
  KnowledgeDocument.init(),
  KnowledgeChunk.init(),
  KnowledgeConversation.init(),
  Application.init(),
  Communication.init(),
  PlannerNotice.init(),
  ResumeDraft.init(),
  Roadmap.init(),
]);
if (redis) await redis.connect();
const resumeQueue = config.REDIS_URL
  ? createResumeQueue(config.REDIS_URL, log, config.OCR_SERVICE_URL, consume)
  : undefined;
const ai = enabled("GATEWAY")
  ? gatewayAI()
  : config.AI_OPENAI_API_KEY && config.AI_OPENAI_MODEL
    ? createCareerAI(config.AI_OPENAI_API_KEY, config.AI_OPENAI_MODEL)
    : undefined;
const vector =
  config.KNOWLEDGE_VECTOR_INDEX &&
  config.AI_OPENAI_API_KEY &&
  config.AI_OPENAI_EMBEDDING_MODEL
    ? {
        index: config.KNOWLEDGE_VECTOR_INDEX,
        key:
          config.AI_OPENAI_EMBEDDING_MODEL +
          ":" +
          config.KNOWLEDGE_VECTOR_DIMENSIONS,
        dimensions: config.KNOWLEDGE_VECTOR_DIMENSIONS,
        embed: createKnowledgeEmbeddings(
          config.AI_OPENAI_API_KEY,
          config.AI_OPENAI_EMBEDDING_MODEL,
          config.KNOWLEDGE_VECTOR_DIMENSIONS,
        ),
      }
    : undefined;
const knowledgeQueue = config.REDIS_URL
  ? createKnowledgeQueue(
      config.REDIS_URL,
      log,
      vector,
      undefined,
      config.OCR_SERVICE_URL,
      consume,
    )
  : undefined;
const mailer = createMailer(config);
const plannerQueue =
  config.REDIS_URL && consume
    ? await startPlannerReminders(
        config.REDIS_URL,
        log,
        mailer ? { send: mailer, origin: config.FRONTEND_URL } : undefined,
      )
    : undefined;
let server: Server | undefined;
let heartbeat: ReturnType<typeof setInterval> | undefined;
let shuttingDown = false;

function announceReady() {
  clearTimeout(startupDeadline);
  process.send?.("ready");
}

async function checkDependencies() {
  if (shuttingDown || mongoose.connection.readyState !== 1) return false;
  await mongoose.connection.db!.command({ ping: 1 }, { timeoutMS: 1500 });
  if (!redis) return true;
  if (config.PROCESS_ROLE === "api")
    return (await redis.exists(heartbeatKey)) === 1;
  return (await redis.ping()) === "PONG";
}

await Promise.all([
  resumeQueue?.ready(),
  knowledgeQueue?.ready(),
  plannerQueue?.ready(),
]);
if (config.PROCESS_ROLE === "worker") {
  const publish = async () => {
    if (
      !resumeQueue?.isConsuming() ||
      !knowledgeQueue?.isConsuming() ||
      !plannerQueue?.isConsuming()
    ) {
      throw new Error("A queue consumer is unavailable");
    }
    await redis!.set(heartbeatKey, "ready", "EX", 35);
  };
  await publish();
  heartbeat = setInterval(() => {
    void publish().catch(() => log.warn("Worker readiness signal unavailable"));
  }, 10_000);
  log.info("Queue worker ready");
  announceReady();
} else {
  const app = createApp(config, checkDependencies, log, mailer, {
    google: createGoogleOAuth(config),
    googleMobile: createGoogleMobile(config),
    ai,
    knowledge: { ai, vector, enqueue: knowledgeQueue?.enqueue },
    enqueueResume: resumeQueue?.enqueue,
    semantic:
      config.AI_OPENAI_API_KEY && config.AI_OPENAI_EMBEDDING_MODEL
        ? createSimilarity(
            config.AI_OPENAI_API_KEY,
            config.AI_OPENAI_EMBEDDING_MODEL,
          )
        : undefined,
    rateLimitStore: redis
      ? new RedisStore({
          prefix: "careerforge:rate:auth:",
          sendCommand: (command, ...args) =>
            redis.call(command, ...args) as Promise<RedisReply>,
        })
      : undefined,
  });
  server = app.listen(config.PORT, "127.0.0.1", () => {
    log.info({ port: config.PORT }, "API listening");
    announceReady();
  });
}
function shutdown() {
  if (shuttingDown) return;
  shuttingDown = true;
  clearInterval(heartbeat);
  async function close() {
    await Promise.allSettled([
      resumeQueue?.close(),
      knowledgeQueue?.close(),
      plannerQueue?.close(),
    ]);
    redis?.disconnect();
    await mongoose.disconnect();
  }
  function finish() {
    void close().catch(() => {
      log.error("Graceful shutdown failed");
      process.exitCode = 1;
    });
  }
  if (server) server.close(finish);
  else finish();
}
process.once("SIGTERM", shutdown);
process.once("SIGINT", shutdown);
