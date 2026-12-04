import Link from "next/link";
import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import AgentLog from "@/models/AgentLog";
import BloodRequest from "@/models/BloodRequest";
import User from "@/models/User";
import RunAgentButton from "@/components/admin/RunAgentButton";

export const dynamic = "force-dynamic";

interface Log {
  _id: unknown;
  request: unknown;
  action: string;
  round?: number;
  donor?: unknown;
  reason: string;
  createdAt?: Date;
}

const badge: Record<string, string> = {
  match: "bg-sky-100 text-sky-700",
  notify: "bg-emerald-100 text-emerald-700",
  escalate: "bg-amber-100 text-amber-800",
  skip: "bg-slate-100 text-slate-600",
  fulfill: "bg-green-100 text-green-800",
  remind: "bg-violet-100 text-violet-700",
  close: "bg-brand-100 text-brand-700",
};

// Why did the agent notify each donor? Every decision is listed here with its reason.
export default async function AgentLogsPage() {
  const session = await getServerSession(authOptions);
  if (!session) redirect("/login");
  if (session.user.role !== "admin") redirect("/");

  await connectDB();
  const logs = (await AgentLog.find().sort({ createdAt: -1 }).limit(100).lean()) as unknown as Log[];

  const requestIds = Array.from(new Set(logs.map((l) => String(l.request))));
  const donorIds = Array.from(new Set(logs.filter((l) => l.donor).map((l) => String(l.donor))));

  const requests = (await BloodRequest.find({ _id: { $in: requestIds } })
    .select("bloodGroup hospitalName city")
    .lean()) as unknown as { _id: unknown; bloodGroup?: string; hospitalName?: string; city?: string }[];
  const donors = (await User.find({ _id: { $in: donorIds } })
    .select("name")
    .lean()) as unknown as { _id: unknown; name?: string }[];

  const reqById = new Map(requests.map((r) => [String(r._id), r]));
  const donorById = new Map(donors.map((d) => [String(d._id), d]));

  return (
    <main className="mx-auto max-w-3xl space-y-5 px-4 py-8">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Agent logs</h1>
          <p className="text-sm text-slate-500">
            The matching and escalation agent writes the reason for every decision here.
          </p>
        </div>
        <Link href="/admin" className="text-sm font-medium text-brand-600 hover:underline">
          Back to admin
        </Link>
      </div>
      <RunAgentButton />

      {logs.length === 0 ? (
        <div className="card p-8 text-center">
          <p className="font-medium text-slate-800">No agent activity yet</p>
          <p className="mt-1 text-sm text-slate-500">Create a blood request to see the agent work.</p>
        </div>
      ) : (
        <ul className="space-y-2">
          {logs.map((l) => {
            const req = reqById.get(String(l.request));
            const donor = l.donor ? donorById.get(String(l.donor)) : null;
            return (
              <li key={String(l._id)} className="card p-3.5">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className={`badge capitalize ${badge[l.action] ?? badge.skip}`}>{l.action}</span>
                  <span className="text-slate-500">Round {l.round ?? 0}</span>
                  {req && (
                    <Link href={`/requests/${String(l.request)}`} className="font-medium text-brand-600 hover:underline">
                      {req.bloodGroup} | {req.hospitalName}, {req.city}
                    </Link>
                  )}
                  {donor && <span className="text-slate-700">to {donor.name}</span>}
                  <span className="ml-auto text-slate-400">
                    {l.createdAt ? new Date(l.createdAt).toLocaleString("en-GB", { timeZone: "Asia/Dhaka" }) : ""}
                  </span>
                </div>
                <p className="mt-1.5 text-sm text-slate-800">{l.reason}</p>
              </li>
            );
          })}
        </ul>
      )}
    </main>
  );
}
