import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "./services/api";
type Plan = {
  tasks: string[];
  question: string;
  criteria: string[];
  source?: string;
  summary?: string;
};
export function PracticePlan({ id }: { id: string }) {
  const [company, setCompany] = useState("");
  const [approved, setApproved] = useState(false);
  const client = useQueryClient();
  const url = "/jobs/matches/" + id + "/practice";
  const queryKey = ["practice", id];
  const saved = useQuery({
    queryKey,
    queryFn: async () => (await api.get<Plan | null>(url)).data,
    retry: false,
  });
  const build = useMutation({
    mutationFn: async () =>
      (
        await api.post<Plan>(
          url,
          { company: company.trim(), approved },
          { timeout: 40000 },
        )
      ).data,
    onSuccess: (plan) => {
      client.setQueryData(queryKey, plan);
      setApproved(false);
    },
  });
  const plan = saved.data;
  return (
    <section aria-label="Practice plan">
      <h2>Interview practice plan</h2>
      {import.meta.env.VITE_CF_RESEARCH === "1" && (
        <>
          <label>
            Company for optional research
            <input
              maxLength={80}
              value={company}
              disabled={build.isPending}
              onChange={(e) => {
                setCompany(e.target.value);
                setApproved(false);
              }}
            />
          </label>
          {company.trim() && (
            <label>
              <input
                type="checkbox"
                checked={approved}
                onChange={(e) => setApproved(e.target.checked)}
              />{" "}
              Send this company name to Wikipedia and save the summary with this
              match.
            </label>
          )}
        </>
      )}
      <button
        type="button"
        disabled={
          saved.isPending ||
          build.isPending ||
          Boolean(company.trim() && !approved)
        }
        onClick={() => build.mutate()}
      >
        {build.isPending
          ? "Preparing…"
          : plan
            ? "Update practice plan"
            : "Create practice plan"}
      </button>
      {(saved.isError || build.isError) && (
        <p role="alert">Practice plan unavailable. Try again later.</p>
      )}
      {plan && (
        <div aria-live="polite">
          <ul>
            {plan.tasks.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
          <strong>{plan.question}</strong>
          <ol>
            {plan.criteria.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ol>
          {plan.summary && (
            <p>
              {plan.summary}{" "}
              {plan.source && (
                <a href={plan.source} rel="noreferrer" target="_blank">
                  Check the Wikipedia source
                </a>
              )}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
