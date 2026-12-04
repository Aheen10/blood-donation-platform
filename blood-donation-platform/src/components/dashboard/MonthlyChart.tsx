import Link from "next/link";
import { MONTH_NAMES } from "@/lib/format";

// Simple bar chart (pure CSS): donations confirmed in each month of a year.
export default function MonthlyChart({
  year,
  totals,
  selectedMonth,
}: {
  year: number;
  totals: number[];
  selectedMonth?: number;
}) {
  const max = Math.max(1, ...totals);
  return (
    <div className="flex h-44 items-end gap-1.5 sm:gap-2" role="img" aria-label={`Donations per month in ${year}`}>
      {totals.map((count, i) => {
        const month = i + 1;
        const active = selectedMonth === month;
        return (
          <Link
            key={month}
            href={`/donations?year=${year}&month=${month}`}
            className="group flex h-full flex-1 flex-col items-center justify-end gap-1 rounded-lg px-0.5 transition hover:bg-slate-50"
            title={`${MONTH_NAMES[i]} ${year}: ${count} donation${count === 1 ? "" : "s"}`}
          >
            <span className={`text-xs ${count > 0 ? "font-semibold text-slate-700" : "text-slate-300"}`}>{count}</span>
            <div
              className={`w-full rounded-t-md transition ${
                active ? "bg-brand-600" : count > 0 ? "bg-brand-200 group-hover:bg-brand-400" : "bg-slate-100"
              }`}
              style={{ height: `${Math.max(4, (count / max) * 100)}%` }}
            />
            <span className={`text-[11px] ${active ? "font-bold text-brand-700" : "text-slate-500"}`}>
              {MONTH_NAMES[i].slice(0, 3)}
            </span>
          </Link>
        );
      })}
    </div>
  );
}
