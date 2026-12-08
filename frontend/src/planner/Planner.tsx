import { useQuery } from "@tanstack/react-query";
import { Link, NavLink, Outlet, useOutletContext } from "react-router-dom";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { BriefcaseBusiness, FileText, GraduationCap, Bell } from "lucide-react";
import type { PlannerOverview, Profile } from "@careerforge/types";
import { api, explain } from "../services/api";
import { plannerKey, stages } from "./api";
export { Applications } from "./Applications";
export { ResumeBuilder } from "./ResumeBuilder";
export { Communications, Learning, Notifications } from "./Development";

const pages = [
  ["", "Dashboard"],
  ["applications", "Applications"],
  ["resume", "Resume Builder"],
  ["communications", "Communications"],
  ["learning", "Learning"],
  ["notifications", "Notifications"],
];
export default function Planner() {
  const profile = useOutletContext<Profile>();
  const data = useQuery({
    queryKey: plannerKey,
    queryFn: async () =>
      (await api.get<PlannerOverview>("/planner/dashboard")).data,
  });
  return (
    <>
      <nav className="planner-nav" aria-label="Career Desk">
        {pages.map(([path, label]) => (
          <NavLink key={path} to={path || "."} end>
            {label}
            {path === "notifications" && !!data.data?.unread && (
              <span className="planner-count">{data.data.unread}</span>
            )}
          </NavLink>
        ))}
      </nav>
      <Outlet context={profile} />
    </>
  );
}

export function PlannerDashboard() {
  const query = useQuery({
    queryKey: plannerKey,
    queryFn: async () =>
      (await api.get<PlannerOverview>("/planner/dashboard")).data,
  });
  const data = query.data;
  const breakdown = stages.map(([key, label]) => ({
    label,
    count: data?.breakdown.find((row) => row._id === key)?.count ?? 0,
  }));
  const total = breakdown.reduce((sum, row) => sum + row.count, 0);
  return (
    <>
      <section className="planner-hero">
        <h1>Career Desk</h1>
        <p>
          Manage applications, draft your next message, and build toward your
          target role.
        </p>
        <Link className="action" to="applications">
          Open application tracker
        </Link>
      </section>
      {query.isPending && <p role="status">Loading activity…</p>}
      {query.isError && (
        <section>
          <p role="alert">{explain(query.error)}</p>
          <button className="secondary" onClick={() => void query.refetch()}>
            Retry
          </button>
        </section>
      )}
      {data && (
        <>
          <div className="planner-stats">
            {[
              {
                label: "Applications",
                value: total,
                path: "applications",
                Icon: BriefcaseBusiness,
              },
              {
                label: "Resume drafts",
                value: data.drafts,
                path: "resume",
                Icon: FileText,
              },
              {
                label: "Milestones complete",
                value: data.learning.completed + "/" + data.learning.total,
                path: "learning",
                Icon: GraduationCap,
              },
              {
                label: "Unread reminders",
                value: data.unread,
                path: "notifications",
                Icon: Bell,
              },
            ].map(({ label, value, path, Icon }) => (
              <Link key={path} to={path}>
                <Icon size={19} aria-hidden="true" />
                <strong>{value}</strong>
                <span>{label}</span>
              </Link>
            ))}
          </div>
          <div className="planner-dashboard-grid">
            <section>
              <h2>Applications by stage</h2>
              {total > 0 ? (
                <div className="planner-chart">
                  <ResponsiveContainer width="100%" height={230}>
                    <BarChart
                      data={breakdown}
                      layout="vertical"
                      margin={{ left: 9, right: 18, top: 4, bottom: 6 }}
                    >
                      <CartesianGrid horizontal={false} strokeDasharray="3 4" />
                      <XAxis
                        type="number"
                        allowDecimals={false}
                        fontSize={11}
                      />
                      <YAxis
                        type="category"
                        dataKey="label"
                        width={100}
                        tickLine={false}
                        axisLine={false}
                        fontSize={11}
                      />
                      <Tooltip />
                      <Bar
                        name="Applications"
                        dataKey="count"
                        fill="#7d4379"
                        radius={[0, 4, 4, 0]}
                        isAnimationActive={false}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <p>Add an application to populate the pipeline.</p>
              )}
              {total > 0 && (
                <details>
                  <summary>View counts</summary>
                  <ul className="career-list">
                    {breakdown.map((row) => (
                      <li key={row.label}>
                        {row.label}: {row.count}
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </section>
            <section>
              <h2>Upcoming dates</h2>
              {data.upcoming.length === 0 ? (
                <p>
                  Your scheduled interviews and follow-ups will appear here.
                </p>
              ) : (
                <ul className="planner-notices">
                  {data.upcoming.map((item) => (
                    <li key={item.id + item.title + item.date}>
                      <div>
                        <Link to={"applications?edit=" + item.id}>
                          {item.title}
                        </Link>
                        <small>
                          {item.role} · {item.date}
                        </small>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </>
      )}
    </>
  );
}
