import { Queue, Worker } from "bullmq";
import { Redis } from "ioredis";
import type { Logger } from "pino";
import { Application, PlannerNotice, Roadmap } from "./models.js";
import { User } from "../users/models.js";
import type { SendMail } from "../auth/mail.js";

export const utcDay = (date = new Date()) => date.toISOString().slice(0, 10);
export const activeStages = {
  $nin: ["offer", "rejected", "withdrawn"],
} as const;

export async function collectPlannerNotices(owner: string, now = new Date()) {
  const day = utcDay(now);
  const oldest = utcDay(new Date(now.getTime() - 14 * 86400000));
  const dates = { $gte: oldest, $lte: day };
  const [applications, roadmaps] = await Promise.all([
    Application.find({
      owner,
      status: activeStages,
      $or: [{ interviewOn: dates }, { followUpOn: dates }],
    })
      .select("company role interviewOn followUpOn status")
      .limit(150)
      .lean(),
    Roadmap.find({ owner })
      .select("role steps")
      .sort({ createdAt: -1 })
      .limit(30)
      .lean(),
  ]);
  const notices: {
    key: string;
    kind: "interview" | "follow-up" | "study";
    title: string;
    link: string;
    dueOn: string;
  }[] = [];
  for (const app of applications) {
    for (const [kind, date] of [
      ["interview", app.interviewOn],
      ["follow-up", app.followUpOn],
    ] as const) {
      if (
        !date ||
        date < oldest ||
        date > day ||
        (kind === "interview" && app.status === "interview-completed")
      )
        continue;
      notices.push({
        key: kind + "-" + app._id + "-" + date,
        kind,
        title:
          (kind === "interview" ? "Interview with " : "Follow up with ") +
          app.company +
          " · " +
          app.role,
        link: "/workspace/planner/applications?edit=" + app._id,
        dueOn: date,
      });
    }
  }
  for (const roadmap of roadmaps) {
    const step = roadmap.steps.find((item) => !item.completedAt);
    if (step?.dueOn && step.dueOn >= oldest && step.dueOn <= day)
      notices.push({
        key: "study-" + roadmap._id + "-" + step.id,
        kind: "study",
        title: "Study reminder · " + step.title,
        link: "/workspace/planner/learning?plan=" + roadmap._id,
        dueOn: step.dueOn,
      });
  }
  for (const item of notices) {
    await PlannerNotice.updateOne(
      { owner, key: item.key },
      { $setOnInsert: { ...item, owner } },
      { upsert: true, timestamps: { updatedAt: false } },
    ).catch((error) => {
      if (error.code !== 11000) throw error;
    });
  }
  return notices;
}

export async function deliverPlannerEmails(
  owner: string,
  keys: string[],
  sendMail: SendMail,
  origin: string,
  now = new Date(),
) {
  if (
    !keys.length ||
    !(await User.exists({
      _id: owner,
      plannerEmails: true,
      emailVerifiedAt: { $type: "date" },
    }))
  )
    return;
  for (const key of keys.slice(0, 12)) {
    const notice = await PlannerNotice.findOneAndUpdate(
      {
        owner,
        key,
        emailAttempts: { $lt: 3 },
        $or: [
          { emailState: null },
          { emailState: "failed", emailRetryAt: { $lte: now } },
        ],
      },
      { $set: { emailState: "sending" }, $inc: { emailAttempts: 1 } },
      { returnDocument: "after", timestamps: false },
    ).lean();
    if (!notice) continue;
    const user = await User.findOne({
      _id: owner,
      plannerEmails: true,
      emailVerifiedAt: { $type: "date" },
    })
      .select("email")
      .lean();
    if (!user) {
      await PlannerNotice.updateOne(
        { _id: notice._id, emailState: "sending" },
        { $unset: { emailState: 1 }, $inc: { emailAttempts: -1 } },
        { timestamps: false },
      );
      return;
    }
    try {
      await sendMail({
        to: user.email,
        subject: "CareerForge reminder",
        text:
          notice.title +
          "\nDue " +
          notice.dueOn +
          " (UTC)\n" +
          new URL(notice.link, origin).href +
          "\n\nYou can turn off reminder emails in Career Desk.",
      });
    } catch {
      await PlannerNotice.updateOne(
        { _id: notice._id, emailState: "sending" },
        {
          $set: {
            emailState: "failed",
            emailRetryAt: new Date(
              now.getTime() + notice.emailAttempts * 300_000,
            ),
          },
        },
        { timestamps: false },
      );
      continue;
    }
    await PlannerNotice.updateOne(
      { _id: notice._id, emailState: "sending" },
      {
        $set: { emailState: "sent", emailSentAt: new Date() },
        $unset: { emailRetryAt: 1 },
      },
      { timestamps: false },
    );
  }
}

export async function startPlannerReminders(
  url: string,
  log: Logger,
  email?: { send: SendMail; origin: string },
  name = "careerforge-planner-reminders",
) {
  const client = new Redis(url, {
    maxRetriesPerRequest: 1,
    commandTimeout: 4000,
  });
  const connection = new Redis(url, { maxRetriesPerRequest: null });
  const queue = new Queue(name, { connection: client });
  const worker = new Worker(
    name,
    async () => {
      const now = new Date(),
        day = utcDay(now),
        oldest = utcDay(new Date(now.getTime() - 14 * 86400000));
      const dates = { $gte: oldest, $lte: day };
      const [applications, plans] = await Promise.all([
        Application.distinct("owner", {
          status: activeStages,
          $or: [{ interviewOn: dates }, { followUpOn: dates }],
        }),
        Roadmap.distinct("owner", {
          steps: { $elemMatch: { completedAt: null, dueOn: dates } },
        }),
      ]);
      for (const owner of new Set([...applications, ...plans].map(String))) {
        const notices = await collectPlannerNotices(owner, now);
        if (email)
          await deliverPlannerEmails(
            owner,
            notices.map((item) => item.key),
            email.send,
            email.origin,
            now,
          );
      }
    },
    { connection, concurrency: 1 },
  );
  const warn = () => log.warn("Career reminder queue error");
  client.on("error", warn);
  connection.on("error", warn);
  queue.on("error", warn);
  worker.on("error", warn);
  await queue.upsertJobScheduler(
    "due-reminders",
    { every: 300_000 },
    {
      name: "check-due-reminders",
      data: {},
      opts: {
        attempts: 3,
        backoff: { type: "exponential", delay: 1500 },
        removeOnComplete: 50,
        removeOnFail: 100,
      },
    },
  );
  return {
    async ready() {
      await worker.waitUntilReady();
    },
    isConsuming() {
      return connection.status === "ready" && worker.isRunning();
    },
    async close() {
      await Promise.allSettled([worker.close(), queue.close()]);
      client.disconnect();
      connection.disconnect();
    },
  };
}
