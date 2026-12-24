import { createHash } from "node:crypto";
import { enabled, service, postLab } from "../lab.js";
import { reserveUsage } from "./ai.js";
import { Router, type Response } from "express";
import { Types } from "mongoose";
import { z } from "zod";
import multer from "multer";
import { rateLimit } from "express-rate-limit";
import PDFDocument from "pdfkit";
import { User } from "../users/models.js";
import { deleteImportedResumes } from "../knowledge/models.js";
import {
  AiUsage,
  Interview,
  Match,
  Report,
  Resume,
  deleteCareerData,
} from "./models.js";
import { detectDocument, uploadLimit } from "./documents.js";
import { ingestResume } from "./queue.js";
import {
  CareerError,
  type EmbeddingSimilarity,
  type StructuredAI,
} from "./ai.js";
import {
  analyze,
  category,
  evaluateAnswer,
  interviewQuestion,
  matchJob,
} from "./scoring.js";

type Tools = {
  ai?: StructuredAI;
  semantic?: EmbeddingSimilarity;
  enqueue?: (id: string) => Promise<void>;
  ocrUrl?: string;
};
const id = z.string().regex(/^[a-f\d]{24}$/i);
const resumeMeta =
  "family revision filename size format status failure createdAt";
const newest = { createdAt: -1, _id: -1 } as const;
const upload = multer({
  limits: {
    fileSize: uploadLimit,
    files: 1,
    fields: 1,
    fieldSize: 80,
    parts: 3,
  },
}).single("file");
const jobInput = z
  .object({
    resumeId: id,
    title: z.string().trim().min(2).max(120),
    description: z.string().trim().min(40).max(10_000),
  })
  .strict();
const interviewInput = z
  .object({
    role: z.string().trim().min(2).max(120),
    category,
    level: z.enum(["entry", "mid", "senior"]),
    resumeId: id.optional(),
    context: z.string().trim().max(6500).optional(),
    total: z.number().int().min(3).max(5).default(3),
  })
  .strict();
const answerInput = z
  .object({
    position: z.number().int().min(0).max(4),
    answer: z.string().trim().min(10).max(4000),
  })
  .strict();
const missing = () =>
  new CareerError(404, "NOT_FOUND", "This item could not be found.");
const conflict = () =>
  new CareerError(
    409,
    "CAREER_CONFLICT",
    "This item changed. Refresh the page and try again.",
  );
const ownerOf = (res: Response) => String(res.locals.user);

async function requireOwner(owner: string) {
  if (await User.exists({ _id: owner })) return;
  await deleteCareerData(owner);
  throw missing();
}

async function readyResume(owner: string, resumeId: string) {
  const resume = await Resume.findOne({ _id: resumeId, owner }).select("+text");
  if (!resume) throw missing();
  if (resume.status !== "ready" || !resume.text)
    throw new CareerError(
      409,
      "RESUME_NOT_READY",
      "This resume is not ready for analysis.",
    );
  return resume;
}

export function careerRouter({ ai, semantic, enqueue, ocrUrl }: Tools = {}) {
  const router = Router();
  const workload = rateLimit({
    windowMs: 60_000,
    limit: 12,
    keyGenerator: (_req, res) => ownerOf(res),
    standardHeaders: "draft-7",
    legacyHeaders: false,
    message: { error: "RATE_LIMITED" },
  });
  // Never take a résumé, owner, model endpoint or tool name from the browser.
  const practice = z.object({
    focus: z.array(z.string()).max(3),
    tasks: z.array(z.string()).max(3).default([]),
    question: z.string().max(1200),
    criteria: z.array(z.string()).max(10),
    source: z.string().startsWith("https://en.wikipedia.org/wiki/").optional(),
    summary: z.string().max(900).optional(),
  });
  router.get("/jobs/matches/:id/practice", workload, async (req, res) => {
    if (!enabled("PLANS")) throw missing();
    const match = await Match.findOne({
      _id: id.parse(req.params.id),
      owner: ownerOf(res),
    }).select("+practice");
    if (!match) throw missing();
    res.json(match.practice ? practice.parse(match.practice) : null);
  });
  router.post("/jobs/matches/:id/practice", workload, async (req, res) => {
    if (!enabled("PLANS")) throw missing();
    const { company, approved } = z
      .object({
        company: z
          .string()
          .trim()
          .max(80)
          .regex(/^[\p{L}\p{N}_ ().&'-]*$/u)
          .default(""),
        approved: z.boolean().default(false),
      })
      .strict()
      .parse(req.body);
    if (company && (!approved || !enabled("RESEARCH")))
      throw new CareerError(
        403,
        "APPROVAL_REQUIRED",
        "Approve company lookup before proceeding.",
      );
    const filter = { _id: id.parse(req.params.id), owner: ownerOf(res) };
    const match = await Match.findOne(filter).select("+practice");
    if (!match) throw missing();
    const skills = (present: boolean) =>
      match.checks
        .filter((c) => Boolean(c.evidence) === present)
        .map((c) => c.skill)
        .filter(Boolean)
        .slice(0, 100);
    const gaps = skills(false);
    const agents = enabled("AGENTS");
    const save = async (plan: z.infer<typeof practice>) => {
      const updated = await Match.updateOne(filter, {
        $set: { practice: plan },
      });
      if (!updated.matchedCount) throw missing();
    };
    // Checkpoint before external research. A retry must re-authorize the lookup.
    let plan =
      company && match.practice ? practice.parse(match.practice) : undefined;
    if (!plan) {
      if (agents) await reserveUsage(filter.owner, gaps.length ? 3 : 1);
      plan = await postLab(
        "/plan",
        {
          title: match.title,
          strengths: skills(true),
          gaps,
          agent_scope: agents
            ? createHash("sha256").update(filter.owner).digest("hex")
            : undefined,
          questions: match.questions.slice(0, 20),
        },
        practice,
        undefined,
        agents ? 24000 : 12000,
      ).catch(() => {
        throw new CareerError(
          503,
          "PLAN_OFFLINE",
          "Practice planning is unavailable. Your saved match is unchanged.",
        );
      });
      await save(plan);
    }
    if (company) {
      plan = await postLab(
        "/plan",
        {
          title: "Research",
          strengths: [],
          gaps: [],
          questions: [],
          company,
          approved,
          checkpoint: plan,
        },
        practice,
        undefined,
        11000,
      ).catch(() => {
        throw new CareerError(
          503,
          "RESEARCH_OFFLINE",
          "Your practice plan was saved. Retry the company lookup later.",
        );
      });
      await save(plan);
    }
    res.json(plan);
  });
  router.post("/interviews/:id/hint", workload, async (req, res) => {
    if (!enabled("HINTS")) throw missing();
    const owner = ownerOf(res);
    const item = await Interview.findOne({
      _id: id.parse(req.params.id),
      owner,
      completedAt: null,
    });
    if (!item) throw missing();
    const abort = new AbortController();
    res.once("close", () => abort.abort());
    await reserveUsage(owner);
    const upstream = await service(
      "/hint",
      { question: item.question.slice(0, 900) },
      abort.signal,
      20000,
    ).catch(() => {
      throw new CareerError(503, "HINT_OFFLINE", "Hint unavailable.");
    });
    if (!upstream.body) throw missing();
    res.set({
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-store",
      "X-Accel-Buffering": "no",
    });
    try {
      for await (const chunk of upstream.body) {
        if (res.destroyed) break;
        res.write(chunk);
      }
    } catch {
      if (!res.destroyed) res.write("event: error\ndata: {}\n\n");
    } finally {
      res.end();
    }
  });
  router.get("/career/dashboard", async (_req, res) => {
    const owner = ownerOf(res);
    const [resumes, reports, matches, interviews, usage] = await Promise.all([
      Resume.countDocuments({ owner }),
      Report.find({ owner })
        .select("overall createdAt")
        .sort(newest)
        .limit(5)
        .lean(),
      Match.countDocuments({ owner }),
      Interview.countDocuments({ owner, completedAt: { $ne: null } }),
      AiUsage.findOne({ owner, day: new Date().toISOString().slice(0, 10) })
        .select("calls inputTokens outputTokens -_id")
        .lean(),
    ]);
    res.json({
      resumes,
      reports,
      matches,
      interviews,
      usage,
      mode: ai ? "ai" : "practice",
    });
  });
  router.get("/resumes", async (_req, res) => {
    res.json(
      await Resume.find({ owner: ownerOf(res) })
        .select(resumeMeta)
        .sort(newest)
        .limit(50)
        .lean(),
    );
  });
  router.post("/resumes/upload", workload, upload, async (req, res) => {
    const owner = ownerOf(res);
    const file = req.file;
    if (!file)
      throw new CareerError(
        400,
        "MISSING_FILE",
        "Choose a PDF or DOCX resume.",
      );
    const format = detectDocument(file.originalname, file.buffer);
    const filename =
      file.originalname
        .split(/[\\/]/)
        .at(-1)
        ?.replace(/[\u0000-\u001f\u007f]/g, "")
        .slice(0, 180) || "resume." + format;
    const versionOf = z
      .object({ versionOf: id.optional() })
      .strict()
      .parse(req.body ?? {}).versionOf;
    const previous = versionOf
      ? await Resume.findOne({ _id: versionOf, owner }).select("family").lean()
      : null;
    if (versionOf && !previous) throw missing();
    const family = previous?.family ?? new Types.ObjectId();
    const latest = previous
      ? await Resume.findOne({ owner, family })
          .select("revision")
          .sort({ revision: -1 })
          .lean()
      : null;
    const record = await Resume.create({
      owner,
      filename,
      family,
      revision: (latest?.revision ?? 0) + 1,
      size: file.size,
      format,
      status: "pending",
      file: file.buffer,
    }).catch((error) => {
      if (error.code === 11000) throw conflict();
      throw error;
    });
    try {
      if (enqueue) await enqueue(String(record._id));
      else await ingestResume(String(record._id), ocrUrl);
    } catch {
      await Resume.updateOne(
        { _id: record._id, owner, status: "pending" },
        {
          $set: {
            status: "failed",
            failure:
              "Resume processing could not start. Upload the file again.",
          },
          $unset: { file: 1 },
        },
      );
    }
    await requireOwner(owner);
    res
      .status(enqueue ? 202 : 201)
      .json(
        await Resume.findOne({ _id: record._id, owner })
          .select(resumeMeta)
          .lean(),
      );
  });
  router.get("/resumes/:id", async (req, res) => {
    const resume = await Resume.findOne({
      _id: id.parse(req.params.id),
      owner: ownerOf(res),
    })
      .select(resumeMeta + " +text")
      .lean();
    if (!resume) throw missing();
    res.json(resume);
  });
  router.delete("/resumes/:id", async (req, res) => {
    const owner = ownerOf(res),
      resume = id.parse(req.params.id);
    if (!(await Resume.deleteOne({ _id: resume, owner })).deletedCount)
      throw missing();
    await Promise.all([
      Report.deleteMany({ owner, resume }),
      Match.deleteMany({ owner, resume }),
      deleteImportedResumes(owner, resume),
    ]);
    res.sendStatus(204);
  });
  router.post("/resumes/:id/analyze", workload, async (req, res) => {
    const owner = ownerOf(res),
      resumeId = id.parse(req.params.id);
    const resume = await readyResume(owner, resumeId);
    const result = await Report.create({
      owner,
      resume: resumeId,
      ...(await analyze(owner, resume.text!, ai)),
    });
    await requireOwner(owner);
    if (!(await Resume.exists({ _id: resumeId, owner }))) {
      await result.deleteOne();
      throw missing();
    }
    res.status(201).json(result);
  });
  router.get("/resumes/:id/analyses", async (req, res) => {
    const owner = ownerOf(res),
      resume = id.parse(req.params.id);
    if (!(await Resume.exists({ _id: resume, owner }))) throw missing();
    res.json(
      await Report.find({ owner, resume }).sort(newest).limit(20).lean(),
    );
  });
  router.get("/resumes/:id/export", async (req, res) => {
    const owner = ownerOf(res),
      resume = id.parse(req.params.id);
    const [record, report] = await Promise.all([
      Resume.findOne({ _id: resume, owner }).select("filename revision").lean(),
      Report.findOne({ owner, resume }).sort(newest).lean(),
    ]);
    if (!record || !report) throw missing();
    const pdf = new PDFDocument({ margin: 54, size: "A4" });
    res.attachment("careerforge-resume-analysis.pdf").type("application/pdf");
    pdf.pipe(res);
    pdf.fontSize(24).text("CareerForge resume analysis").moveDown(0.5);
    pdf.fontSize(12).text(record.filename + " - version " + record.revision);
    pdf
      .text(
        "Estimated ATS score: " +
          report.overall +
          "/100. An employer’s ATS may evaluate it differently.",
      )
      .moveDown();
    for (const criterion of report.criteria) {
      pdf.fontSize(13).text(criterion.label + " - " + criterion.score + "/100");
      pdf
        .fontSize(11)
        .text(criterion.reason ?? "")
        .moveDown(0.5);
    }
    pdf.moveDown().fontSize(14).text("Suggestions");
    for (const note of report.feedback) pdf.fontSize(11).text("- " + note);
    if (report.summary)
      pdf
        .moveDown()
        .fontSize(11)
        .text("AI draft summary: " + report.summary);
    pdf.end();
  });
  router.post("/jobs/match", workload, async (req, res) => {
    const owner = ownerOf(res),
      data = jobInput.parse(req.body);
    const resume = await readyResume(owner, data.resumeId);
    const result = await Match.create({
      owner,
      resume: data.resumeId,
      title: data.title,
      description: data.description,
      ...(await matchJob(owner, resume.text!, data.description, ai, semantic)),
    });
    await requireOwner(owner);
    if (!(await Resume.exists({ _id: data.resumeId, owner }))) {
      await result.deleteOne();
      throw missing();
    }
    const { description: submittedDescription, ...publicMatch } =
      result.toObject();
    void submittedDescription;
    res.status(201).json(publicMatch);
  });
  router.get("/jobs/matches", async (_req, res) => {
    res.json(
      await Match.find({ owner: ownerOf(res) })
        .sort(newest)
        .limit(30)
        .lean(),
    );
  });
  router.get("/jobs/matches/:id", async (req, res) => {
    const result = await Match.findOne({
      _id: id.parse(req.params.id),
      owner: ownerOf(res),
    }).lean();
    if (!result) throw missing();
    res.json(result);
  });
  router.delete("/jobs/matches/:id", async (req, res) => {
    if (
      !(
        await Match.deleteOne({
          _id: id.parse(req.params.id),
          owner: ownerOf(res),
        })
      ).deletedCount
    )
      throw missing();
    res.sendStatus(204);
  });
  router.post("/interviews/start", workload, async (req, res) => {
    const owner = ownerOf(res),
      {
        resumeId,
        context: provided,
        ...setup
      } = interviewInput.parse(req.body);
    const resume = resumeId ? await readyResume(owner, resumeId) : null;
    const context = [provided, resume?.text?.slice(0, 6500)]
      .filter(Boolean)
      .join("\n\n")
      .slice(0, 9000);
    const question = await interviewQuestion(
      owner,
      { ...setup, context },
      0,
      undefined,
      ai,
    );
    const record = await Interview.create({
      owner,
      ...setup,
      context: provided,
      resume: resumeId,
      position: 0,
      question,
    });
    await requireOwner(owner);
    res.status(201).json(await Interview.findById(record._id).lean());
  });
  router.get("/interviews", async (_req, res) => {
    res.json(
      await Interview.find({ owner: ownerOf(res) })
        .select("role category level position total completedAt createdAt")
        .sort(newest)
        .limit(30)
        .lean(),
    );
  });
  router.get("/interviews/:id", async (req, res) => {
    const interview = await Interview.findOne({
      _id: id.parse(req.params.id),
      owner: ownerOf(res),
    }).lean();
    if (!interview) throw missing();
    res.json(interview);
  });
  router.post("/interviews/:id/answer", workload, async (req, res) => {
    const owner = ownerOf(res),
      interviewId = id.parse(req.params.id),
      input = answerInput.parse(req.body);
    const interview = await Interview.findOne({ _id: interviewId, owner })
      .select("+context")
      .lean();
    if (!interview) throw missing();
    if (interview.completedAt || interview.position !== input.position)
      throw conflict();
    const evaluation = await evaluateAnswer(
      owner,
      interview.question,
      input.answer,
      ai,
    );
    const turn = {
      question: interview.question,
      answer: input.answer,
      ...evaluation,
    };
    const position = interview.position + 1;
    const linked =
      position < interview.total && ai && interview.resume
        ? await Resume.findOne({
            _id: interview.resume,
            owner,
            status: "ready",
          })
            .select("+text")
            .lean()
        : null;
    const context = [interview.context, linked?.text?.slice(0, 6500)]
      .filter(Boolean)
      .join("\n\n")
      .slice(0, 9000);
    const next =
      position < interview.total
        ? {
            position,
            question: await interviewQuestion(
              owner,
              {
                role: interview.role,
                category: category.parse(interview.category),
                level: interview.level,
                context,
              },
              position,
              {
                turn,
                earlierQuestions: interview.turns.map((item) => item.question),
              },
              ai,
            ),
          }
        : { position, completedAt: new Date() };
    const result = await Interview.findOneAndUpdate(
      { _id: interviewId, owner, completedAt: null, position: input.position },
      { $set: next, $push: { turns: turn } },
      { returnDocument: "after" },
    ).lean();
    if (!result) throw conflict();
    res.json(result);
  });
  router.post("/interviews/:id/complete", async (req, res) => {
    const result = await Interview.findOneAndUpdate(
      {
        _id: id.parse(req.params.id),
        owner: ownerOf(res),
        completedAt: null,
        position: { $gt: 0 },
      },
      { $set: { completedAt: new Date() } },
      { returnDocument: "after" },
    ).lean();
    if (!result) throw conflict();
    res.json(result);
  });
  router.get("/interviews/:id/report", async (req, res) => {
    const result = await Interview.findOne({
      _id: id.parse(req.params.id),
      owner: ownerOf(res),
      completedAt: { $ne: null },
    }).lean();
    if (!result) throw missing();
    const scores = result.turns
      .flatMap((turn) => [
        turn.scores?.accuracy,
        turn.scores?.clarity,
        turn.scores?.reasoning,
        turn.scores?.completeness,
      ])
      .filter((score): score is number => typeof score === "number");
    res.json({
      interview: result,
      overall: scores.length
        ? Math.round(
            scores.reduce((sum, value) => sum + value, 0) / scores.length,
          )
        : null,
    });
  });
  return router;
}
