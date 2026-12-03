"use client";

import { useEffect, useState } from "react";
import { EXPIRY_HOURS_OPTIONS } from "@/lib/constants";
import { hoursLabel } from "@/components/request/DeadlineSelect";

interface Props {
  requestId: string;
  status: string;
  expiresAt: string | null;
  covered: boolean;
  unitsNeeded: number;
  acceptedCount: number;
  viewerRole: "requester" | "admin" | "accepted_donor" | "other";
  /** Called after any action succeeds. Use it to reload the request data. */
  onChanged?: () => void;
}

function formatRemaining(ms: number): string {
  if (ms <= 0) return "0 min";
  const totalMin = Math.floor(ms / 60000);
  const d = Math.floor(totalMin / 1440);
  const h = Math.floor((totalMin % 1440) / 60);
  const m = totalMin % 60;
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${m}m`;
  return `${m} min`;
}

export default function RequestLifecyclePanel(p: Props) {
  const [now, setNow] = useState(() => Date.now());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [hours, setHours] = useState<number>(24);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(t);
  }, []);

  const isOwner = p.viewerRole === "requester" || p.viewerRole === "admin";
  const active = p.status === "open" || p.status === "matched";
  const remaining = p.expiresAt ? new Date(p.expiresAt).getTime() - now : null;

  async function call(path: string, body: unknown, confirmText?: string) {
    if (confirmText && !window.confirm(confirmText)) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/requests/${p.requestId}/${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? "Something went wrong");
      } else {
        p.onChanged?.();
      }
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card space-y-4 p-4">
      {/* Status line, visible to everyone */}
      {active && remaining !== null && (
        <div className="flex items-center justify-between text-sm">
          <span className="text-slate-600">Time left</span>
          <span className={`font-semibold ${remaining < 3600000 ? "text-brand-600" : "text-slate-900"}`}>
            {formatRemaining(remaining)}
          </span>
        </div>
      )}
      {active && p.covered && (
        <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">
          Enough donors have accepted ({p.acceptedCount} of {p.unitsNeeded}). This request is hidden from other
          donors and no more alerts are sent.
        </p>
      )}
      {p.status === "expired" && (
        <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
          This request expired because its deadline passed.
        </p>
      )}
      {p.status === "closed" && (
        <p className="rounded-lg bg-slate-100 p-3 text-sm text-slate-700">This request was closed by the requester.</p>
      )}

      {error && <p className="rounded-lg bg-brand-50 p-2 text-sm text-brand-700">{error}</p>}

      {/* Requester / admin controls */}
      {isOwner && (active || p.status === "expired") && (
        <div className="space-y-2 border-t border-slate-200 pt-3">
          <p className="text-sm font-medium text-slate-700">{p.status === "expired" ? "Need blood still?" : "Change the deadline"}</p>
          <div className="flex gap-2">
            <select
              value={hours}
              onChange={(e) => setHours(Number(e.target.value))}
              className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              {EXPIRY_HOURS_OPTIONS.map((h) => (
                <option key={h} value={h}>
                  {hoursLabel(h)} from now
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={busy}
              className="btn btn-outline"
              onClick={() => call("extend", { hours })}
            >
              {p.status === "expired" ? "Reopen" : "Set"}
            </button>
          </div>
        </div>
      )}

      {isOwner && active && (
        <div className="space-y-2 border-t border-slate-200 pt-3">
          <p className="text-sm font-medium text-slate-700">Finish this request</p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy}
              className="btn btn-primary"
              onClick={() => call("close", { reason: "completed" }, "Mark this request as completed (blood received)?")}
            >
              Mark completed
            </button>
            <button
              type="button"
              disabled={busy}
              className="btn btn-outline"
              onClick={() =>
                call(
                  "close",
                  { reason: "not_needed" },
                  "Close this request because blood is no longer needed? All accepted donors will be notified."
                )
              }
            >
              Blood not needed, close
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
