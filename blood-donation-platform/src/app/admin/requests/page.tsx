"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { formatDateTime } from "@/lib/format";

interface RequestItem {
  id: string;
  bloodGroup: string;
  unitsNeeded: number;
  urgency: "critical" | "high" | "normal";
  hospitalName: string;
  city: string;
  patientName: string;
  status: string;
  acceptedCount: number;
  covered: boolean;
  expiresAt: string | null;
  createdAt: string;
  requester: { name: string; email: string } | null;
}

const FILTERS = ["all", "open", "matched", "flagged", "fulfilled", "closed", "expired"] as const;

const STATUS_STYLE: Record<string, string> = {
  open: "bg-emerald-100 text-emerald-800",
  matched: "bg-sky-100 text-sky-800",
  flagged: "bg-amber-100 text-amber-800",
  fulfilled: "bg-slate-200 text-slate-700",
  closed: "bg-slate-200 text-slate-700",
  expired: "bg-slate-200 text-slate-700",
};

export default function AdminRequestsPage() {
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>("all");
  const [q, setQ] = useState("");
  const [search, setSearch] = useState("");
  const [items, setItems] = useState<RequestItem[] | null>(null);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState("");

  const load = useCallback(async () => {
    const params = new URLSearchParams({ status: filter });
    if (search) params.set("q", search);
    const res = await fetch(`/api/admin/requests?${params}`);
    if (!res.ok) {
      setError("Could not load requests");
      return;
    }
    setError("");
    setItems((await res.json()).requests);
  }, [filter, search]);

  useEffect(() => {
    setItems(null);
    load();
  }, [load]);

  async function act(r: RequestItem, action: "freeze" | "unfreeze" | "close") {
    const text = {
      freeze: "Freeze this request? It is hidden from donors until you unfreeze it.",
      unfreeze: "Make this request active again?",
      close: "Close this request?",
    }[action];
    if (!confirm(text)) return;
    setBusyId(r.id);
    const res = await fetch("/api/admin/requests", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ requestId: r.id, action }),
    });
    setBusyId("");
    if (!res.ok) {
      setError((await res.json().catch(() => ({}))).error || "Action failed");
      return;
    }
    setError("");
    load();
  }

  return (
    <main className="mx-auto max-w-4xl space-y-5 px-4 py-8">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Blood requests</h1>
        <p className="text-sm text-slate-500">Every request on the platform. Freeze suspicious ones.</p>
      </div>

      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          setSearch(q.trim());
        }}
      >
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search by hospital, city, patient or blood group"
          className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm"
        />
        <button className="btn btn-primary" type="submit">
          Search
        </button>
      </form>

      <div className="flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={`rounded-full border px-4 py-1.5 text-sm capitalize ${
              filter === f ? "border-brand-600 bg-brand-600 text-white" : "border-slate-300 bg-white text-slate-700"
            }`}
          >
            {f}
          </button>
        ))}
      </div>

      {error && <p className="text-sm text-brand-700">{error}</p>}
      {items === null && !error && <p className="text-sm text-slate-500">Loading...</p>}
      {items?.length === 0 && <p className="text-sm text-slate-500">No requests found.</p>}

      <ul className="space-y-3">
        {items?.map((r) => {
          const active = r.status === "open" || r.status === "matched";
          return (
            <li key={r.id} className="card flex flex-wrap items-center gap-4 p-4">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-brand-600 text-lg font-bold text-white">
                {r.bloodGroup}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-slate-900">
                    {r.hospitalName}, {r.city}
                  </span>
                  <span className={`badge ${STATUS_STYLE[r.status] ?? "bg-slate-200 text-slate-700"}`}>{r.status}</span>
                  {r.urgency !== "normal" && <span className="badge bg-brand-50 text-brand-700">{r.urgency}</span>}
                  {active && r.covered && <span className="badge bg-emerald-100 text-emerald-800">covered</span>}
                </div>
                <p className="text-sm text-slate-600">
                  {r.unitsNeeded} {r.unitsNeeded === 1 ? "unit" : "units"} | {r.acceptedCount} accepted | patient {r.patientName}
                </p>
                <p className="text-xs text-slate-400">
                  By {r.requester?.name ?? "Unknown"} ({r.requester?.email ?? "-"}) | created {formatDateTime(r.createdAt)}
                  {r.expiresAt ? ` | deadline ${formatDateTime(r.expiresAt)}` : ""}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Link href={`/requests/${r.id}`} className="btn btn-outline">
                  View
                </Link>
                {active && (
                  <button disabled={busyId === r.id} onClick={() => act(r, "freeze")} className="btn btn-outline">
                    Freeze
                  </button>
                )}
                {r.status === "flagged" && (
                  <button disabled={busyId === r.id} onClick={() => act(r, "unfreeze")} className="btn btn-outline">
                    Unfreeze
                  </button>
                )}
                {(active || r.status === "flagged") && (
                  <button disabled={busyId === r.id} onClick={() => act(r, "close")} className="btn btn-primary">
                    Close
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </main>
  );
}
