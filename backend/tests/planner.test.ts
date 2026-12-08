import { expect, it } from "vitest";
import {
  applicationInput,
  resumeContent,
} from "../src/modules/planner/contracts";
import {
  communicationTemplate,
  safeCsvCell,
} from "../src/modules/planner/drafts";
import { assessSkills, buildRoadmap } from "../src/modules/planner/learning";

it("neutralizes CSV formulas and quotes arbitrary input", () => {
  expect(safeCsvCell(' =HYPERLINK("example")')).toBe(
    '"\' =HYPERLINK(""example"")"',
  );
  expect(safeCsvCell("Good, title")).toBe('"Good, title"');
  expect(safeCsvCell("-5")).toBe('"\'-5"');
});
it("accepts safe job URLs and rejects active content URLs", () => {
  expect(
    applicationInput.safeParse({
      company: "Example",
      role: "Engineer",
      jobUrl: "https://example.test/jobs/1",
    }).success,
  ).toBe(true);
  expect(
    applicationInput.safeParse({
      company: "Example",
      role: "Engineer",
      jobUrl: "javascript:alert(1)",
    }).success,
  ).toBe(false);
});
it("does not accept duplicate or oversized resume sections", () => {
  const section = {
    id: "a97b9385-9b04-4092-a7ad-18092bd98497",
    heading: "Experience",
    body: "Built a reporting view",
  };
  const content = {
    label: "Resume",
    template: "classic",
    name: "Taylor",
    headline: "Engineer",
    contact: "taylor@example.test",
  };
  expect(
    resumeContent.safeParse({ ...content, sections: [section] }).success,
  ).toBe(true);
  expect(
    resumeContent.safeParse({ ...content, sections: [section, section] })
      .success,
  ).toBe(false);
});
it("writes a draft from supplied details and preserves the chosen tone", () => {
  const draft = communicationTemplate(
    {
      kind: "interview-follow-up",
      tone: "formal",
      company: "Example",
      role: "Engineer",
      recipient: "Morgan",
      details: "The panel discussed accessibility.",
    },
    "Taylor",
  );
  expect(draft.body).toContain("Dear Morgan");
  expect(draft.body).toContain("The panel discussed accessibility.");
  expect(draft.body).toContain("Sincerely");
  const concise = communicationTemplate(
    {
      kind: "interview-follow-up",
      tone: "concise",
      company: "Example",
      role: "Engineer",
    },
    "Taylor",
  );
  expect(concise.body).not.toContain("I remain interested");
});
it("identifies job-specific gaps and keeps milestone hours within the weekly budget", async () => {
  const input = {
    role: "Frontend Developer",
    skills: ["TypeScript"],
    weeklyHours: 2,
    description:
      "Required skills: TypeScript, React, Accessibility and Playwright.",
  };
  const assessment = await assessSkills("synthetic", input, ["Git"]);
  expect(assessment.assessment).toBe("self-reported");
  expect(assessment.checks).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ skill: "TypeScript", matched: true }),
      expect.objectContaining({ skill: "React", matched: false }),
    ]),
  );
  const roadmap = await buildRoadmap("synthetic", input, [], "");
  const weekly = new Map<number, number>();
  for (const step of roadmap.steps)
    weekly.set(step.week, (weekly.get(step.week) ?? 0) + step.hours);
  expect([...weekly.values()].every((hours) => hours <= 2)).toBe(true);
  expect(roadmap.steps.every((step) => step.deliverable.length > 0)).toBe(true);
  const mixed = await buildRoadmap(
    "synthetic",
    {
      role: "Frontend Developer",
      skills: [],
      weeklyHours: 5,
      description:
        "Required skills: TypeScript and React.\nPreferred: Accessibility, Playwright and Jest.",
    },
    [],
    "",
  );
  const mixedWeeks = new Map<number, number>();
  for (const step of mixed.steps)
    mixedWeeks.set(step.week, (mixedWeeks.get(step.week) ?? 0) + step.hours);
  expect([...mixedWeeks.values()].every((hours) => hours <= 5)).toBe(true);
});
