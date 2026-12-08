import { Queue, Worker } from "bullmq";
import { Redis } from "ioredis";
import type { Logger } from "pino";
import {
  ingestKnowledge,
  markDocumentFailed,
  type VectorConfig,
} from "./ingest.js";

type Job = { id: string; revision: number };
export function createKnowledgeQueue(
  url: string,
  log: Logger,
  vector?: VectorConfig,
  name = "careerforge-knowledge",
  ocrUrl?: string,
  consume = true,
) {
  const producer = new Redis(url, {
    maxRetriesPerRequest: 1,
    enableOfflineQueue: false,
    commandTimeout: 3000,
  });
  const consumer = consume
    ? new Redis(url, { maxRetriesPerRequest: null })
    : undefined;
  const queue = new Queue<Job>(name, { connection: producer });
  const worker =
    consumer &&
    new Worker<Job>(
      name,
      (job) => ingestKnowledge(job.data.id, job.data.revision, vector, ocrUrl),
      { connection: consumer, concurrency: 1 },
    );
  const warn = () => log.warn("Knowledge queue connection error");
  producer.on("error", warn);
  consumer?.on("error", warn);
  queue.on("error", warn);
  worker?.on("error", warn);
  worker?.on("failed", (job) => {
    if (job && job.attemptsMade >= (job.opts.attempts ?? 1)) {
      void markDocumentFailed(
        job.data.id,
        job.data.revision,
        "Processing did not finish. Try replacing the document.",
      ).catch(warn);
    }
  });
  return {
    async ready() {
      await Promise.all([queue.waitUntilReady(), worker?.waitUntilReady()]);
    },
    isConsuming() {
      return consumer?.status === "ready" && worker?.isRunning() === true;
    },
    async enqueue(id: string, revision: number) {
      await queue.add(
        "index",
        { id, revision },
        {
          jobId: id + "-" + revision,
          attempts: 3,
          backoff: { type: "exponential", delay: 1500 },
          removeOnComplete: 100,
          removeOnFail: 100,
        },
      );
    },
    async close() {
      await Promise.allSettled([worker?.close(), queue.close()]);
      producer.disconnect();
      consumer?.disconnect();
    },
  };
}
