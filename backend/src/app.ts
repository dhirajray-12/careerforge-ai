import express, { type ErrorRequestHandler } from "express";
import cookieParser from "cookie-parser";
import helmet from "helmet";
import { rateLimit, type Store } from "express-rate-limit";
import bcrypt from "bcryptjs";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import type { Logger } from "pino";
import { z, ZodError } from "zod";
import {
  profile,
  login,
  register,
  emailRequest,
  emailVerification,
  passwordReset,
  passwordChange,
  accountDeletion,
  onboarding,
} from "@careerforge/validation";
import { Session, User } from "./modules/users/models.js";
import {
  digest,
  lifetime,
  tokens,
  Unauthorized,
} from "./modules/auth/tokens.js";
import type { Settings } from "./config/env.js";
import {
  sendAccountLink,
  verifyEmail,
  resetPassword,
  type LinkPurpose,
} from "./modules/auth/account-links.js";
import type { SendMail } from "./modules/auth/mail.js";
import type { Session as SessionDto } from "@careerforge/types";
import multer from "multer";
import sharp from "sharp";
import { careerRouter } from "./modules/career/routes.js";
import { plannerRouter } from "./modules/planner/routes.js";
import {
  Application,
  Communication,
  PlannerNotice,
  ResumeDraft,
  Roadmap,
  deletePlannerData,
} from "./modules/planner/models.js";
import {
  CareerError,
  type EmbeddingSimilarity,
  type StructuredAI,
} from "./modules/career/ai.js";
import { DocumentError } from "./modules/career/documents.js";
import {
  deleteCareerData,
  Resume,
  Report,
  Interview,
  Match,
  AiUsage,
} from "./modules/career/models.js";
import {
  googleAccount,
  type GoogleMobile,
  type GoogleOAuth,
} from "./modules/auth/google.js";
import {
  knowledgeRouter,
  type KnowledgeTools,
} from "./modules/knowledge/routes.js";
import {
  deleteKnowledgeData,
  KnowledgeDocument,
  KnowledgeConversation,
  KnowledgeChunk,
} from "./modules/knowledge/models.js";

const profileFields =
  "name email desiredRole emailVerifiedAt role experienceLevel skills onboardedAt currentRole education workExperience projects preferredLanguages preferredLocation careerPreferences hasPhoto plannerEmails";
const photoUpload = multer({
  limits: { fileSize: 1024 * 1024, files: 1, fields: 0 },
}).single("photo");
function supportedImage(file: Express.Multer.File) {
  const { buffer, mimetype } = file;
  if (mimetype === "image/jpeg")
    return buffer.subarray(0, 3).toString("hex") === "ffd8ff";
  if (mimetype === "image/png")
    return buffer.subarray(0, 8).toString("hex") === "89504e470d0a1a0a";
  return (
    mimetype === "image/webp" &&
    buffer.toString("ascii", 0, 4) === "RIFF" &&
    buffer.toString("ascii", 8, 12) === "WEBP"
  );
}
const versionFilter = (version: number) =>
  version === 0 ? { $in: [0, null] } : version;

export function createApp(
  config: Settings,
  ready: () => Promise<boolean>,
  logger?: Logger,
  sendMail?: SendMail,
  options: {
    google?: GoogleOAuth;
    googleMobile?: GoogleMobile;
    rateLimitStore?: Store;
    ai?: StructuredAI;
    semantic?: EmbeddingSimilarity;
    enqueueResume?: (id: string) => Promise<void>;
    knowledge?: KnowledgeTools;
  } = {},
) {
  const app = express();
  const auth = tokens(config);
  const cookie = {
    httpOnly: true,
    secure: config.NODE_ENV === "production",
    sameSite: "strict" as const,
    path: "/api/v1/auth",
  };
  const api = express.Router();
  const dummyHash = bcrypt.hashSync(randomUUID(), 12);
  app.disable("x-powered-by");
  if (config.NODE_ENV === "production") app.set("trust proxy", "loopback");
  app.use(
    helmet(),
    (req, res, next) => {
      const requestId = randomUUID();
      const start = performance.now();
      res.set("X-Request-ID", requestId).set("Cache-Control", "no-store");
      res.on("finish", () =>
        logger?.info(
          {
            requestId,
            method: req.method,
            route: req.route?.path,
            status: res.statusCode,
            durationMs: Math.round(performance.now() - start),
          },
          "HTTP request",
        ),
      );
      if (req.headers.origin && req.headers.origin !== config.FRONTEND_URL) {
        res.status(403).json({ error: "ORIGIN_DENIED" });
        return;
      }
      next();
    },
    express.json({ limit: "16kb" }),
    cookieParser(),
  );
  app.use("/api/v1", api);
  api.get(["/health", "/health/live"], (_req, res) =>
    res.json({ status: "live" }),
  );
  api.get("/health/ready", async (_req, res) => {
    const ok = await ready().catch(() => false);
    res.status(ok ? 200 : 503).json({ status: ok ? "ready" : "unavailable" });
  });
  api.use(
    "/auth",
    rateLimit({
      windowMs: 60000,
      limit: 30,
      standardHeaders: "draft-7",
      legacyHeaders: false,
      message: { error: "RATE_LIMITED" },
      store: options.rateLimitStore,
    }),
  );
  const mobile = (req: express.Request) =>
    !req.headers.origin && req.get("X-CareerForge-Client") === "mobile";
  function sessionResponse(
    req: express.Request,
    res: express.Response,
    refresh: string,
    expires: number,
    accessToken: string,
  ) {
    if (mobile(req)) res.json({ accessToken, refreshToken: refresh });
    else
      res
        .cookie("refresh", refresh, {
          ...cookie,
          expires: new Date(expires * 1000),
        })
        .json({ accessToken });
  }
  function refreshCredential(req: express.Request): unknown {
    return mobile(req) ? req.body?.refreshToken : req.cookies.refresh;
  }
  function deliverLink(purpose: LinkPurpose, email: string) {
    if (sendMail)
      void sendAccountLink(purpose, email, config.FRONTEND_URL, sendMail).catch(
        () => logger?.warn({ purpose }, "Account email delivery failed"),
      );
  }
  async function activeSession(sid: string, user: string) {
    const account = await User.findById(user).select("+version").lean();
    if (!account) throw new Unauthorized();
    const version = account.version ?? 0;
    return {
      version,
      role: account.role ?? "user",
      predicate: {
        _id: sid,
        userId: user,
        revoked: false,
        expiresAt: { $gt: new Date() },
        version: versionFilter(version),
      },
    };
  }
  async function openSession(
    req: express.Request,
    user: { _id: unknown; version?: number },
  ) {
    const sid = randomUUID();
    const now = Math.floor(Date.now() / 1000);
    const expires = now + lifetime;
    const userId = String(user._id);
    const refresh = await auth.issue(userId, sid, true, expires);
    await Session.create({
      _id: sid,
      userId,
      nonceHash: digest(refresh),
      expiresAt: new Date(expires * 1000),
      version: user.version ?? 0,
      client: mobile(req) ? "mobile" : "web",
      device: req.get("User-Agent")?.slice(0, 180),
    });
    return {
      refresh,
      expires,
      access: await auth.issue(userId, sid, false, now + 900),
    };
  }
  const oauthCookie = {
    ...cookie,
    sameSite: "lax" as const,
    path: "/api/v1/auth/google/callback",
  };
  api.get("/auth/options", (_req, res) =>
    res.json({
      google: !!options.google,
      googleMobile: !!options.googleMobile,
    }),
  );
  const mobileGoogleInput = z
    .object({ idToken: z.string().min(1).max(8000) })
    .strict();
  api.post("/auth/google/mobile", async (req, res) => {
    if (!mobile(req)) throw new Unauthorized();
    if (!options.googleMobile) {
      res.status(503).json({ error: "GOOGLE_UNAVAILABLE" });
      return;
    }
    const { idToken } = mobileGoogleInput.parse(req.body);
    const user = await googleAccount(await options.googleMobile(idToken));
    const session = await openSession(req, user);
    sessionResponse(req, res, session.refresh, session.expires, session.access);
  });
  api.get("/auth/google", (_req, res) => {
    if (!options.google) {
      res.status(503).json({ error: "GOOGLE_UNAVAILABLE" });
      return;
    }
    const state = randomBytes(32).toString("base64url");
    const verifier = randomBytes(32).toString("base64url");
    const challenge = createHash("sha256").update(verifier).digest("base64url");
    res.cookie("google_flow", state + "." + verifier, {
      ...oauthCookie,
      maxAge: 10 * 60 * 1000,
    });
    res.redirect(options.google.authorizationUrl(state, challenge));
  });
  api.get("/auth/google/callback", async (req, res) => {
    const saved =
      typeof req.cookies.google_flow === "string"
        ? req.cookies.google_flow.split(".")
        : [];
    res.clearCookie("google_flow", oauthCookie);
    const { state, code } = req.query;
    if (
      !options.google ||
      saved.length !== 2 ||
      state !== saved[0] ||
      typeof code !== "string" ||
      !code ||
      code.length > 3000
    ) {
      res.redirect(config.FRONTEND_URL + "/login?oauth=failed");
      return;
    }
    try {
      const identity = await options.google.verifyCode(code, saved[1]);
      const user = await googleAccount(identity);
      const session = await openSession(req, user);
      res.cookie("refresh", session.refresh, {
        ...cookie,
        expires: new Date(session.expires * 1000),
      });
      res.redirect(config.FRONTEND_URL + "/workspace");
    } catch {
      logger?.warn("Google sign-in failed");
      res.redirect(config.FRONTEND_URL + "/login?oauth=failed");
    }
  });
  api.post("/auth/register", async (req, res) => {
    const data = register.parse(req.body);
    await User.create({
      email: data.email,
      name: data.name,
      passwordHash: await bcrypt.hash(data.password, 12),
    });
    res.status(201).json({ registered: true });
    deliverLink("verify", data.email);
  });
  for (const [path, purpose] of [
    ["/auth/forgot-password", "reset"],
    ["/auth/resend-verification", "verify"],
  ] as const) {
    api.post(path, (req, res) => {
      const { email } = emailRequest.parse(req.body);
      if (!sendMail) {
        res.status(503).json({ error: "EMAIL_UNAVAILABLE" });
        return;
      }
      res.sendStatus(202);
      deliverLink(purpose, email);
    });
  }
  api.post("/auth/verify-email", async (req, res) => {
    const { token } = emailVerification.parse(req.body);
    if (await verifyEmail(token)) res.sendStatus(204);
    else res.status(400).json({ error: "INVALID_ACCOUNT_LINK" });
  });
  api.post("/auth/reset-password", async (req, res) => {
    const { token, password } = passwordReset.parse(req.body);
    if (await resetPassword(token, password))
      res.clearCookie("refresh", cookie).sendStatus(204);
    else res.status(400).json({ error: "INVALID_ACCOUNT_LINK" });
  });
  api.post("/auth/login", async (req, res) => {
    const data = login.parse(req.body);
    const user = await User.findOne({ email: data.email }).select(
      "+passwordHash +version",
    );
    const valid = await bcrypt.compare(
      data.password,
      user?.passwordHash ?? dummyHash,
    );
    if (!valid || !user?.passwordHash) throw new Unauthorized();
    const session = await openSession(req, user);
    sessionResponse(req, res, session.refresh, session.expires, session.access);
  });
  api.post("/auth/refresh", async (req, res) => {
    const old = refreshCredential(req);
    if (typeof old !== "string") throw new Unauthorized();
    const { sid, user, expires } = await auth.verify(old, true);
    const { predicate } = await activeSession(sid, user);
    const replacement = await auth.issue(user, sid, true, expires);
    const result = await Session.updateOne(
      {
        ...predicate,
        nonceHash: digest(old),
      },
      { $set: { nonceHash: digest(replacement) } },
    );
    if (!result.modifiedCount) {
      await Session.updateOne(
        { _id: sid, userId: user },
        { $set: { revoked: true } },
      );
      throw new Unauthorized();
    }
    sessionResponse(
      req,
      res,
      replacement,
      expires,
      await auth.issue(user, sid, false, Math.floor(Date.now() / 1000) + 900),
    );
  });
  api.post("/auth/logout", async (req, res) => {
    const credential = refreshCredential(req);
    if (credential) {
      const { sid, user } = await auth
        .verify(credential, true)
        .catch((error) => {
          if (error instanceof Unauthorized)
            return { sid: undefined, user: undefined };
          throw error;
        });
      if (sid && user) {
        await Session.updateOne(
          { _id: sid, userId: user },
          { $set: { revoked: true } },
        );
      }
    }
    res.clearCookie("refresh", cookie).sendStatus(204);
  });
  const requireSession: express.RequestHandler = async (req, res, next) => {
    const header = req.headers.authorization;
    const { sid, user } = await auth.verify(
      header?.startsWith("Bearer ") ? header.slice(7) : undefined,
      false,
    );
    const { version, predicate, role } = await activeSession(sid, user);
    if (!(await Session.exists(predicate))) throw new Unauthorized();
    res.locals.user = user;
    res.locals.sid = sid;
    res.locals.version = version;
    res.locals.role = role;
    next();
  };
  api.use(["/resumes", "/jobs", "/interviews", "/career"], requireSession);
  api.use(["/documents", "/chat", "/knowledge"], requireSession);
  api.use(
    [
      "/applications",
      "/resume-drafts",
      "/communications",
      "/skills",
      "/roadmaps",
      "/notifications",
      "/planner",
    ],
    requireSession,
  );
  api.use(plannerRouter(options.ai, !!sendMail && !!config.REDIS_URL));
  api.use(
    knowledgeRouter({ ...options.knowledge, ocrUrl: config.OCR_SERVICE_URL }),
  );
  api.use(
    careerRouter({
      ai: options.ai,
      semantic: options.semantic,
      enqueue: options.enqueueResume,
      ocrUrl: config.OCR_SERVICE_URL,
    }),
  );
  api.post("/auth/logout-all", requireSession, async (_req, res) => {
    await Session.updateMany(
      { userId: res.locals.user, revoked: false },
      { $set: { revoked: true } },
    );
    res.clearCookie("refresh", cookie).sendStatus(204);
  });
  api.get("/admin/summary", requireSession, async (_req, res) => {
    if (res.locals.role !== "admin") {
      res.status(403).json({ error: "FORBIDDEN" });
      return;
    }
    const [accounts, connected] = await Promise.all([
      User.estimatedDocumentCount(),
      ready().catch(() => false),
    ]);
    res.json({ accounts, ready: connected });
  });
  api.use("/users/me", requireSession);
  api.get("/users/me/photo", async (_req, res) => {
    const user = await User.findById(res.locals.user).select("+photo");
    if (!user?.photo) {
      res.status(404).json({ error: "NOT_FOUND" });
      return;
    }
    res.type("image/jpeg").send(user.photo);
  });
  api.put("/users/me/photo", photoUpload, async (req, res) => {
    if (!req.file || !supportedImage(req.file)) {
      res.status(400).json({ error: "INVALID_IMAGE" });
      return;
    }
    let photo: Buffer;
    try {
      const image = sharp(req.file.buffer, { limitInputPixels: 12_000_000 });
      const { format } = await image.metadata();
      if (format !== "jpeg" && format !== "png" && format !== "webp") {
        res.status(400).json({ error: "INVALID_IMAGE" });
        return;
      }
      photo = await image
        .rotate()
        .resize(256, 256, { fit: "cover" })
        .jpeg({ quality: 85 })
        .toBuffer();
    } catch {
      res.status(400).json({ error: "INVALID_IMAGE" });
      return;
    }
    const result = await User.updateOne(
      { _id: res.locals.user },
      { $set: { photo, hasPhoto: true } },
    );
    if (!result.matchedCount) throw new Unauthorized();
    res.sendStatus(204);
  });
  api.delete("/users/me/photo", async (_req, res) => {
    await User.updateOne(
      { _id: res.locals.user },
      { $set: { hasPhoto: false }, $unset: { photo: 1 } },
    );
    res.sendStatus(204);
  });
  api.post("/users/me/password", async (req, res) => {
    const data = passwordChange.parse(req.body);
    const user = await User.findById(res.locals.user).select("+passwordHash");
    if (
      !user?.passwordHash ||
      !(await bcrypt.compare(data.currentPassword, user.passwordHash))
    ) {
      res.status(403).json({ error: "INVALID_CURRENT_PASSWORD" });
      return;
    }
    const result = await User.updateOne(
      {
        _id: user._id,
        passwordHash: user.passwordHash,
        version: versionFilter(res.locals.version),
      },
      {
        $set: { passwordHash: await bcrypt.hash(data.password, 12) },
        $inc: { version: 1 },
        $unset: { resetDigest: 1, resetExpiresAt: 1 },
      },
    );
    if (result.modifiedCount !== 1) throw new Unauthorized();
    res.clearCookie("refresh", cookie).sendStatus(204);
  });
  api.delete("/users/me", async (req, res) => {
    const data = accountDeletion.parse(req.body);
    const user = await User.findById(res.locals.user).select("+passwordHash");
    if (
      !user?.passwordHash ||
      !(await bcrypt.compare(data.password, user.passwordHash))
    ) {
      res.status(403).json({ error: "INVALID_CURRENT_PASSWORD" });
      return;
    }
    const result = await User.deleteOne({
      _id: user._id,
      passwordHash: user.passwordHash,
      version: versionFilter(res.locals.version),
    });
    if (result.deletedCount !== 1) throw new Unauthorized();
    await Promise.all([
      Session.deleteMany({ userId: user._id }),
      deleteCareerData(String(user._id)),
      deleteKnowledgeData(String(user._id)),
      deletePlannerData(String(user._id)),
    ]);
    res.clearCookie("refresh", cookie).sendStatus(204);
  });
  api.put("/users/me/onboarding", async (req, res) => {
    const data = onboarding.parse(req.body);
    const user = await User.findByIdAndUpdate(
      res.locals.user,
      {
        $set: {
          ...data,
          skills: [...new Set(data.skills)],
          onboardedAt: new Date(),
        },
      },
      { returnDocument: "after" },
    )
      .select(profileFields)
      .lean();
    if (!user) throw new Unauthorized();
    res.json(user);
  });
  api.get("/users/me/export", async (_req, res) => {
    const user = await User.findById(res.locals.user)
      .select(profileFields + " createdAt updatedAt")
      .lean();
    if (!user) throw new Unauthorized();
    const sessions = await Session.find({ userId: user._id })
      .select("createdAt updatedAt expiresAt revoked device client")
      .sort({ createdAt: -1 })
      .limit(1000)
      .lean();
    const avatar = user.hasPhoto
      ? await User.findById(user._id).select("+photo")
      : null;
    const owner = user._id;
    const [
      resumes,
      reports,
      matches,
      interviews,
      usage,
      documents,
      conversations,
      chunks,
    ] = await Promise.all([
      Resume.find({ owner })
        .select("+text")
        .limit(200)
        .sort({ createdAt: -1 })
        .lean(),
      Report.find({ owner }).limit(200).sort({ createdAt: -1 }).lean(),
      Match.find({ owner })
        .select("+description")
        .limit(200)
        .sort({ createdAt: -1 })
        .lean(),
      Interview.find({ owner })
        .select("+context")
        .limit(200)
        .sort({ createdAt: -1 })
        .lean(),
      AiUsage.find({ owner }).limit(200).sort({ day: -1 }).lean(),
      KnowledgeDocument.find({ owner }).limit(40).lean(),
      KnowledgeConversation.find({ owner })
        .select("title turns createdAt updatedAt")
        .limit(35)
        .lean(),
      KnowledgeChunk.find({ owner })
        .select("document revision ordinal text")
        .limit(2400)
        .lean(),
    ]);
    const [
      applications,
      resumeDrafts,
      communications,
      roadmaps,
      notifications,
    ] = await Promise.all([
      Application.find({ owner }).sort({ updatedAt: -1 }).limit(200).lean(),
      ResumeDraft.find({ owner }).sort({ updatedAt: -1 }).limit(100).lean(),
      Communication.find({ owner }).sort({ updatedAt: -1 }).limit(200).lean(),
      Roadmap.find({ owner }).sort({ updatedAt: -1 }).limit(100).lean(),
      PlannerNotice.find({ owner }).sort({ createdAt: -1 }).limit(200).lean(),
    ]);
    res.attachment("careerforge-account.json").json({
      profile: user,
      sessions,
      career: { resumes, reports, matches, interviews, usage },
      planner: {
        applications,
        resumeDrafts,
        communications,
        roadmaps,
        notifications,
      },
      knowledge: { documents, conversations, chunks },
      ...(avatar?.photo
        ? {
            photo: {
              contentType: "image/jpeg",
              base64: avatar.photo.toString("base64"),
            },
          }
        : {}),
    });
  });
  api.delete("/users/me/sessions/:id", async (req, res) => {
    const id = req.params.id;
    if (typeof id !== "string" || !/^[0-9a-f-]{36}$/i.test(id)) {
      res.status(400).json({ error: "INVALID_INPUT" });
      return;
    }
    const result = await Session.updateOne(
      {
        _id: id,
        userId: res.locals.user,
        revoked: false,
        expiresAt: { $gt: new Date() },
        version: versionFilter(res.locals.version),
      },
      { $set: { revoked: true } },
    );
    if (!result.modifiedCount) {
      res.status(404).json({ error: "NOT_FOUND" });
      return;
    }
    if (id === res.locals.sid) res.clearCookie("refresh", cookie);
    res.sendStatus(204);
  });
  api.get("/users/me/sessions", async (_req, res) => {
    const sessions = await Session.find({
      userId: res.locals.user,
      revoked: false,
      expiresAt: { $gt: new Date() },
      version: versionFilter(res.locals.version),
    })
      .select("createdAt expiresAt device client")
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();
    res.json(
      sessions.map(
        ({ _id, createdAt, expiresAt, device, client }): SessionDto => ({
          id: _id,
          createdAt: createdAt.toISOString(),
          expiresAt: expiresAt.toISOString(),
          current: _id === res.locals.sid,
          device: device ?? undefined,
          client,
        }),
      ),
    );
  });
  api.get("/users/me", async (_req, res) => {
    const user = await User.findById(res.locals.user)
      .select(profileFields)
      .lean();
    if (!user) throw new Unauthorized();
    res.json({ ...user, skills: user.skills ?? [] });
  });
  api.patch("/users/me", async (req, res) => {
    const user = await User.findByIdAndUpdate(
      res.locals.user,
      { $set: profile.parse(req.body) },
      { returnDocument: "after" },
    )
      .select(profileFields)
      .lean();
    if (!user) throw new Unauthorized();
    res.json({ ...user, skills: user.skills ?? [] });
  });
  app.use((_req, res) => res.status(404).json({ error: "NOT_FOUND" }));
  const errors: ErrorRequestHandler = (err, _req, res, next) => {
    if (res.headersSent) {
      next(err);
      return;
    }
    if (err instanceof CareerError)
      res.status(err.status).json({ error: err.code, message: err.message });
    else if (err instanceof DocumentError)
      res.status(400).json({ error: "INVALID_RESUME", message: err.message });
    else if (err instanceof Unauthorized)
      res.status(401).json({ error: "UNAUTHORIZED" });
    else if (err instanceof ZodError || err.type === "entity.parse.failed")
      res.status(400).json({ error: "INVALID_INPUT" });
    else if (err.type === "entity.too.large" || err.code === "LIMIT_FILE_SIZE")
      res.status(413).json({ error: "PAYLOAD_TOO_LARGE" });
    else if (err instanceof multer.MulterError)
      res.status(400).json({
        error: _req.originalUrl.includes("/resumes/")
          ? "INVALID_RESUME"
          : _req.originalUrl.includes("/documents/")
            ? "INVALID_DOCUMENT"
            : "INVALID_IMAGE",
      });
    else if (err.code === 11000)
      res.status(409).json({ error: "ACCOUNT_CONFLICT" });
    else res.status(500).json({ error: "INTERNAL_ERROR" });
  };
  app.use(errors);
  return app;
}
