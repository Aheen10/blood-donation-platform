import Link from "next/link";
import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import User from "@/models/User";
import DonorProfile from "@/models/DonorProfile";
import BloodRequest from "@/models/BloodRequest";
import DonationHistory from "@/models/DonationHistory";
import { formatDateTime } from "@/lib/format";

export const dynamic = "force-dynamic";

const cards = [
  { href: "/admin/reports", title: "Fraud reports", text: "Review reports and approve bans or restrictions." },
  { href: "/admin/requests", title: "Blood requests", text: "Look at every request and freeze suspicious ones." },
  { href: "/admin/users", title: "Users", text: "View users and block or unblock accounts." },
  { href: "/admin/rewards", title: "Year-end rewards", text: "Set up the yearly event and see who wins which gift." },
  { href: "/admin/agent-logs", title: "Agent logs", text: "See why the agent notified each donor and run escalation." },
];

interface LogRow {
  _id: unknown;
  action?: string;
  round?: number;
  summary?: string;
  reason?: string;
  createdAt?: Date;
}

const ACTION_STYLE: Record<string, string> = {
  match: "bg-sky-100 text-sky-700",
  notify: "bg-emerald-100 text-emerald-700",
  escalate: "bg-amber-100 text-amber-800",
  skip: "bg-slate-100 text-slate-600",
  fulfill: "bg-green-100 text-green-800",
  remind: "bg-sky-100 text-sky-700",
  close: "bg-slate-100 text-slate-600",
};

export default async function AdminHome() {
  let loadError = false;
  const stats = {
    users: 0,
    blocked: 0,
    donors: 0,
    available: 0,
    openRequests: 0,
    fulfilled: 0,
    flagged: 0,
    donations: 0,
    reports: 0,
  };
  let logs: LogRow[] = [];

  try {
    await connectDB();
    const [users, blocked, donors, available, openRequests, fulfilled, flagged, donations] = await Promise.all([
      User.countDocuments(),
      User.countDocuments({ isBlocked: true }),
      DonorProfile.countDocuments(),
      DonorProfile.countDocuments({ isAvailable: true }),
      BloodRequest.countDocuments({ status: { $in: ["open", "matched"] } }),
      BloodRequest.countDocuments({ status: "fulfilled" }),
      BloodRequest.countDocuments({ status: "flagged" }),
      DonationHistory.countDocuments(),
    ]);
    Object.assign(stats, { users, blocked, donors, available, openRequests, fulfilled, flagged, donations });

    const db = mongoose.connection.db;
    if (db) {
      stats.reports = await db.collection("reports").estimatedDocumentCount();
      logs = (await db
        .collection("agentlogs")
        .find({})
        .sort({ createdAt: -1 })
        .limit(6)
        .toArray()) as unknown as LogRow[];
    }
  } catch {
    loadError = true;
  }

  const tiles = [
    { label: "Users", value: stats.users, note: `${stats.blocked} blocked`, tone: "text-slate-900" },
    { label: "Donors", value: stats.donors, note: `${stats.available} available now`, tone: "text-emerald-600" },
    { label: "Open requests", value: stats.openRequests, note: `${stats.flagged} frozen`, tone: "text-brand-600" },
    { label: "Confirmed donations", value: stats.donations, note: `${stats.fulfilled} requests fulfilled`, tone: "text-amber-600" },
  ];

  return (
    <main className="mx-auto max-w-5xl space-y-8 px-4 py-10">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Admin dashboard</h1>
        <p className="text-sm text-slate-500">A live overview of the platform.</p>
      </div>

      {loadError ? (
        <p className="rounded-xl bg-amber-50 p-4 text-sm text-amber-800">
          The statistics could not be loaded. The links below still work.
        </p>
      ) : (
        <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {tiles.map((t) => (
            <div key={t.label} className="card p-5">
              <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{t.label}</p>
              <p className={`mt-2 text-3xl font-extrabold ${t.tone}`}>{t.value}</p>
              <p className="mt-1 text-xs text-slate-500">{t.note}</p>
            </div>
          ))}
        </section>
      )}

      <section>
        <h2 className="mb-3 text-lg font-semibold text-slate-900">Manage</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {cards.map((c) => (
            <Link
              key={c.href}
              href={c.href}
              className="card p-5 transition hover:-translate-y-0.5 hover:border-brand-200 hover:shadow-md"
            >
              <p className="font-semibold text-slate-900">{c.title}</p>
              <p className="mt-1 text-sm text-slate-600">{c.text}</p>
              {c.href === "/admin/reports" && !loadError && (
                <p className="mt-3 text-xs font-medium text-brand-600">{stats.reports} reports in total</p>
              )}
            </Link>
          ))}
        </div>
      </section>

      {!loadError && (
        <section className="card p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-lg font-semibold text-slate-900">Recent agent activity</h2>
            <Link href="/admin/agent-logs" className="text-sm font-medium text-brand-600 underline">
              View all
            </Link>
          </div>
          {logs.length === 0 ? (
            <p className="text-sm text-slate-500">No agent activity yet. Create a blood request to see it work.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {logs.map((l) => (
                <li key={String(l._id)} className="flex flex-wrap items-center gap-3 py-3 text-sm">
                  <span className={`badge capitalize ${ACTION_STYLE[l.action ?? ""] ?? ACTION_STYLE.skip}`}>
                    {l.action ?? "log"}
                  </span>
                  {typeof l.round === "number" && <span className="text-xs text-slate-500">Round {l.round}</span>}
                  <span className="min-w-0 flex-1 truncate text-slate-700">{l.summary || l.reason || "-"}</span>
                  {l.createdAt && (
                    <span className="text-xs text-slate-400">{formatDateTime(new Date(l.createdAt).toISOString())}</span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </main>
  );
}