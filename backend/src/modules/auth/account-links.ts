import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { User } from "../users/models.js";
import { digest } from "./tokens.js";
import type { SendMail } from "./mail.js";

const linkDetails = {
  verify: {
    path: "/verify-email",
    subject: "Verify your CareerForge email",
    validity: 24 * 3600,
  },
  reset: {
    path: "/reset-password",
    subject: "Reset your CareerForge password",
    validity: 30 * 60,
  },
} as const;
export type LinkPurpose = keyof typeof linkDetails;

export async function sendAccountLink(
  purpose: LinkPurpose,
  email: string,
  origin: string,
  send: SendMail,
) {
  const details = linkDetails[purpose];
  const token = randomBytes(32).toString("base64url");
  const digestField = `${purpose}Digest`;
  const expiryField = `${purpose}ExpiresAt`;
  const now = Date.now();
  const user = await User.findOneAndUpdate(
    {
      email,
      ...(purpose === "verify" ? { emailVerifiedAt: null } : {}),
      $or: [
        { [expiryField]: null },
        {
          [expiryField]: {
            $lte: new Date(now + (details.validity - 60) * 1000),
          },
        },
      ],
    },
    {
      $set: {
        [digestField]: digest(token),
        [expiryField]: new Date(now + details.validity * 1000),
      },
    },
  ).select("_id");
  if (!user) return;
  const link = new URL(details.path, origin);
  link.hash = new URLSearchParams({ token }).toString();
  try {
    await send({
      to: email,
      subject: details.subject,
      text: `${details.subject}\n\n${link.href}\n\nIf you did not request this, you can ignore this message.`,
    });
  } catch (error) {
    await User.updateOne(
      { _id: user._id, [digestField]: digest(token) },
      { $unset: { [digestField]: 1, [expiryField]: 1 } },
    );
    throw error;
  }
}

export async function verifyEmail(token: string) {
  const result = await User.updateOne(
    {
      verifyDigest: digest(token),
      verifyExpiresAt: { $gt: new Date() },
      emailVerifiedAt: null,
    },
    {
      $set: { emailVerifiedAt: new Date() },
      $unset: { verifyDigest: 1, verifyExpiresAt: 1 },
    },
  );
  return result.modifiedCount === 1;
}

export async function resetPassword(token: string, password: string) {
  const filter = {
    resetDigest: digest(token),
    resetExpiresAt: { $gt: new Date() },
  };
  if (!(await User.exists(filter))) return false;
  const passwordHash = await bcrypt.hash(password, 12);
  const result = await User.updateOne(
    { ...filter, resetExpiresAt: { $gt: new Date() } },
    {
      $set: { passwordHash },
      $inc: { version: 1 },
      $unset: { resetDigest: 1, resetExpiresAt: 1 },
    },
  );
  return result.modifiedCount === 1;
}
