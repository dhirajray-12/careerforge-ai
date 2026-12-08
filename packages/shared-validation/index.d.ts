import type { ZodType } from "zod";
export const login: ZodType<{ email: string; password: string }>;
export const register: ZodType<{
  email: string;
  password: string;
  name: string;
}>;
export const profile: ZodType<{ name: string; desiredRole: string }>;
export const emailRequest: ZodType<{ email: string }>;
export const emailVerification: ZodType<{ token: string }>;
export const passwordReset: ZodType<{ token: string; password: string }>;
export const passwordChange: ZodType<{
  currentPassword: string;
  password: string;
}>;
export const accountDeletion: ZodType<{ password: string }>;
export const onboarding: ZodType<{
  name: string;
  desiredRole: string;
  experienceLevel: "student" | "entry" | "mid" | "senior";
  skills: string[];
  currentRole?: string;
  education?: string;
  workExperience?: string;
  projects?: string;
  preferredLanguages?: string;
  preferredLocation?: string;
  careerPreferences?: string;
}>;
