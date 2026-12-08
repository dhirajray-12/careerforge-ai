import { lazy, Suspense, useState } from "react";
import {
  Link,
  NavLink,
  Navigate,
  Outlet,
  Route,
  Routes,
  useNavigate,
  useOutletContext,
} from "react-router-dom";
import { useForm } from "react-hook-form";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import axios from "axios";
import { login, register, profile } from "@careerforge/validation";
import { api, remember, explain } from "./services/api";
import { AccountLinkPage } from "./AccountLinkPage";
import { AccountSettings, Onboarding } from "./AccountSettings";
import { ProfilePhoto } from "./ProfilePhoto";
import type { Profile, Session } from "@careerforge/types";
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Fingerprint,
  House,
  LogOut,
  ScanFace,
  Settings2,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Target,
  UserRound,
  FileText,
  MessageSquare,
  BookOpen,
  BriefcaseBusiness,
} from "lucide-react";
import {
  CareerOverview,
  InterviewLab,
  JobMatching,
  ResumeStudio,
} from "./CareerTools";
const KnowledgeLab = lazy(() => import("./KnowledgeLab"));
const planner = () => import("./planner/Planner");
const Planner = lazy(planner);
const PlannerDashboard = lazy(() =>
  planner().then((module) => ({ default: module.PlannerDashboard })),
);
const PlannerApplications = lazy(() =>
  planner().then((module) => ({ default: module.Applications })),
);
const PlannerResume = lazy(() =>
  planner().then((module) => ({ default: module.ResumeBuilder })),
);
const PlannerCommunications = lazy(() =>
  planner().then((module) => ({ default: module.Communications })),
);
const PlannerLearning = lazy(() =>
  planner().then((module) => ({ default: module.Learning })),
);
const PlannerNotifications = lazy(() =>
  planner().then((module) => ({ default: module.Notifications })),
);

function Brand() {
  return (
    <span className="brand">
      <span className="brand-mark">
        <Sparkles size={19} strokeWidth={2.25} aria-hidden="true" />
      </span>
      <span>
        CareerForge<span className="brand-ai"> AI</span>
      </span>
    </span>
  );
}
function Home() {
  return (
    <main className="home">
      <header>
        <Link className="brand-home" to="/" aria-label="CareerForge AI home">
          <Brand />
        </Link>
        <nav aria-label="Main" className="home-nav">
          <Link to="/login">Sign in</Link>
          <Link className="action" to="/register">
            Get started <ArrowUpRight size={16} aria-hidden="true" />
          </Link>
        </nav>
      </header>
      <div className="home-hero">
        <div>
          <h1>
            Take the next step <em>in your career.</em>
          </h1>
          <p>
            Define the work you want to do, bring your skills together, and
            build a career profile you can keep refining.
          </p>
          <Link className="action" to="/register">
            Create your account <ArrowRight size={18} aria-hidden="true" />
          </Link>
        </div>
        <div className="home-art">
          <img
            src="/career-editorial.webp"
            width="1200"
            height="900"
            alt="A woman reviewing notes at a desk in afternoon light"
            fetchPriority="high"
          />
        </div>
      </div>
      <div className="home-features" aria-label="Workspace features">
        <div>
          <Target aria-hidden="true" />
          <h2>Find your direction</h2>
          <p>Set a target role and record the skills you want to build on.</p>
        </div>
        <div>
          <UserRound aria-hidden="true" />
          <h2>Shape your profile</h2>
          <p>Keep your experience, projects, and preferences in one place.</p>
        </div>
        <div>
          <ShieldCheck aria-hidden="true" />
          <h2>Control your account</h2>
          <p>Review active sessions and download your data anytime.</p>
        </div>
      </div>
    </main>
  );
}
function Account({ create }: { create: boolean }) {
  const navigate = useNavigate();
  const client = useQueryClient();
  const form = useForm<{ name: string; email: string; password: string }>();
  const [error, setError] = useState("");
  const [registered, setRegistered] = useState(false);
  const options = useQuery({
    queryKey: ["auth-options"],
    queryFn: async () =>
      (await api.get<{ google: boolean }>("/auth/options")).data,
    enabled: !create,
  });
  const oauthFailed =
    !create &&
    new URLSearchParams(window.location.search).get("oauth") === "failed";
  async function submit(values: {
    name: string;
    email: string;
    password: string;
  }) {
    const parsed = create
      ? register.safeParse(values)
      : login.safeParse({ email: values.email, password: values.password });
    if (!parsed.success) {
      setError(parsed.error.issues[0].message);
      return;
    }
    setError("");
    try {
      if (create) {
        await api.post("/auth/register", parsed.data);
        setRegistered(true);
        return;
      }
      const { data } = await api.post("/auth/login", parsed.data);
      client.clear();
      remember(data.accessToken);
      navigate("/workspace");
    } catch (e) {
      setError(explain(e));
    }
  }
  return (
    <main className="account">
      <aside>
        <Link className="brand-home" to="/" aria-label="CareerForge AI home">
          <Brand />
        </Link>
        <div className="tagline">
          Build skills.
          <br />
          Ace interviews.
          <br />
          <em>Accelerate your career.</em>
        </div>
      </aside>
      <section className="panel">
        {registered ? (
          <div>
            <h1>Account created.</h1>
            <p>You can now sign in to your workspace.</p>
            <Link to="/login">Continue to sign in →</Link>
          </div>
        ) : (
          <form onSubmit={form.handleSubmit(submit)}>
            <h1>{create ? "Create an account" : "Welcome back."}</h1>
            <p>
              {create
                ? "Set up your CareerForge workspace."
                : "Sign in to your career workspace."}
            </p>
            {create && (
              <label>
                Full name
                <input
                  autoComplete="name"
                  maxLength={80}
                  required
                  {...form.register("name")}
                />
              </label>
            )}
            <label>
              Email address
              <input
                type="email"
                autoComplete="email"
                required
                {...form.register("email")}
              />
            </label>
            <label>
              Password
              <input
                type="password"
                minLength={create ? 12 : 1}
                autoComplete={create ? "new-password" : "current-password"}
                required
                {...form.register("password")}
              />
            </label>
            {create && <small>Use at least 12 characters.</small>}
            {!create && (
              <Link className="forgot-link" to="/forgot-password">
                Forgot your password?
              </Link>
            )}
            {error && <p role="alert">{error}</p>}
            {oauthFailed && !error && (
              <p role="alert">
                Google sign-in could not be completed. Use your existing sign-in
                method or verify your email.
              </p>
            )}
            <button disabled={form.formState.isSubmitting}>
              {form.formState.isSubmitting
                ? "Please wait…"
                : create
                  ? "Create account"
                  : "Sign in"}
              <ArrowRight size={18} aria-hidden="true" />
            </button>
            {options.data?.google && (
              <p>
                <a
                  className="action secondary"
                  href={(api.defaults.baseURL ?? "/api/v1") + "/auth/google"}
                >
                  Continue with Google
                </a>
              </p>
            )}
            <p>
              {create ? "Already have an account?" : "New to CareerForge?"}{" "}
              <Link to={create ? "/login" : "/register"}>
                {create ? "Sign in" : "Create an account"}
              </Link>
            </p>
          </form>
        )}
      </section>
    </main>
  );
}
const workspaceLinks = [
  { to: "/workspace", label: "Overview", Icon: House },
  { to: "/workspace/resumes", label: "Resume Studio", Icon: FileText },
  { to: "/workspace/matching", label: "Job Match", Icon: Target },
  { to: "/workspace/interviews", label: "Interview Lab", Icon: MessageSquare },
  { to: "/workspace/knowledge", label: "Knowledge Lab", Icon: BookOpen },
  { to: "/workspace/planner", label: "Career Desk", Icon: BriefcaseBusiness },
  { to: "/workspace/profile", label: "Profile", Icon: UserRound },
  {
    to: "/workspace/onboarding",
    label: "Preferences",
    Icon: SlidersHorizontal,
  },
  { to: "/workspace/sessions", label: "Sessions", Icon: Fingerprint },
  { to: "/workspace/settings", label: "Settings", Icon: Settings2 },
];

function WorkspaceLayout() {
  const client = useQueryClient(),
    navigate = useNavigate();
  const query = useQuery({
    queryKey: ["profile"],
    queryFn: async () => (await api.get<Profile>("/users/me")).data,
  });
  const [error, setError] = useState("");
  const [signingOut, setSigningOut] = useState(false);
  if (query.isPending)
    return <main className="workspace">Loading workspace…</main>;
  if (query.error) {
    if (axios.isAxiosError(query.error) && query.error.response?.status === 401)
      return <Navigate to="/login" replace />;
    return (
      <main className="workspace">
        <p role="alert">{explain(query.error)}</p>
        <button onClick={() => query.refetch()}>Retry</button>
      </main>
    );
  }
  return (
    <div className="workspace-shell">
      <aside className="workspace-side">
        <Link className="brand-home" to="/" aria-label="CareerForge AI home">
          <Brand />
        </Link>
        <nav aria-label="Workspace" className="workspace-nav">
          {workspaceLinks.map(({ to, label, Icon }) => (
            <NavLink key={to} to={to} end={to !== "/workspace/planner"}>
              <Icon size={17} aria-hidden="true" />
              {label}
            </NavLink>
          ))}
          {query.data?.role === "admin" && (
            <NavLink to="/workspace/admin">
              <ShieldCheck size={17} aria-hidden="true" />
              Admin
            </NavLink>
          )}
        </nav>
        <div className="sidebar-account">
          <span className="initial" aria-hidden="true">
            {query.data?.name.trim().slice(0, 1).toUpperCase()}
          </span>
          <div>
            <strong>{query.data?.name}</strong>
            <span>{query.data?.email}</span>
          </div>
        </div>
      </aside>
      <main className="workspace workspace-content">
        <header>
          <span>Career workspace</span>
          <button
            className="secondary"
            disabled={signingOut}
            onClick={async () => {
              setSigningOut(true);
              setError("");
              try {
                await api.post("/auth/logout");
                remember("");
                client.clear();
                navigate("/login", { replace: true });
              } catch (e) {
                setError(explain(e));
                setSigningOut(false);
              }
            }}
          >
            <LogOut size={16} aria-hidden="true" />
            Sign out
          </button>
        </header>
        {error && <p role="alert">{error}</p>}
        <Outlet context={query.data} />
      </main>
    </div>
  );
}
function Overview() {
  const account = useOutletContext<Profile>();
  return (
    <>
      <section className="overview-hero">
        <h1>Welcome, {account.name}.</h1>
        <p>
          {account.desiredRole
            ? "Target role: " + account.desiredRole
            : "Choose a role to work toward and give your profile a direction."}
        </p>
        <Link className="action" to="/workspace/onboarding">
          {account.onboardedAt
            ? "Update career preferences"
            : "Set up career preferences"}{" "}
          <ArrowUpRight size={16} aria-hidden="true" />
        </Link>
        <ArrowDownRight
          className="overview-arrow"
          aria-hidden="true"
          strokeWidth={0.65}
        />
      </section>
      <div className="overview-grid">
        <section>
          <span className="card-icon">
            <ScanFace size={21} aria-hidden="true" />
          </span>
          <h2>Your profile</h2>
          <p>{account.email}</p>
          <Link to="/workspace/profile">
            Edit career profile <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </section>
        <section>
          <span className="card-icon">
            <ShieldCheck size={21} aria-hidden="true" />
          </span>
          <h2>Account security</h2>
          <p>
            {account.emailVerifiedAt
              ? "Your email address is verified."
              : "Verify your email to confirm account ownership."}
          </p>
          <Link
            to={
              account.emailVerifiedAt
                ? "/workspace/sessions"
                : "/resend-verification"
            }
          >
            {account.emailVerifiedAt
              ? "Review active sessions"
              : "Verify email"}{" "}
            <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </section>
      </div>
      <CareerOverview />
    </>
  );
}
function CareerProfile() {
  const account = useOutletContext<Profile>();
  const client = useQueryClient();
  const [status, setStatus] = useState("");
  const [saving, setSaving] = useState(false);
  return (
    <section>
      <h1>Your career profile</h1>
      <p>{account.email}</p>
      {account.emailVerifiedAt ? (
        <p>Email verified</p>
      ) : (
        <p>
          <Link to="/resend-verification">Verify your email</Link>
        </p>
      )}
      <form
        onSubmit={async (event) => {
          event.preventDefault();
          const parsed = profile.safeParse(
            Object.fromEntries(new FormData(event.currentTarget)),
          );
          if (!parsed.success) {
            setStatus(parsed.error.issues[0].message);
            return;
          }
          setSaving(true);
          setStatus("");
          try {
            const { data } = await api.patch("/users/me", parsed.data);
            client.setQueryData(["profile"], data);
            setStatus("Profile saved.");
          } catch (e) {
            setStatus(explain(e));
          } finally {
            setSaving(false);
          }
        }}
      >
        <label>
          Full name
          <input
            name="name"
            required
            maxLength={80}
            defaultValue={account.name}
          />
        </label>
        <label>
          Desired role
          <input
            name="desiredRole"
            maxLength={100}
            defaultValue={account.desiredRole}
          />
        </label>
        <button disabled={saving}>{saving ? "Saving…" : "Save profile"}</button>
      </form>
      <p role="status">{status}</p>
      <ProfilePhoto profile={account} />
    </section>
  );
}
const sessionDate = new Intl.DateTimeFormat(undefined, {
  dateStyle: "medium",
  timeStyle: "short",
});
function Sessions() {
  const client = useQueryClient();
  const navigate = useNavigate();
  const [error, setError] = useState("");
  const [revoking, setRevoking] = useState(false);
  const sessions = useQuery({
    queryKey: ["sessions"],
    queryFn: async () => (await api.get<Session[]>("/users/me/sessions")).data,
  });
  if (
    axios.isAxiosError(sessions.error) &&
    sessions.error.response?.status === 401
  )
    return <Navigate to="/login" replace />;
  return (
    <section>
      <h1>Active sessions</h1>
      {sessions.isPending && <p role="status">Loading sessions…</p>}
      {sessions.isError && (
        <>
          <p role="alert">{explain(sessions.error)}</p>
          <button onClick={() => sessions.refetch()}>Retry</button>
        </>
      )}
      {sessions.data?.length === 0 && <p>No active sessions were found.</p>}
      {sessions.data && sessions.data.length > 0 && (
        <ul className="session-list">
          {sessions.data.map((session) => (
            <li key={session.id}>
              <strong>
                {session.current ? "This session" : "Other session"}
              </strong>
              <span>
                Started{" "}
                <time dateTime={session.createdAt}>
                  {sessionDate.format(new Date(session.createdAt))}
                </time>
              </span>
              <span>
                Expires{" "}
                <time dateTime={session.expiresAt}>
                  {sessionDate.format(new Date(session.expiresAt))}
                </time>
              </span>
              {session.client && (
                <span>
                  {session.client === "mobile" ? "Mobile" : "Browser"}
                </span>
              )}
              {!session.current && (
                <button
                  className="secondary"
                  disabled={revoking}
                  onClick={async () => {
                    setError("");
                    setRevoking(true);
                    try {
                      await api.delete("/users/me/sessions/" + session.id);
                      await sessions.refetch();
                    } catch (e) {
                      setError(explain(e));
                    } finally {
                      setRevoking(false);
                    }
                  }}
                >
                  Sign out session
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {error && <p role="alert">{error}</p>}
      <button
        className="secondary"
        disabled={revoking}
        onClick={async () => {
          if (!window.confirm("Sign out of every session, including this one?"))
            return;
          setError("");
          setRevoking(true);
          try {
            await api.post("/auth/logout-all");
            remember("");
            client.clear();
            navigate("/login", { replace: true });
          } catch (e) {
            setError(explain(e));
            setRevoking(false);
          }
        }}
      >
        {revoking ? "Signing out…" : "Sign out everywhere"}
      </button>
    </section>
  );
}
function Admin() {
  const account = useOutletContext<Profile>();
  const query = useQuery({
    queryKey: ["admin-summary"],
    enabled: account.role === "admin",
    queryFn: async () =>
      (await api.get<{ accounts: number; ready: boolean }>("/admin/summary"))
        .data,
  });
  if (account.role !== "admin") return <Navigate to="/workspace" replace />;
  return (
    <section>
      <h1>Administration</h1>
      {query.isPending && <p role="status">Loading summary…</p>}
      {query.isError && (
        <>
          <p role="alert">{explain(query.error)}</p>
          <button onClick={() => query.refetch()}>Retry</button>
        </>
      )}
      {query.data && (
        <dl className="overview-details">
          <dt>Accounts</dt>
          <dd>{query.data.accounts}</dd>
          <dt>Service readiness</dt>
          <dd>{query.data.ready ? "Ready" : "Unavailable"}</dd>
        </dl>
      )}
    </section>
  );
}
export function App() {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/login" element={<Account key="login" create={false} />} />
      <Route path="/register" element={<Account key="register" create />} />
      <Route
        path="/forgot-password"
        element={<AccountLinkPage key="forgot" mode="forgot" />}
      />
      <Route
        path="/resend-verification"
        element={<AccountLinkPage key="resend" mode="resend" />}
      />
      <Route
        path="/verify-email"
        element={<AccountLinkPage key="verify" mode="verify" />}
      />
      <Route
        path="/reset-password"
        element={<AccountLinkPage key="reset" mode="reset" />}
      />
      <Route path="/workspace" element={<WorkspaceLayout />}>
        <Route index element={<Overview />} />
        <Route path="resumes" element={<ResumeStudio />} />
        <Route path="matching" element={<JobMatching />} />
        <Route path="interviews" element={<InterviewLab />} />
        <Route
          path="knowledge"
          element={
            <Suspense fallback={<p role="status">Loading Knowledge Lab…</p>}>
              <KnowledgeLab />
            </Suspense>
          }
        />
        <Route path="profile" element={<CareerProfile />} />
        <Route
          path="planner"
          element={
            <Suspense fallback={<p role="status">Loading Career Desk…</p>}>
              <Planner />
            </Suspense>
          }
        >
          <Route index element={<PlannerDashboard />} />
          <Route path="applications" element={<PlannerApplications />} />
          <Route path="resume" element={<PlannerResume />} />
          <Route path="communications" element={<PlannerCommunications />} />
          <Route path="learning" element={<PlannerLearning />} />
          <Route path="notifications" element={<PlannerNotifications />} />
        </Route>
        <Route path="sessions" element={<Sessions />} />
        <Route path="onboarding" element={<Onboarding />} />
        <Route path="settings" element={<AccountSettings />} />
        <Route path="admin" element={<Admin />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
