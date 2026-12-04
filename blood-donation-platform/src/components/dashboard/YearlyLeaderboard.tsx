import type { DonorRow } from "@/lib/leaderboard";

const rankStyle: Record<number, string> = {
  1: "bg-amber-400 text-amber-950",
  2: "bg-slate-300 text-slate-800",
  3: "bg-orange-300 text-orange-950",
};

export default function YearlyLeaderboard({ rows, year }: { rows: DonorRow[]; year: number }) {
  return (
    <section className="card p-5">
      <h2 className="text-xl font-bold text-slate-900">Top donors of {year}</h2>
      <p className="mb-4 text-sm text-slate-500">
        Ranked by number of confirmed blood donations this year. Top donors receive a gift at the year-end event.
      </p>

      {rows.length === 0 ? (
        <p className="rounded-xl bg-slate-50 py-8 text-center text-sm text-slate-500">
          No donations confirmed yet this year.
        </p>
      ) : (
        <ol className="divide-y divide-slate-100">
          {rows.map((r) => (
            <li key={r.donorId} className="flex items-center gap-3 py-3">
              <span
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold ${
                  rankStyle[r.rank] ?? "bg-slate-100 text-slate-600"
                }`}
              >
                {r.rank}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium text-slate-900">{r.name}</p>
                <p className="text-xs text-slate-500">
                  {[r.bloodGroup, r.city].filter(Boolean).join(" | ") || "Donor"}
                </p>
              </div>
              <span className="badge shrink-0 bg-brand-50 text-brand-700">
                {r.donations} {r.donations === 1 ? "donation" : "donations"}
              </span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
