import { Schema, model } from "mongoose";
import { stages } from "./contracts.js";

const owner = {
  type: Schema.Types.ObjectId,
  required: true,
  index: true,
} as const;
const application = new Schema(
  {
    owner,
    company: { type: String, required: true },
    role: { type: String, required: true },
    description: String,
    jobUrl: String,
    recruiter: String,
    contact: String,
    location: String,
    workMode: String,
    salary: String,
    appliedOn: String,
    interviewOn: String,
    followUpOn: String,
    notes: String,
    resumeId: Schema.Types.ObjectId,
    matchId: Schema.Types.ObjectId,
    matchScore: Number,
    status: { type: String, enum: stages, required: true },
    revision: { type: Number, required: true, default: 1 },
    history: [{ _id: false, status: String, at: Date }],
  },
  { timestamps: true },
);
application.index({ owner: 1, updatedAt: -1, _id: -1 });
application.index({ owner: 1, followUpOn: 1 });
application.index({ owner: 1, interviewOn: 1 });
export const Application = model("CareerApplication", application);

const resumeDraft = new Schema(
  {
    owner,
    revision: { type: Number, required: true, default: 1 },
    content: { type: Schema.Types.Mixed, required: true },
    history: [
      { _id: false, revision: Number, at: Date, content: Schema.Types.Mixed },
    ],
  },
  { timestamps: true },
);
resumeDraft.index({ owner: 1, updatedAt: -1 });
export const ResumeDraft = model("CareerResumeDraft", resumeDraft);

const communication = new Schema(
  {
    owner,
    kind: { type: String, required: true },
    tone: { type: String, required: true },
    input: { type: Schema.Types.Mixed, required: true },
    subject: { type: String, default: "" },
    body: { type: String, required: true },
    source: { type: String, enum: ["template", "ai"], required: true },
    favorite: { type: Boolean, default: false },
  },
  { timestamps: true },
);
communication.index({ owner: 1, updatedAt: -1 });
export const Communication = model("CareerCommunication", communication);

const roadmap = new Schema(
  {
    owner,
    role: { type: String, required: true },
    weeklyHours: { type: Number, required: true },
    goal: String,
    source: { type: String, enum: ["rules", "ai"] },
    assessment: { type: Schema.Types.Mixed, required: true },
    steps: [
      {
        _id: false,
        id: String,
        skill: String,
        title: String,
        exercise: String,
        deliverable: String,
        week: Number,
        hours: Number,
        dueOn: String,
        completedAt: Date,
      },
    ],
  },
  { timestamps: true },
);
roadmap.index({ owner: 1, createdAt: -1 });
export const Roadmap = model("CareerRoadmap", roadmap);

const notice = new Schema(
  {
    owner,
    key: { type: String, required: true },
    kind: {
      type: String,
      enum: ["interview", "follow-up", "study"],
      required: true,
    },
    title: { type: String, required: true },
    link: { type: String, required: true },
    dueOn: { type: String, required: true },
    readAt: Date,
    emailState: { type: String, enum: ["sending", "failed", "sent"] },
    emailAttempts: { type: Number, default: 0 },
    emailRetryAt: Date,
    emailSentAt: Date,
  },
  { timestamps: true },
);
notice.index({ owner: 1, key: 1 }, { unique: true });
notice.index({ owner: 1, createdAt: -1 });
export const PlannerNotice = model("CareerPlannerNotice", notice);

export async function deletePlannerData(userId: string) {
  const filter = { owner: userId };
  await Promise.all([
    Application.deleteMany(filter),
    ResumeDraft.deleteMany(filter),
    Communication.deleteMany(filter),
    Roadmap.deleteMany(filter),
    PlannerNotice.deleteMany(filter),
  ]);
}
