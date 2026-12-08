import { z } from "zod";

export const id = z.string().regex(/^[a-f\d]{24}$/i);
const text = (max: number) => z.string().trim().max(max);
const required = (max: number) => text(max).min(1);
const optional = (max: number) => text(max).optional();

export const stages = [
  "saved",
  "applied",
  "assessment",
  "interview-scheduled",
  "interview-completed",
  "offer",
  "rejected",
  "withdrawn",
] as const;
export const stage = z.enum(stages);
const applicationFields = z
  .object({
    company: required(100),
    role: required(120),
    description: optional(6500),
    jobUrl: text(500)
      .refine(
        (value) =>
          !value ||
          (URL.canParse(value) &&
            ["https:", "http:"].includes(new URL(value).protocol) &&
            !new URL(value).username &&
            !new URL(value).password),
        "Use an HTTP or HTTPS job link",
      )
      .optional(),
    recruiter: optional(120),
    contact: optional(200),
    location: optional(150),
    workMode: z.enum(["remote", "hybrid", "onsite", "unspecified"]).optional(),
    salary: optional(150),
    appliedOn: z.iso.date().nullable().optional(),
    interviewOn: z.iso.date().nullable().optional(),
    followUpOn: z.iso.date().nullable().optional(),
    notes: optional(4500),
    resumeId: id.nullable().optional(),
    matchId: id.nullable().optional(),
    status: stage.optional(),
  })
  .strict();
export const applicationInput = applicationFields;
export const applicationPatch = applicationFields
  .partial()
  .extend({ revision: z.number().int().min(1) })
  .strict();
export const applicationFilters = z
  .object({
    q: text(120).default(""),
    status: stage.optional(),
    page: z.coerce.number().int().min(1).max(1000).default(1),
    sort: z.enum(["recent", "company", "follow-up"]).default("recent"),
  })
  .strict();

const section = z
  .object({ id: z.uuid(), heading: required(80), body: text(2600) })
  .strict();
export const resumeContent = z
  .object({
    label: required(100),
    template: z.enum(["classic", "modern"]),
    name: required(120),
    headline: text(150),
    contact: text(200),
    sections: z
      .array(section)
      .min(1)
      .max(12)
      .refine(
        (items) => new Set(items.map((item) => item.id)).size === items.length,
        "Section ids must be unique",
      ),
  })
  .strict()
  .refine(
    (value) =>
      value.sections.reduce(
        (size, item) => size + item.body.length + item.heading.length,
        0,
      ) <= 11500,
    "Keep total resume text under 11,500 characters",
  );
export const resumeUpdate = z
  .object({ revision: z.number().int().min(1), content: resumeContent })
  .strict();
export const polishInput = z
  .object({
    operation: z.enum(["summary", "bullets", "project", "tailor"]),
    source: required(3500),
    target: optional(300),
  })
  .strict();

export const draftKinds = [
  "cover-letter",
  "application-email",
  "recruiter-message",
  "connection-request",
  "referral-request",
  "whatsapp",
  "interview-follow-up",
  "thank-you",
  "salary-negotiation",
  "offer-acceptance",
  "offer-rejection",
  "introduction",
] as const;
export const draftInput = z
  .object({
    kind: z.enum(draftKinds),
    tone: z.enum([
      "professional",
      "formal",
      "friendly",
      "concise",
      "confident",
    ]),
    company: optional(100),
    role: optional(120),
    recipient: optional(100),
    details: optional(3500),
    resumeId: id.optional(),
    applicationId: id.optional(),
  })
  .strict();
export const draftBody = z
  .object({ subject: text(150), body: required(4500) })
  .strict();
export const draftPatch = z
  .object({
    subject: optional(150),
    body: required(4500).optional(),
    favorite: z.boolean().optional(),
  })
  .strict();

export const learningInput = z
  .object({
    role: required(120),
    skills: z.array(required(60)).max(30).default([]),
    description: optional(5000),
    weeklyHours: z.number().int().min(1).max(30).default(5),
    goal: optional(340),
  })
  .strict();
export type ResumeContent = z.infer<typeof resumeContent>;
export type DraftInput = z.infer<typeof draftInput>;
export type LearningInput = z.infer<typeof learningInput>;
export type Stage = z.infer<typeof stage>;
