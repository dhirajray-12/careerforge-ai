import {
  OAuth2Client,
  CodeChallengeMethod,
  type TokenPayload,
} from "google-auth-library";
import type { Settings } from "../../config/env.js";
import { User } from "../users/models.js";
import { Unauthorized } from "./tokens.js";

export type GoogleIdentity = {
  sub: string;
  email: string;
  name: string;
  authoritative: boolean;
};
export type GoogleOAuth = {
  authorizationUrl(state: string, challenge: string): string;
  verifyCode(code: string, verifier: string): Promise<GoogleIdentity>;
};

function identity(payload: TokenPayload | undefined): GoogleIdentity {
  if (!payload?.sub || !payload.email || payload.email_verified !== true)
    throw new Unauthorized();
  const email = payload.email.trim().toLowerCase();
  return {
    sub: payload.sub,
    email,
    name: payload.name?.trim().slice(0, 80) || email.split("@")[0].slice(0, 80),
    authoritative: email.endsWith("@gmail.com") || Boolean(payload.hd),
  };
}

export type GoogleMobile = (idToken: string) => Promise<GoogleIdentity>;

export function createGoogleMobile(config: Settings): GoogleMobile | undefined {
  const audience = config.GOOGLE_MOBILE_CLIENT_ID;
  if (!audience) return;
  const client = new OAuth2Client();
  return async (idToken) => {
    try {
      const ticket = await client.verifyIdToken({ idToken, audience });
      return identity(ticket.getPayload());
    } catch {
      throw new Unauthorized();
    }
  };
}

export function createGoogleOAuth(config: Settings): GoogleOAuth | undefined {
  const {
    GOOGLE_CLIENT_ID: clientId,
    GOOGLE_CLIENT_SECRET: clientSecret,
    GOOGLE_REDIRECT_URI: redirectUri,
  } = config;
  if (!clientId || !clientSecret || !redirectUri) return;
  const client = new OAuth2Client({ clientId, clientSecret, redirectUri });
  return {
    authorizationUrl: (state, challenge) =>
      client.generateAuthUrl({
        scope: ["openid", "email", "profile"],
        state,
        code_challenge_method: CodeChallengeMethod.S256,
        code_challenge: challenge,
      }),
    async verifyCode(code, verifier) {
      const { tokens } = await client.getToken({
        code,
        codeVerifier: verifier,
        redirect_uri: redirectUri,
      });
      if (!tokens.id_token) throw new Unauthorized();
      const ticket = await client.verifyIdToken({
        idToken: tokens.id_token,
        audience: clientId,
      });
      return identity(ticket.getPayload());
    },
  };
}

export async function googleAccount(identity: GoogleIdentity) {
  const known = await User.findOne({ googleSub: identity.sub }).select(
    "+version",
  );
  if (known) return known;
  const account = await User.findOne({ email: identity.email }).select(
    "+googleSub +version",
  );
  if (!account) {
    // For third-party email domains, verify ownership through CareerForge email separately.
    if (!identity.authoritative) throw new Unauthorized();
    return User.create({
      googleSub: identity.sub,
      email: identity.email,
      name: identity.name,
      emailVerifiedAt: new Date(),
    });
  }
  if (account.googleSub === identity.sub) return account;
  if (!identity.authoritative || !account.emailVerifiedAt || account.googleSub)
    throw new Unauthorized();
  const linked = await User.findOneAndUpdate(
    {
      _id: account._id,
      googleSub: { $exists: false },
      emailVerifiedAt: { $type: "date" },
    },
    { $set: { googleSub: identity.sub } },
    { returnDocument: "after" },
  ).select("+version");
  if (!linked) throw new Unauthorized();
  return linked;
}
