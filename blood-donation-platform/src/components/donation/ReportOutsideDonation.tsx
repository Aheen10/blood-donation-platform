"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { formatDate } from "@/lib/format";

interface Item {
  id: string;
  date: string;
  place: string | null;
}

const today = () => new Date().toISOString().slice(0, 10);

// "I gave blood somewhere else": tells the system when the donor last donated, so they are not asked too early.
export default function ReportOutsideDonation({ onSaved }: { onSaved?: () => void }) {
  const router = useRouter();
  const [items, setItems] = useState<Item[]>([]);
  const [date, setDate] = useState(today());
  const [place, setPlace] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    const res = await fetch("/api/donations/self-report");
    if (res.ok) setItems((await res.json()).donations);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    const res = await fetch("/api/donations/self-report", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ date, place: place || undefined }),
    });
    setBusy(false);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(data.error || "Could not save");
      return;
    }
    setMessage(
      data.nextEligibleDate
        ? `Saved. You can donate again after ${formatDate(data.nextEligibleDate)}.` +
            (data.withdrawnFromRequests ? " You were removed from the requests you had accepted." : "")
        : "Saved."
    );
    setPlace("");
    load();
    onSaved?.();
    router.refresh(); // update the "next eligible" cards on the page
  }

  return (
    <section className="card space-y-4 p-5">
      <div>
        <h2 className="font-semibold text-slate-900">Gave blood somewhere else?</h2>
        <p className="mt-0.5 text-sm text-slate-500">
          If you donated outside this app (a blood bank, Red Crescent, a relative), tell us the date. We will not ask you
          to donate again until your 90-day rest is over. This does not give reward points or change the rankings.
        </p>
      </div>

      <form onSubmit={submit} className="grid gap-3 sm:grid-cols-[auto_1fr_auto]">
        <input
          type="date"
          required
          max={today()}
          value={date}
          onChange={(e) => setDate(e.target.value)}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
        />
        <input
          value={place}
          maxLength={120}
          onChange={(e) => setPlace(e.target.value)}
          placeholder="Where? (optional)"
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
        />
        <button disabled={busy} className="btn btn-primary disabled:opacity-50">
          {busy ? "Saving..." : "Save"}
        </button>
      </form>

      {error && <p className="rounded-xl bg-brand-50 p-3 text-sm text-brand-700">{error}</p>}
      {message && <p className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{message}</p>}

      {items.length > 0 && (
        <ul className="divide-y divide-slate-100 text-sm">
          {items.map((i) => (
            <li key={i.id} className="flex items-center justify-between py-2">
              <span className="text-slate-800">
                {formatDate(i.date)}
                {i.place ? ` | ${i.place}` : ""}
              </span>
              <span className="badge bg-slate-100 text-slate-600">Self-reported</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
