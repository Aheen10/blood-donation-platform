"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { formatDateTime } from "@/lib/format";
import { useSocketEvent } from "@/lib/socketClient";

interface Item {
  id: string;
  type: string;
  title: string;
  message: string;
  requestId: string | null;
  isRead: boolean;
  createdAt: string;
}

const TYPE_LABEL: Record<string, { text: string; cls: string }> = {
  match_request: { text: "Blood needed", cls: "bg-brand-100 text-brand-700" },
  donor_accepted: { text: "Donor accepted", cls: "bg-sky-100 text-sky-700" },
  request_fulfilled: { text: "Completed", cls: "bg-emerald-100 text-emerald-700" },
  request_closed: { text: "Closed", cls: "bg-slate-200 text-slate-700" },
  request_expired: { text: "Expired", cls: "bg-slate-200 text-slate-700" },
  donor_released: { text: "Released", cls: "bg-slate-200 text-slate-700" },
  eligibility_reminder: { text: "Reminder", cls: "bg-amber-100 text-amber-800" },
  message: { text: "Message", cls: "bg-sky-100 text-sky-700" },
  request_shared: { text: "Shared with you", cls: "bg-sky-100 text-sky-700" },
  report_update: { text: "Report", cls: "bg-amber-100 text-amber-800" },
  account_action: { text: "Account", cls: "bg-amber-100 text-amber-800" },
  system: { text: "Update", cls: "bg-slate-200 text-slate-700" },
};

export default function NotificationsPage() {
  const [items, setItems] = useState<Item[] | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    const res = await fetch("/api/notifications");
    if (!res.ok) {
      setError("Could not load notifications");
      return;
    }
    const data = await res.json();
    setItems(data.notifications);
    // Opening the page marks everything as read (the list above still shows which were new)
    if (data.unread > 0) await fetch("/api/notifications", { method: "PATCH" });
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // A new notification arrives while this page is open
  useSocketEvent("notification", () => {
    load();
  });

  return (
    <main className="mx-auto max-w-2xl space-y-5 px-4 py-10">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Notifications</h1>
        <p className="text-sm text-slate-500">Requests, messages and updates for you.</p>
      </div>

      {error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}

      {items === null && !error && (
        <ul className="space-y-3" aria-busy="true">
          {[0, 1, 2].map((i) => (
            <li key={i} className="card h-20 animate-pulse bg-slate-100" />
          ))}
        </ul>
      )}

      {items?.length === 0 && (
        <div className="card p-8 text-center">
          <p className="font-medium text-slate-800">Nothing here yet</p>
          <p className="mt-1 text-sm text-slate-500">New requests near you and messages will show up here.</p>
        </div>
      )}

      <ul className="space-y-3">
        {items?.map((n) => {
          const body = (
            <div
              className={`card flex gap-3 p-4 transition ${
                n.requestId ? "hover:-translate-y-0.5 hover:border-brand-200 hover:shadow-md" : ""
              } ${n.isRead ? "" : "border-l-4 border-l-brand-600 bg-brand-50/60"}`}
            >
              <span
                className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${n.isRead ? "bg-slate-300" : "bg-brand-600"}`}
                aria-hidden="true"
              />
              <div className="min-w-0 flex-1">
                {TYPE_LABEL[n.type] && (
                  <span className={`badge mb-1 ${TYPE_LABEL[n.type].cls}`}>{TYPE_LABEL[n.type].text}</span>
                )}
                <div className="flex items-start justify-between gap-2">
                  <p className="font-semibold text-slate-900">{n.title}</p>
                  {!n.isRead && <span className="badge shrink-0 bg-brand-100 text-brand-700">New</span>}
                </div>
                <p className="mt-0.5 text-sm text-slate-700">{n.message}</p>
                <p className="mt-1.5 text-xs text-slate-400">{formatDateTime(n.createdAt)}</p>
              </div>
            </div>
          );
          return <li key={n.id}>{n.requestId ? <Link href={`/requests/${n.requestId}`}>{body}</Link> : body}</li>;
        })}
      </ul>
    </main>
  );
}
