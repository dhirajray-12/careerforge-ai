import { z } from "zod";
const settings = z.object({
  NODE_ENV: z.enum(["development","test","production"]).default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(5000),
  FRONTEND_URL: z.string().url().refine(value => {
    try { return new URL(value).origin === value && /^https?:/.test(value); }
    catch { return false; }
  }, "Use an HTTP(S) origin without a path or trailing slash"),
  MONGODB_URI: z.string().regex(/^mongodb(?:\+srv)?:\/\//),
  REDIS_URL: z.string().regex(/^rediss?:\/\//),
  JWT_ACCESS_SECRET: z.string().min(32),
  JWT_REFRESH_SECRET: z.string().min(32)
}).refine(v => v.JWT_ACCESS_SECRET !== v.JWT_REFRESH_SECRET, "Use independent signing keys")
  .refine(v => v.NODE_ENV !== "production" || v.FRONTEND_URL.startsWith("https://"), {
    path: ["FRONTEND_URL"], message: "Production requires HTTPS"
  });
export type Settings = z.infer<typeof settings>;
export function parseSettings(input: NodeJS.ProcessEnv) {
  const result = settings.safeParse(input);
  if (!result.success) throw new Error("Invalid configuration: " + result.error.issues.map(i => i.path.join(".") || i.message).join(", "));
  return result.data;
}
