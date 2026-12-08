import type { ApplicationStage } from "@careerforge/types";
import { api } from "../services/api";

export const plannerKey = ["planner-overview"];
export const applicationsKey = ["applications"];
export const remindersKey = ["planner-notifications"];
export const draftKey = ["built-resumes"];
export const outreachKey = ["outreach"];
export const learningKey = ["learning"];
export const stages: [ApplicationStage, string][] = [
  ["saved", "Saved"],
  ["applied", "Applied"],
  ["assessment", "Assessment"],
  ["interview-scheduled", "Interview scheduled"],
  ["interview-completed", "Interview completed"],
  ["offer", "Offer received"],
  ["rejected", "Rejected"],
  ["withdrawn", "Withdrawn"],
];
export const stageLabel = (stage: ApplicationStage) =>
  stages.find(([value]) => value === stage)?.[1] ?? stage;
export function downloadFile(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export async function downloadExport(
  path: string,
  name: string,
  params?: Record<string, unknown>,
) {
  const { data } = await api.get<Blob>(path, { responseType: "blob", params });
  downloadFile(data, name);
}
