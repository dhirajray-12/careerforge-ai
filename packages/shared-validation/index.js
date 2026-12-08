import { z } from "zod";

const email = z.string().trim().email().max(254).toLowerCase();
const password = z
  .string()
  .min(12)
  .refine(
    (value) => new TextEncoder().encode(value).length <= 72,
    "Use at most 72 UTF-8 bytes",
  );
export const login = z.object({ email, password }).strict();
export const profile = z
  .object({
    name: z.string().trim().min(1).max(80),
    desiredRole: z.string().trim().max(100),
  })
  .strict();
export const register = login.extend({ name: profile.shape.name });
const token = z.string().regex(/^[A-Za-z0-9_-]{43}$/);
export const emailRequest = z.object({ email }).strict();
export const emailVerification = z.object({ token }).strict();
export const passwordReset = z.object({ token, password }).strict();
export const passwordChange = z
  .object({ currentPassword: password, password })
  .strict()
  .refine((v) => v.currentPassword !== v.password, {
    message: "Choose a different password",
    path: ["password"],
  });
export const accountDeletion = z.object({ password }).strict();
export const onboarding = profile
  .extend({
    experienceLevel: z.enum(["student", "entry", "mid", "senior"]),
    skills: z.array(z.string().trim().min(1).max(60)).max(20),
    currentRole: z.string().trim().max(100).optional(),
    education: z.string().trim().max(500).optional(),
    workExperience: z.string().trim().max(1000).optional(),
    projects: z.string().trim().max(1000).optional(),
    preferredLanguages: z.string().trim().max(200).optional(),
    preferredLocation: z.string().trim().max(200).optional(),
    careerPreferences: z.string().trim().max(500).optional(),
  })
  .strict();
