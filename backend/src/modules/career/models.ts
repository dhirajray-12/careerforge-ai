import { Schema, model } from "mongoose";

const owner = {
  type: Schema.Types.ObjectId,
  required: true,
  index: true,
} as const;
const immutableOptions = { timestamps: true } as const;

const resume = new Schema(
  {
    owner,
    family: { type: Schema.Types.ObjectId, required: true },
    revision: { type: Number, required: true },
    filename: { type: String, required: true },
    size: { type: Number, required: true },
    format: { type: String, enum: ["pdf", "docx"], required: true },
    status: {
      type: String,
      enum: ["pending", "ready", "failed"],
      required: true,
    },
    file: { type: Buffer, select: false },
    text: { type: String, select: false },
    failure: String,
  },
  immutableOptions,
);
resume.index({ owner: 1, family: 1, revision: 1 }, { unique: true });
resume.index({ owner: 1, createdAt: -1 });
export const Resume = model("CareerResume", resume);

const report = new Schema(
  {
    owner,
    resume: { type: Schema.Types.ObjectId, required: true },
    overall: { type: Number, required: true },
    criteria: [{ _id: false, label: String, score: Number, reason: String }],
    sections: [String],
    details: [{ _id: false, label: String, lines: [String] }],
    contact: { email: String, phone: String },
    skills: [String],
    feedback: [String],
    summary: String,
    source: { type: String, enum: ["rules", "ai"], required: true },
  },
  immutableOptions,
);
report.index({ owner: 1, resume: 1, createdAt: -1 });
export const Report = model("CareerReport", report);

const match = new Schema(
  {
    owner,
    resume: { type: Schema.Types.ObjectId, required: true },
    title: { type: String, required: true },
    description: { type: String, required: true, select: false },
    overall: { type: Number, required: true },
    checks: [{ _id: false, skill: String, priority: String, evidence: String }],
    similarity: { type: Number, required: true },
    similarityMethod: {
      type: String,
      enum: ["semantic", "lexical"],
      required: true,
    },
    requirements: [String],
    responsibilities: [String],
    practice: { type: Schema.Types.Mixed, select: false },
    recommendations: [String],
    questions: [String],
    source: { type: String, enum: ["rules", "ai"], required: true },
  },
  immutableOptions,
);
match.index({ owner: 1, createdAt: -1 });
export const Match = model("CareerMatch", match);

const interview = new Schema(
  {
    owner,
    role: { type: String, required: true },
    category: { type: String, required: true },
    level: { type: String, required: true },
    context: { type: String, select: false },
    resume: { type: Schema.Types.ObjectId },
    question: { type: String, required: true },
    position: { type: Number, required: true },
    total: { type: Number, required: true },
    completedAt: Date,
    turns: [
      {
        _id: false,
        question: String,
        answer: String,
        scores: {
          accuracy: Number,
          clarity: Number,
          reasoning: Number,
          completeness: Number,
        },
        feedback: String,
        example: String,
        source: String,
      },
    ],
  },
  immutableOptions,
);
interview.index({ owner: 1, createdAt: -1 });
export const Interview = model("CareerInterview", interview);

const usage = new Schema(
  {
    owner,
    day: { type: String, required: true },
    calls: { type: Number, default: 0 },
    inputTokens: { type: Number, default: 0 },
    estimatedUsd: { type: Number, select: false },
    outputTokens: { type: Number, default: 0 },
  },
  immutableOptions,
);
usage.index({ owner: 1, day: 1 }, { unique: true });
export const AiUsage = model("CareerAiUsage", usage);

export async function deleteCareerData(userId: string) {
  const filter = { owner: userId };
  await Promise.all([
    Resume.deleteMany(filter),
    Report.deleteMany(filter),
    Match.deleteMany(filter),
    Interview.deleteMany(filter),
    AiUsage.deleteMany(filter),
  ]);
}
