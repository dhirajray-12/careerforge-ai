import { z } from "zod";
import type { EmbeddingSimilarity, StructuredAI } from "./ai.js";

const topics = [
  "JavaScript",
  "TypeScript",
  "React",
  "Angular",
  "Vue",
  "Node.js",
  "Next.js",
  "Express",
  "Java",
  "Spring Boot",
  "Python",
  "Django",
  "Flask",
  "FastAPI",
  "C#",
  ".NET",
  "C++",
  "Go",
  "Rust",
  "Kotlin",
  "Swift",
  "Flutter",
  "Dart",
  "HTML",
  "CSS",
  "Tailwind",
  "SQL",
  "PostgreSQL",
  "MySQL",
  "MongoDB",
  "Redis",
  "GraphQL",
  "REST",
  "Docker",
  "Kubernetes",
  "AWS",
  "Azure",
  "GCP",
  "Terraform",
  "Linux",
  "Git",
  "GitHub Actions",
  "CI/CD",
  "Playwright",
  "Jest",
  "Vitest",
  "Figma",
  "Accessibility",
  "Agile",
  "Scrum",
  "Machine Learning",
  "LangChain",
  "RAG",
  "Data Analysis",
  "Excel",
  "Power BI",
  "Communication",
  "Project Management",
  "Leadership",
];
const common = new Set(
  "a an and are as at be by for from in is it of on or that the this to was we will with you your our".split(
    " ",
  ),
);
const clean = (value: string) => value.normalize("NFKC").toLowerCase();
export function evidence(text: string, skill: string) {
  const escaped = clean(skill).replace(/[.*+?^$${}()|[\]\\]/g, "\\$&");
  const pattern = new RegExp(
    "(?:^|[^\\p{L}\\p{N}+#])" + escaped + "(?=$|[^\\p{L}\\p{N}+#])",
    "iu",
  );
  return text
    .split("\n")
    .find((line) => pattern.test(clean(line)))
    ?.trim()
    .slice(0, 200);
}
const recognize = (text: string) =>
  topics.filter((skill) => evidence(text, skill));
const bound = (value: number) => Math.round(Math.min(100, Math.max(0, value)));
const mean = (scores: number[]) =>
  scores.length ? bound(scores.reduce((a, b) => a + b, 0) / scores.length) : 0;

export function similarity(a: string, b: string) {
  function counts(text: string) {
    const result = new Map<string, number>();
    for (const word of clean(text).match(/[\p{L}\p{N}]{2,}/gu) ?? []) {
      if (!common.has(word)) result.set(word, (result.get(word) ?? 0) + 1);
    }
    return result;
  }
  const x = counts(a),
    y = counts(b);
  const norm = (map: Map<string, number>) =>
    Math.sqrt([...map.values()].reduce((sum, value) => sum + value * value, 0));
  const divisor = norm(x) * norm(y);
  return divisor
    ? bound(
        (100 *
          [...x].reduce(
            (sum, [word, value]) => sum + value * (y.get(word) ?? 0),
            0,
          )) /
          divisor,
      )
    : 0;
}

const strings = (n: number) => z.array(z.string().min(1).max(450)).max(n);
const resumeNotes = z.object({
  suggestions: strings(5),
  summary: z.string().min(1).max(550),
});
const emailPattern = /\b[\w.%+-]+@[\w.-]+\.[a-z]{2,}\b/gi;
const phonePattern = /\+?\d[\d ()-]{7,19}\d/g;
function contactDetails(text: string) {
  const head = text.split("\n").slice(0, 8).join("\n");
  return {
    email: head.match(emailPattern)?.[0],
    phone: head
      .match(phonePattern)
      ?.find((item) => item.replace(/\D/g, "").length >= 9),
  };
}
const redactContact = (text: string) =>
  text
    .replace(emailPattern, "[email]")
    .replace(phonePattern, (match) =>
      match.replace(/\D/g, "").length >= 9 ? "[phone]" : match,
    );

export async function analyze(owner: string, text: string, ai?: StructuredAI) {
  const sections = [
    ["Experience", /^(?:(?:work|professional|employment)\s+)?experience:?$/i],
    ["Education", /^(?:education|qualifications):?$/i],
    ["Skills", /^(?:(?:technical )?skills|expertise):?$/i],
    ["Projects", /^(?:selected )?projects:?$/i],
    ["Certifications", /^(?:certifications|credentials):?$/i],
    ["Summary", /^(?:(?:professional )?summary|profile):?$/i],
  ] as const;
  const lines = text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  const groups = new Map<string, string[]>();
  let current: string[] | undefined;
  for (const line of lines) {
    const heading = sections.find(([, pattern]) => pattern.test(line))?.[0];
    if (heading) {
      current = groups.get(heading) ?? [];
      groups.set(heading, current);
    } else if (current && current.length < 8) current.push(line.slice(0, 280));
  }
  const detected = [...groups.keys()];
  const details = [...groups].map(([label, lines]) => ({ label, lines }));
  const skills = recognize(text);
  const words = text.split(/\s+/).length;
  const measured = lines.filter((line) =>
    /\d\s*(%|[x×]|ms|hours?|days?|users?|requests?|teams?|customers?|projects?|clients?)/i.test(
      line,
    ),
  ).length;
  const impact = lines.filter((line) =>
    /^[-•*\s]*(built|led|improved|created|delivered|reduced|designed|launched|implemented|increased|managed)\b/i.test(
      line,
    ),
  ).length;
  const contact = contactDetails(text);
  const hasEmail = !!contact.email;
  const criteria = [
    {
      label: "Formatting",
      score: bound(35 + detected.length * 10),
      reason:
        detected.length +
        " conventional section headings detected in extracted text.",
    },
    {
      label: "Content quality",
      score: bound(35 + impact * 13),
      reason: impact + " lines start with common action verbs.",
    },
    {
      label: "Technical skills",
      score: bound(25 + skills.length * 12),
      reason:
        skills.length +
        " skills from the built-in vocabulary appear in the text.",
    },
    {
      label: "Experience detail",
      score: bound((detected.includes("Experience") ? 45 : 15) + impact * 12),
      reason:
        "Uses an experience heading and action-oriented descriptions as signals. Role relevance requires a job description.",
    },
    {
      label: "Keywords",
      score: bound(25 + skills.length * 12),
      reason:
        "General coverage of recognized terms. Check employer keywords using Job Match.",
    },
    {
      label: "Readability",
      score: bound(
        words >= 170 && words <= 950
          ? 90
          : words >= 80 && words <= 1600
            ? 70
            : 45,
      ),
      reason:
        words + " extracted words compared with the suggested resume length.",
    },
    {
      label: "Achievements",
      score: bound(25 + measured * 16),
      reason:
        measured + " lines contain a measurable result or scope indicator.",
    },
    {
      label: "Completeness",
      score: bound(15 + detected.length * 12 + (hasEmail ? 16 : 0)),
      reason:
        detected.length +
        " conventional sections and " +
        (hasEmail ? "an email address were" : "no email address was") +
        " detected.",
    },
  ];
  const notes = ai
    ? await ai(
        owner,
        "Review the resume for content, grammar and repetition. Provide up to five specific improvements and a summary that only restates facts found in the resume.",
        { resume: redactContact(text) },
        resumeNotes,
      )
    : undefined;
  const feedback = notes?.suggestions ?? [
    ...(measured < 2
      ? ["Add measurable outcomes where you can verify them."]
      : []),
    ...(impact < 3
      ? ["Lead selected experience bullets with precise action verbs."]
      : []),
    ...(!detected.includes("Skills")
      ? ["Use a clearly labeled Skills section."]
      : []),
    "Use Job Match to check keywords against a particular role.",
  ];
  return {
    overall: mean(criteria.map((item) => item.score)),
    criteria,
    sections: detected,
    details,
    contact,
    skills,
    feedback,
    summary: notes?.summary,
    source: notes ? "ai" : "rules",
  } as const;
}

const jobNotes = z.object({
  required: strings(15),
  preferred: strings(10),
  requirements: strings(8),
  responsibilities: strings(8),
  recommendations: strings(5),
  questions: strings(5),
});

export async function matchJob(
  owner: string,
  text: string,
  description: string,
  ai?: StructuredAI,
  semantic?: EmbeddingSimilarity,
) {
  const detail = ai
    ? await ai(
        owner,
        "Extract required and preferred skills literally named in the job post, education and experience requirements, responsibilities, learning recommendations and interview questions. Do not invent employer requirements.",
        { resume: redactContact(text), job: redactContact(description) },
        jobNotes,
      )
    : undefined;
  const required = new Set<string>(),
    preferred = new Set<string>();
  let optional = false;
  for (const line of description.split("\n")) {
    if (
      /^(?:\s*[-•*]?\s*)?(?:required|minimum|must.have|qualifications)/i.test(
        line,
      )
    )
      optional = false;
    if (/\b(preferred|nice.to.have|bonus|desirable)\b/i.test(line))
      optional = true;
    for (const skill of recognize(line))
      (optional ? preferred : required).add(skill);
  }
  for (const item of detail?.required ?? [])
    if (evidence(description, item)) required.add(item);
  for (const item of detail?.preferred ?? [])
    if (evidence(description, item)) preferred.add(item);
  const checks = [...required]
    .map((skill) => ({
      skill,
      priority: "required",
      evidence: evidence(text, skill),
    }))
    .concat(
      [...preferred]
        .filter(
          (item) =>
            ![...required].some((skill) => clean(skill) === clean(item)),
        )
        .map((skill) => ({
          skill,
          priority: "preferred",
          evidence: evidence(text, skill),
        })),
    );
  const score = (priority: string) => {
    const matching = checks.filter((check) => check.priority === priority);
    return matching.length
      ? (100 * matching.filter((check) => check.evidence).length) /
          matching.length
      : undefined;
  };
  const compared = semantic
    ? await semantic(owner, text, description)
    : similarity(text, description);
  const components = [
    [score("required"), 65],
    [score("preferred"), 15],
    [compared, 20],
  ] as const;
  const weighted = components.reduce(
    (sum, [value, weight]) => sum + (value ?? 0) * weight,
    0,
  );
  const denominator = components.reduce(
    (sum, [value, weight]) => sum + (value === undefined ? 0 : weight),
    0,
  );
  const absent = checks
    .filter((check) => !check.evidence)
    .map((check) => check.skill);
  return {
    overall: bound(weighted / denominator),
    checks,
    similarity: compared,
    similarityMethod: semantic ? "semantic" : "lexical",
    requirements:
      detail?.requirements ??
      description
        .split("\n")
        .filter((line) =>
          /\b(years?|degree|diploma|bachelor|masters?|certification)\b/i.test(
            line,
          ),
        )
        .slice(0, 6)
        .map((line) => line.slice(0, 450)),
    responsibilities: detail?.responsibilities ?? [],
    recommendations:
      detail?.recommendations ??
      (absent.length
        ? [
            "Check whether you have evidence for: " +
              absent.join(", ") +
              ". Add only skills you can demonstrate.",
          ]
        : [
            "Tailor your strongest verified example to the role’s responsibilities.",
          ]),
    questions:
      detail?.questions ??
      checks
        .slice(0, 3)
        .map(
          (check) =>
            "Describe a situation where you used " +
            check.skill +
            " and explain the outcome.",
        ),
    source: detail ? "ai" : "rules",
  } as const;
}

const categoryQuestions = {
  behavioral: [
    "Tell me about a time you resolved disagreement within a team.",
    "Describe a difficult decision and explain the result.",
    "Tell me about feedback you received and what you changed.",
    "Describe a project that did not go as planned.",
    "How did you measure your impact on a recent project?",
  ],
  technical: [
    "Walk me through a challenging technical problem and how you diagnosed it.",
    "Explain the main trade-offs in a technology you chose recently.",
    "How would you test an implementation before releasing it?",
    "How would you investigate a slow service?",
    "How do you communicate technical risk to a teammate?",
  ],
  "system-design": [
    "Design a notification service. Clarify requirements and estimate scale before describing your architecture.",
    "How would you handle duplicate notification deliveries?",
    "How would you observe and recover from a downstream provider outage?",
    "How would you store notification preferences and delivery status?",
    "What would you change to handle ten times the traffic?",
  ],
  hr: [
    "Tell me about yourself and what led you to this role.",
    "What kind of team helps you do your best work?",
    "What skill are you actively developing?",
    "Describe your priorities when choosing your next role.",
    "What questions would you ask the hiring manager?",
  ],
  coding: [
    "Explain how you would deduplicate a sequence while preserving order.",
    "Describe the time and space complexity of your approach.",
    "How would you test empty input, duplicates, and a large input?",
    "How would the approach change if the data arrived as a stream?",
    "Describe a simpler solution and its trade-offs.",
  ],
} as const;
export const category = z.enum([
  "behavioral",
  "technical",
  "system-design",
  "hr",
  "coding",
]);
export type Category = z.infer<typeof category>;
type Setup = {
  role: string;
  category: Category;
  level: string;
  context?: string;
};
const questionSchema = z.object({ question: z.string().min(8).max(500) });
const evaluationSchema = z.object({
  scores: z.object({
    accuracy: z.number().int().min(0).max(100),
    clarity: z.number().int().min(0).max(100),
    reasoning: z.number().int().min(0).max(100),
    completeness: z.number().int().min(0).max(100),
  }),
  feedback: z.string().min(1).max(600),
  example: z.string().min(1).max(900),
});

export async function interviewQuestion(
  owner: string,
  setup: Setup,
  position: number,
  previous: unknown,
  ai?: StructuredAI,
) {
  if (!ai) return categoryQuestions[setup.category][position];
  const result = await ai(
    owner,
    "Ask one interview question for the role and level. At later turns, ask a focused follow-up that probes a specific gap or trade-off. Do not reuse a previous question or provide the answer.",
    {
      ...setup,
      context: setup.context ? redactContact(setup.context) : undefined,
      number: position + 1,
      previous: previous ? redactContact(JSON.stringify(previous)) : undefined,
    },
    questionSchema,
  );
  return result.question;
}

export async function evaluateAnswer(
  owner: string,
  question: string,
  answer: string,
  ai?: StructuredAI,
) {
  if (ai) {
    const result = await ai(
      owner,
      "Score technical or factual accuracy, clarity, reasoning, and completeness from 0 to 100. Explain one strength and one improvement. Provide a concise example answer without inventing candidate experience.",
      { question, answer: redactContact(answer) },
      evaluationSchema,
    );
    return { ...result, source: "ai" };
  }
  const count = answer.trim().split(/\s+/).length;
  const structure = /\b(because|first|then|trade.off|result|therefore)\b/i.test(
    answer,
  );
  const concrete = /\b(example|such as|measured|tested)\b|\d/.test(answer);
  return {
    scores: {
      clarity: bound(Math.min(count, 60) * 1.1 + (structure ? 20 : 0)),
      reasoning: bound((structure ? 60 : 25) + (concrete ? 20 : 0)),
      completeness: bound(Math.min(count, 100) * 0.7 + (concrete ? 20 : 0)),
    },
    feedback:
      "Practice rubric only. " +
      (concrete
        ? "You included a concrete signal. Explain what it proves."
        : "Add a specific example and explain the outcome or trade-off."),
    example:
      "Start with the situation or constraints, describe your approach and why you chose it, then explain how you verified the result.",
    source: "rules",
  };
}
