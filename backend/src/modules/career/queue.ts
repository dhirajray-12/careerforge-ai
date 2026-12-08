import { Queue, Worker } from "bullmq";
import { Redis } from "ioredis";
import type { Logger } from "pino";
import { DocumentError, extractDocument } from "./documents.js";
import { Resume } from "./models.js";

export async function ingestResume(id: string, ocrUrl?: string) {
  const resume = await Resume.findOne({ _id: id, status: "pending" }).select(
    "+file",
  );
  if (!resume?.file) return;
  try {
    const text = await extractDocument(
      resume.file,
      resume.format as "pdf" | "docx",
      ocrUrl,
    );
    await Resume.updateOne(
      { _id: id, status: "pending" },
      { $set: { text, status: "ready" }, $unset: { file: 1 } },
    );
  } catch (error) {
    await Resume.updateOne(
      { _id: id, status: "pending" },
      {
        $set: {
          status: "failed",
          failure:
            error instanceof DocumentError
              ? error.message
              : "The file could not be read. Try another PDF or DOCX.",
        },
        $unset: { file: 1 },
      },
    );
  }
}

export function createResumeQueue(
  url: string,
  log: Logger,
  ocrUrl?: string,
  consume = true,
) {
  const client = new Redis(url, {
    maxRetriesPerRequest: 1,
    commandTimeout: 4000,
  });
  const workerConnection = consume
    ? new Redis(url, { maxRetriesPerRequest: null })
    : undefined;
  const queue = new Queue<{ id: string }>("careerforge-resumes", {
    connection: client,
  });
  const worker =
    workerConnection &&
    new Worker<{ id: string }>(
      "careerforge-resumes",
      (job) => ingestResume(job.data.id, ocrUrl),
      {
        connection: workerConnection,
        concurrency: 1,
      },
    );
  const logFailure = () => log.warn("Resume queue connection error");
  client.on("error", logFailure);
  workerConnection?.on("error", logFailure);
  queue.on("error", logFailure);
  worker?.on("error", logFailure);
  worker?.on("failed", (job) => {
    if (job && job.attemptsMade >= (job.opts.attempts ?? 1)) {
      void Resume.updateOne(
        { _id: job.data.id, status: "pending" },
        {
          $set: {
            status: "failed",
            failure: "Processing could not finish. Upload the file again.",
          },
          $unset: { file: 1 },
        },
      ).catch(() => log.warn("Could not persist resume queue failure"));
    }
  });
  return {
    async ready() {
      await Promise.all([queue.waitUntilReady(), worker?.waitUntilReady()]);
    },
    isConsuming() {
      return (
        workerConnection?.status === "ready" && worker?.isRunning() === true
      );
    },
    async enqueue(id: string) {
      await queue.add(
        "extract",
        { id },
        {
          jobId: id,
          attempts: 3,
          backoff: { type: "exponential", delay: 1500 },
          removeOnComplete: 100,
          removeOnFail: 100,
        },
      );
    },
    async close() {
      await Promise.allSettled([worker?.close(), queue.close()]);
      client.disconnect();
      workerConnection?.disconnect();
    },
  };
}
