import { useState, type FormEvent } from "react";
import { Link, useNavigate, useOutletContext } from "react-router-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  onboarding,
  accountDeletion,
  passwordChange,
} from "@careerforge/validation";
import type { Profile } from "@careerforge/types";
import { api, explain, remember } from "./services/api";

export function Onboarding() {
  const profile = useOutletContext<Profile>();
  const client = useQueryClient();
  const [validation, setValidation] = useState("");
  const save = useMutation({
    mutationFn: async (input: {
      name: string;
      desiredRole: string;
      experienceLevel: string;
      skills: string[];
    }) => (await api.put<Profile>("/users/me/onboarding", input)).data,
    onSuccess: (result) => client.setQueryData(["profile"], result),
  });
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    save.reset();
    const form = new FormData(event.currentTarget);
    const result = onboarding.safeParse({
      ...Object.fromEntries(form),
      skills: String(form.get("skills") ?? "")
        .split(",")
        .map((skill) => skill.trim())
        .filter(Boolean),
    });
    if (!result.success) {
      setValidation(result.error.issues[0].message);
      return;
    }
    setValidation("");
    save.mutate(result.data);
  }
  return (
    <section>
      <h1>Career preferences</h1>
      <form onSubmit={submit}>
        <label>
          Full name
          <input
            name="name"
            defaultValue={profile.name}
            required
            maxLength={80}
          />
        </label>
        <label>
          Target role
          <input
            name="desiredRole"
            defaultValue={profile.desiredRole}
            maxLength={100}
          />
        </label>
        <label>
          Experience level
          <select
            name="experienceLevel"
            defaultValue={profile.experienceLevel ?? "student"}
          >
            <option value="student">Student</option>
            <option value="entry">Entry level</option>
            <option value="mid">Mid level</option>
            <option value="senior">Senior</option>
          </select>
        </label>
        <label>
          Skills
          <input
            name="skills"
            defaultValue={profile.skills?.join(", ")}
            placeholder="Separate skills with commas"
            maxLength={1220}
          />
        </label>
        {(
          [
            ["currentRole", "Current role", 100],
            ["education", "Education", 500],
            ["workExperience", "Work experience", 1000],
            ["projects", "Projects", 1000],
            ["preferredLanguages", "Preferred languages", 200],
            ["preferredLocation", "Preferred location", 200],
            ["careerPreferences", "Career preferences", 500],
          ] as const
        ).map(([key, label, limit]) => (
          <label key={key}>
            {label}
            <input name={key} defaultValue={profile[key]} maxLength={limit} />
          </label>
        ))}
        <button disabled={save.isPending}>
          {save.isPending ? "Saving…" : "Save preferences"}
        </button>
      </form>
      {(validation || save.error) && (
        <p role="alert">{validation || explain(save.error)}</p>
      )}
      {save.isSuccess && <p role="status">Preferences saved.</p>}
    </section>
  );
}

export function AccountSettings() {
  const [notice, setNotice] = useState("");
  const client = useQueryClient();
  const navigate = useNavigate();
  const leave = () => {
    remember("");
    client.clear();
    navigate("/login", { replace: true });
  };
  const sensitive = useMutation({
    mutationFn: async ({
      kind,
      data,
    }: {
      kind: "password" | "delete";
      data: { password: string; currentPassword?: string };
    }) => {
      if (kind === "password") await api.post("/users/me/password", data);
      else await api.delete("/users/me", { data });
    },
    onSuccess: leave,
  });
  const download = useMutation({
    mutationFn: async () => {
      const { data } = await api.get<Blob>("/users/me/export", {
        responseType: "blob",
      });
      const url = URL.createObjectURL(data);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = "careerforge-account.json";
      anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    },
  });
  function submit(
    event: FormEvent<HTMLFormElement>,
    kind: "password" | "delete",
  ) {
    event.preventDefault();
    sensitive.reset();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    const result = (
      kind === "password" ? passwordChange : accountDeletion
    ).safeParse(values);
    if (!result.success) {
      setNotice(result.error.issues[0].message);
      return;
    }
    if (
      kind === "delete" &&
      !window.confirm("Permanently delete this CareerForge account?")
    )
      return;
    setNotice("");
    sensitive.mutate({ kind, data: result.data });
  }
  return (
    <>
      <section>
        <h1>Account settings</h1>
        <h2>Change password</h2>
        <p>
          Changing your password signs out all sessions. If you signed up with
          Google, use <Link to="/forgot-password">password recovery</Link> to
          set a password first.
        </p>
        <form onSubmit={(event) => submit(event, "password")}>
          <label>
            Current password
            <input
              required
              name="currentPassword"
              type="password"
              autoComplete="current-password"
            />
          </label>
          <label>
            New password
            <input
              required
              name="password"
              type="password"
              autoComplete="new-password"
              minLength={12}
            />
          </label>
          <button disabled={sensitive.isPending}>Change password</button>
        </form>
        <h2>Export account data</h2>
        <button
          className="secondary"
          disabled={download.isPending}
          onClick={() => download.mutate()}
        >
          Download account data
        </button>
        {download.error && <p role="alert">{explain(download.error)}</p>}
      </section>
      <section>
        <h2>Delete account</h2>
        <form onSubmit={(event) => submit(event, "delete")}>
          <label>
            Confirm your password
            <input
              required
              name="password"
              type="password"
              autoComplete="current-password"
            />
          </label>
          <button className="danger" disabled={sensitive.isPending}>
            Delete my account
          </button>
        </form>
      </section>
      {(notice || sensitive.error) && (
        <p role="alert">{notice || explain(sensitive.error)}</p>
      )}
    </>
  );
}
