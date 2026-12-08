import { createHash, randomUUID } from "node:crypto";
import { SignJWT, jwtVerify } from "jose";
import type { Settings } from "../../config/env.js";
export const digest = (value: string) =>
  createHash("sha256").update(value).digest("hex");
export const lifetime = 7 * 24 * 3600;
export class Unauthorized extends Error {}
export function tokens(config: Settings) {
  const key = (refresh: boolean) =>
    new TextEncoder().encode(
      refresh ? config.JWT_REFRESH_SECRET : config.JWT_ACCESS_SECRET,
    );
  const audience = (refresh: boolean) =>
    refresh ? "careerforge-refresh" : "careerforge-api";
  async function issue(
    user: string,
    sid: string,
    refresh: boolean,
    expires: number,
  ) {
    return new SignJWT({ sid })
      .setProtectedHeader({ alg: "HS256" })
      .setSubject(user)
      .setIssuer("careerforge")
      .setAudience(audience(refresh))
      .setIssuedAt()
      .setJti(randomUUID())
      .setExpirationTime(expires)
      .sign(key(refresh));
  }
  async function verify(value: unknown, refresh: boolean) {
    if (typeof value !== "string") throw new Unauthorized();
    try {
      const { payload } = await jwtVerify(value, key(refresh), {
        algorithms: ["HS256"],
        issuer: "careerforge",
        audience: audience(refresh),
      });
      if (!payload.sub || typeof payload.sid !== "string" || !payload.exp)
        throw new Unauthorized();
      return { user: payload.sub, sid: payload.sid, expires: payload.exp };
    } catch {
      throw new Unauthorized();
    }
  }
  return { issue, verify };
}
