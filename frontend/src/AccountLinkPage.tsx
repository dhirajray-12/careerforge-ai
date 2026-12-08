import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import axios from "axios";
import {
  emailRequest,
  emailVerification,
  passwordReset,
} from "@careerforge/validation";
import { api, explain } from "./services/api";

const pages = {
  forgot: {
    title: "Reset your password",
    endpoint: "/auth/forgot-password",
    label: "Send reset link",
  },
  resend: {
    title: "Verify your email",
    endpoint: "/auth/resend-verification",
    label: "Send verification link",
  },
  reset: {
    title: "Choose a new password",
    endpoint: "/auth/reset-password",
    label: "Save new password",
  },
  verify: {
    title: "Verify your email",
    endpoint: "/auth/verify-email",
    label: "Verify email",
  },
} as const;

export function AccountLinkPage({ mode }: { mode: keyof typeof pages }) {
  const [token] = useState(
    () => new URLSearchParams(location.hash.slice(1)).get("token") ?? "",
  );
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const page = pages[mode];
  const isRequest = mode === "forgot" || mode === "resend";
  const usable = isRequest || emailVerification.safeParse({ token }).success;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const result = isRequest
      ? emailRequest.safeParse({ email: form.get("email") })
      : mode === "reset"
        ? passwordReset.safeParse({ token, password: form.get("password") })
        : emailVerification.safeParse({ token });
    if (!result.success) {
      setError(result.error.issues[0].message);
      return;
    }
    setBusy(true);
    setError("");
    try {
      await api.post(page.endpoint, result.data);
      setNotice(
        isRequest
          ? "If this address is eligible, an email with instructions is on its way."
          : mode === "reset"
            ? "Password updated. Sign in again with your new password."
            : "Email address verified.",
      );
      if (!isRequest)
        history.replaceState(history.state, "", location.pathname);
    } catch (error) {
      setError(
        !isRequest &&
          axios.isAxiosError(error) &&
          error.response?.status === 400
          ? "This link has expired or has already been used."
          : explain(error),
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="workspace">
      <header>
        <Link className="brand brand-home" to="/">
          CareerForge AI
        </Link>
      </header>
      <section>
        <h1>{page.title}</h1>
        {notice ? (
          <p role="status">{notice}</p>
        ) : usable ? (
          <form onSubmit={submit}>
            {isRequest && (
              <label>
                Email address
                <input
                  type="email"
                  name="email"
                  autoComplete="email"
                  required
                />
              </label>
            )}
            {mode === "reset" && (
              <label>
                New password
                <input
                  type="password"
                  name="password"
                  autoComplete="new-password"
                  minLength={12}
                  required
                />
              </label>
            )}
            {error && <p role="alert">{error}</p>}
            <button disabled={busy}>
              {busy ? "Please wait…" : page.label}
            </button>
          </form>
        ) : (
          <p role="alert">
            Open the link from your email or request a fresh one.
          </p>
        )}
        {!notice && !isRequest && (
          <p>
            <Link
              to={
                mode === "verify" ? "/resend-verification" : "/forgot-password"
              }
            >
              Request a new link
            </Link>
          </p>
        )}
        <Link to="/login">Back to sign in</Link>
      </section>
    </main>
  );
}
