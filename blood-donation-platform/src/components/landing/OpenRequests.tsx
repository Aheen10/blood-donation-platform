import Link from "next/link";
import { connectDB } from "@/lib/db";
import BloodRequest from "@/models/BloodRequest";
import { expireOverdueRequests } from "@/lib/lifecycle";

const LEGACY_HOURS = 72;
const MAX_CARDS = 8;

type Card = {
  id: string;
  shareCode: string;
  bloodGroup: string;
  unitsNeeded: number;
  accepted: number;
  urgency: string;
  hospitalName: string;
  city: string;
  expiresAt: number;
};

function timeLeft(ms: number): string {
  if (ms <= 0) return "Expired";
  const mins = Math.floor(ms / 60000);
  if (mins < 60) return `${Math.max(mins, 1)} min left`;
  const hours = Math.floor(mins / 60);
  if (hours < 48) return `${hours} h left`;
  return `${Math.floor(hours / 24)} days left`;
}

const URGENCY_STYLE: Record<string, { label: string; cls: string; bar: string }> = {
  critical: { label: "Critical", cls: "bg-red-100 text-red-700", bar: "from-red-500 to-red-300" },
  high: { label: "High", cls: "bg-amber-100 text-amber-700", bar: "from-amber-500 to-amber-300" },
  normal: { label: "Normal", cls: "bg-emerald-100 text-emerald-700", bar: "from-emerald-500 to-emerald-300" },
};

async function loadCards(): Promise<Card[]> {
  await connectDB();
  await expireOverdueRequests();

  const docs = (await BloodRequest.find({ status: { $in: ["open", "matched"] } })
    .select("bloodGroup unitsNeeded urgency hospitalName city shareCode createdAt expiresAt acceptedDonors")
    .sort({ createdAt: -1 })
    .limit(40)
    .lean()) as unknown as Array<{
    _id: unknown;
    bloodGroup: string;
    unitsNeeded: number;
    urgency: string;
    hospitalName: string;
    city: string;
    shareCode: string;
    createdAt?: Date;
    expiresAt?: Date | null;
    acceptedDonors?: unknown[];
  }>;

  const now = Date.now();
  const cards: Card[] = [];
  for (const d of docs) {
    const created = d.createdAt ? new Date(d.createdAt).getTime() : now;
    const expiresAt = d.expiresAt ? new Date(d.expiresAt).getTime() : created + LEGACY_HOURS * 3600_000;
    const accepted = d.acceptedDonors?.length ?? 0;
    if (expiresAt <= now) continue; // expired
    if (accepted >= d.unitsNeeded) continue; // already covered
    cards.push({
      id: String(d._id),
      shareCode: d.shareCode,
      bloodGroup: d.bloodGroup,
      unitsNeeded: d.unitsNeeded,
      accepted,
      urgency: d.urgency,
      hospitalName: d.hospitalName,
      city: d.city,
      expiresAt,
    });
  }

  // Most urgent first, then soonest deadline.
  const rank: Record<string, number> = { critical: 0, high: 1, normal: 2 };
  cards.sort(
    (a, b) => (rank[a.urgency] ?? 3) - (rank[b.urgency] ?? 3) || a.expiresAt - b.expiresAt
  );
  return cards.slice(0, MAX_CARDS);
}

export default async function OpenRequests({ loggedIn }: { loggedIn: boolean }) {
  let cards: Card[] = [];
  let failed = false;
  try {
    cards = await loadCards();
  } catch {
    failed = true;
  }
  const now = Date.now();

  return (
    <section>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <span className="badge border border-brand-100 bg-brand-50 text-brand-700">
            <span className="mr-1.5 inline-block h-2 w-2 animate-pulse rounded-full bg-brand-600" />
            Live now
          </span>
          <h2 className="mt-3 text-2xl font-bold text-slate-900 sm:text-3xl">People who need blood right now</h2>
          <p className="mt-1 max-w-xl text-sm text-slate-600">
            Open requests that still need donors. Patient names and phone numbers are never shown here.
          </p>
        </div>
        {loggedIn ? (
          <Link href="/donor" className="btn-outline">
            See requests for me
          </Link>
        ) : (
          <Link href="/register" className="btn-primary">
            Join as a donor
          </Link>
        )}
      </div>

      {failed ? (
        <p className="card mt-6 p-4 text-center text-sm text-slate-500">Requests are not available right now.</p>
      ) : cards.length === 0 ? (
        <div className="card mt-6 p-8 text-center">
          <p className="font-semibold text-slate-900">No open requests at the moment</p>
          <p className="mt-1 text-sm text-slate-500">That is good news. New requests will appear here instantly.</p>
        </div>
      ) : (
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {cards.map((c) => {
            const u = URGENCY_STYLE[c.urgency] ?? URGENCY_STYLE.normal;
            const pct = Math.min(100, Math.round((c.accepted / c.unitsNeeded) * 100));
            return (
              <article key={c.id} className="card relative overflow-hidden p-5 transition hover:-translate-y-0.5 hover:shadow-md">
                <div className={`absolute inset-x-0 top-0 h-1 bg-gradient-to-r ${u.bar}`} />
                <div className="flex items-start justify-between gap-2">
                  <span className="flex h-12 w-12 items-center justify-center rounded-full bg-brand-50 text-base font-extrabold text-brand-700 ring-1 ring-brand-100">
                    {c.bloodGroup}
                  </span>
                  <span className={`badge ${u.cls}`}>{u.label}</span>
                </div>

                <p className="mt-4 font-semibold text-slate-900">
                  {c.unitsNeeded} bag{c.unitsNeeded > 1 ? "s" : ""} needed
                </p>
                <p className="mt-1 truncate text-sm text-slate-600" title={c.hospitalName}>
                  {c.hospitalName}
                </p>
                <p className="text-sm text-slate-500">{c.city}</p>

                <div className="mt-3">
                  <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
                    <div className="h-full rounded-full bg-brand-500" style={{ width: `${pct}%` }} />
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    {c.accepted} of {c.unitsNeeded} donors found
                  </p>
                </div>

                <div className="mt-4 flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-slate-500">{timeLeft(c.expiresAt - now)}</span>
                  <Link href={`/r/${c.shareCode}`} className="btn-primary px-4 py-2 text-sm">
                    I can help
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
