import { Schema, model } from "mongoose";
export const User = model(
  "User",
  new Schema(
    {
      email: { type: String, required: true, unique: true },
      name: { type: String, required: true },
      desiredRole: { type: String, default: "" },
      currentRole: String,
      education: String,
      workExperience: String,
      projects: String,
      preferredLanguages: String,
      preferredLocation: String,
      careerPreferences: String,
      hasPhoto: { type: Boolean, default: false },
      photo: { type: Buffer, select: false },
      passwordHash: { type: String, select: false },
      googleSub: { type: String, unique: true, sparse: true, select: false },
      role: { type: String, enum: ["user", "admin"], default: "user" },
      experienceLevel: {
        type: String,
        enum: ["student", "entry", "mid", "senior"],
      },
      skills: { type: [String], default: [] },
      onboardedAt: Date,
      version: { type: Number, default: 0, select: false },
      emailVerifiedAt: Date,
      plannerEmails: { type: Boolean, default: false },
      verifyDigest: { type: String, index: { sparse: true } },
      verifyExpiresAt: Date,
      resetDigest: { type: String, index: { sparse: true } },
      resetExpiresAt: Date,
    },
    { timestamps: true },
  ),
);
const session = new Schema(
  {
    _id: { type: String, required: true },
    userId: { type: Schema.Types.ObjectId, required: true, index: true },
    nonceHash: { type: String, required: true },
    expiresAt: { type: Date, required: true },
    revoked: { type: Boolean, default: false },
    version: { type: Number, default: 0 },
    client: { type: String, enum: ["web", "mobile"], default: "web" },
    device: String,
  },
  { timestamps: true },
);
session.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
export const Session = model("Session", session);
