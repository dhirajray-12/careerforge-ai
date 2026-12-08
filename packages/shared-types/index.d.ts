export type Experience = "student" | "entry" | "mid" | "senior";

export type Profile = {
  name: string;
  email: string;
  desiredRole: string;
  emailVerifiedAt?: string;
  role?: "user" | "admin";
  experienceLevel?: Experience;
  skills: string[];
  onboardedAt?: string;
  currentRole?: string;
  education?: string;
  workExperience?: string;
  projects?: string;
  preferredLanguages?: string;
  preferredLocation?: string;
  careerPreferences?: string;
  hasPhoto?: boolean;
};

export type Session = {
  id: string;
  createdAt: string;
  expiresAt: string;
  current: boolean;
  client?: "web" | "mobile";
  device?: string;
};

export type CareerDashboard = {
  mode: "ai" | "practice";
  resumes: number;
  reports: { _id: string; overall: number; createdAt: string }[];
  matches: number;
  interviews: number;
  usage: { calls: number; inputTokens: number; outputTokens: number } | null;
};
export type ResumeVersion = {
  _id: string;
  family: string;
  revision: number;
  filename: string;
  createdAt: string;
  status: "pending" | "failed" | "ready";
  failure?: string;
  text?: string;
};
export type ResumeReport = {
  _id: string;
  overall: number;
  source: "rules" | "ai";
  createdAt: string;
  sections: string[];
  details?: { label: string; lines: string[] }[];
  contact?: { email?: string; phone?: string };
  criteria: { label: string; score: number; reason: string }[];
  skills: string[];
  feedback: string[];
  summary?: string;
};
export type JobMatch = {
  _id: string;
  title: string;
  overall: number;
  similarity: number;
  similarityMethod: "semantic" | "lexical";
  source: "rules" | "ai";
  checks: { skill: string; priority: string; evidence?: string }[];
  requirements: string[];
  responsibilities: string[];
  recommendations: string[];
  questions: string[];
};
export type InterviewTurn = {
  question: string;
  answer: string;
  feedback: string;
  example: string;
  source: "rules" | "ai";
  scores: {
    clarity: number;
    reasoning: number;
    completeness: number;
    accuracy?: number;
  };
};
export type InterviewSession = {
  _id: string;
  role: string;
  category: string;
  level: string;
  position: number;
  total: number;
  question: string;
  turns: InterviewTurn[];
  createdAt: string;
  completedAt?: string;
};

export type KnowledgeDocument = {
  _id: string;
  title: string;
  filename: string;
  revision: number;
  format: "pdf" | "docx" | "txt" | "md";
  status: "pending" | "ready" | "failed";
  reason?: string;
  chunkCount?: number;
  sourceResume?: string;
};
export type KnowledgeCitation = {
  chunkId: string;
  documentId: string;
  revision: number;
  ordinal: number;
  title: string;
};
export type KnowledgeTurn = {
  requestId: string;
  question: string;
  answer: string;
  citations: KnowledgeCitation[];
  retrieval: "atlas" | "lexical";
  mode: "ai" | "extractive";
  createdAt: string;
  feedback?: "helpful" | "unhelpful" | null;
};
export type KnowledgeConversation = {
  _id: string;
  title: string;
  updatedAt: string;
  turns: KnowledgeTurn[];
};

export type ApplicationStage =
  | "saved"
  | "applied"
  | "assessment"
  | "interview-scheduled"
  | "interview-completed"
  | "offer"
  | "rejected"
  | "withdrawn";
export type CareerApplication = {
  _id: string;
  company: string;
  role: string;
  status: ApplicationStage;
  revision: number;
  description?: string;
  jobUrl?: string;
  recruiter?: string;
  contact?: string;
  location?: string;
  workMode?: string;
  salary?: string;
  appliedOn?: string;
  interviewOn?: string;
  followUpOn?: string;
  notes?: string;
  resumeId?: string;
  matchId?: string;
  matchScore?: number | null;
  history: { status: ApplicationStage; at: string }[];
};
export type ResumeContent = {
  label: string;
  template: "classic" | "modern";
  name: string;
  headline: string;
  contact: string;
  sections: { id: string; heading: string; body: string }[];
};
export type BuiltResume = {
  _id: string;
  revision: number;
  content: ResumeContent;
  history?: { revision: number; at: string; content: ResumeContent }[];
};
export type CommunicationDraft = {
  _id: string;
  kind: string;
  tone: string;
  subject: string;
  body: string;
  favorite: boolean;
  source: "template" | "ai";
  input: {
    company?: string;
    role?: string;
    recipient?: string;
    details?: string;
    resumeId?: string;
    applicationId?: string;
  };
};
export type SkillAssessment = {
  declared: string[];
  source: string;
  assessment: "self-reported";
  checks: {
    skill: string;
    priority: string;
    matched: boolean;
    estimatedHours: number;
  }[];
};
export type LearningRoadmap = {
  _id: string;
  role: string;
  weeklyHours: number;
  goal?: string;
  source: string;
  assessment: SkillAssessment;
  steps: {
    id: string;
    skill: string;
    title: string;
    exercise: string;
    deliverable: string;
    week: number;
    hours: number;
    dueOn: string;
    completedAt?: string;
  }[];
};
export type PlannerNotification = {
  _id: string;
  kind: string;
  title: string;
  link: string;
  dueOn: string;
  readAt?: string;
};
export type PlannerOverview = {
  breakdown: { _id: ApplicationStage; count: number }[];
  upcoming: { id: string; title: string; role: string; date: string }[];
  drafts: number;
  unread: number;
  learning: { completed: number; total: number };
};
