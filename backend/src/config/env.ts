import { z } from "zod";
const settings = z
  .object({
    NODE_ENV: z
      .enum(["development", "test", "production"])
      .default("development"),
    PORT: z.coerce.number().int().min(1).max(65535).default(5000),
    PROCESS_ROLE: z.enum(["all", "api", "worker"]).default("all"),
    PROCESS_RELEASE: z
      .string()
      .regex(/^[a-zA-Z0-9_-]{1,64}$/)
      .default("local"),
    FRONTEND_URL: z
      .string()
      .url()
      .refine((value) => {
        try {
          return new URL(value).origin === value && /^https?:/.test(value);
        } catch {
          return false;
        }
      }, "Use an HTTP(S) origin without a path or trailing slash"),
    MONGODB_URI: z.string().regex(/^mongodb(?:\+srv)?:\/\//),
    REDIS_URL: z
      .string()
      .regex(/^rediss?:\/\//)
      .optional(),
    JWT_ACCESS_SECRET: z.string().min(32),
    JWT_REFRESH_SECRET: z.string().min(32),
    SMTP_URL: z
      .string()
      .url()
      .regex(/^smtps?:\/\//)
      .optional(),
    SMTP_FROM: z.email().optional(),
    DEV_MAIL_DIRECTORY: z.string().min(1).optional(),
    GOOGLE_CLIENT_ID: z.string().min(1).optional(),
    GOOGLE_CLIENT_SECRET: z.string().min(1).optional(),
    GOOGLE_REDIRECT_URI: z.url().optional(),
    GOOGLE_MOBILE_CLIENT_ID: z
      .string()
      .regex(/^[a-zA-Z0-9-]+\.apps\.googleusercontent\.com$/)
      .optional(),
    AI_OPENAI_API_KEY: z.string().min(1).optional(),
    AI_OPENAI_MODEL: z.string().trim().min(1).optional(),
    AI_OPENAI_EMBEDDING_MODEL: z.string().trim().min(1).optional(),
    OCR_SERVICE_URL: z
      .url({ protocol: /^https?$/ })
      .refine((value) => {
        if (!URL.canParse(value)) return false;
        const url = new URL(value);
        return !url.username && !url.password && !url.hash;
      }, "Use an OCR endpoint URL without credentials or a fragment")
      .optional(),
    KNOWLEDGE_VECTOR_INDEX: z
      .string()
      .regex(/^[a-zA-Z0-9_-]{1,64}$/)
      .optional(),
    KNOWLEDGE_VECTOR_DIMENSIONS: z.coerce
      .number()
      .int()
      .min(128)
      .max(3072)
      .default(1536),
  })
  .refine(
    (v) => v.JWT_ACCESS_SECRET !== v.JWT_REFRESH_SECRET,
    "Use independent signing keys",
  )
  .refine(
    (v) => v.NODE_ENV !== "production" || v.FRONTEND_URL.startsWith("https://"),
    {
      path: ["FRONTEND_URL"],
      message: "Production requires HTTPS",
    },
  )
  .refine(
    (v) =>
      (v.NODE_ENV !== "production" && v.PROCESS_ROLE === "all") ||
      v.REDIS_URL !== undefined,
    {
      path: ["REDIS_URL"],
      message: "Production and split process roles require Redis",
    },
  )
  .refine((v) => !v.SMTP_URL || !!v.SMTP_FROM, {
    path: ["SMTP_FROM"],
    message: "SMTP requires a sender address",
  })
  .refine((v) => !v.DEV_MAIL_DIRECTORY || v.NODE_ENV === "development", {
    path: ["DEV_MAIL_DIRECTORY"],
    message: "The local outbox requires development mode",
  })
  .refine(
    (v) =>
      [
        v.GOOGLE_CLIENT_ID,
        v.GOOGLE_CLIENT_SECRET,
        v.GOOGLE_REDIRECT_URI,
      ].filter(Boolean).length %
        3 ===
      0,
    {
      path: ["GOOGLE_CLIENT_ID"],
      message: "Configure all three Google OAuth variables",
    },
  )
  .refine(
    (v) =>
      !v.GOOGLE_REDIRECT_URI ||
      v.GOOGLE_REDIRECT_URI === v.FRONTEND_URL + "/api/v1/auth/google/callback",
    {
      path: ["GOOGLE_REDIRECT_URI"],
      message: "Use the callback URL on the web app origin",
    },
  )
  .refine((v) => !!v.AI_OPENAI_API_KEY === !!v.AI_OPENAI_MODEL, {
    path: ["AI_OPENAI_MODEL"],
    message: "Set both OpenAI key and model to enable AI mode",
  })
  .refine((v) => !v.AI_OPENAI_EMBEDDING_MODEL || !!v.AI_OPENAI_API_KEY, {
    path: ["AI_OPENAI_EMBEDDING_MODEL"],
    message: "Semantic matching requires the OpenAI chat configuration",
  })
  .refine((v) => !v.KNOWLEDGE_VECTOR_INDEX || !!v.AI_OPENAI_EMBEDDING_MODEL, {
    path: ["KNOWLEDGE_VECTOR_INDEX"],
    message: "An Atlas index requires the OpenAI embedding configuration",
  });
export type Settings = z.infer<typeof settings>;
export function parseSettings(input: NodeJS.ProcessEnv) {
  const result = settings.safeParse(input);
  if (!result.success)
    throw new Error(
      "Invalid configuration: " +
        result.error.issues
          .map((i) => i.path.join(".") || i.message)
          .join(", "),
    );
  return result.data;
}
