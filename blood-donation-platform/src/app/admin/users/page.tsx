"use client";

import { useCallback, useEffect, useState } from "react";
import { formatDateTime } from "@/lib/format";

interface UserItem {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  role: "member" | "admin";
  isBlocked: boolean;
  isRestricted: boolean;
  moderationReason: string | null;
  createdAt: string;
  donor: { bloodGroup: string; city: string; isAvailable: boolean } | null;
}

const FILTERS = [
  { key: "all", label: "All" },
  { key: "donors", label: "Donors" },
  { key: "restricted", label: "Restricted" },
  { key: "blocked", label: "Blocked" },
  { key: "admins", label: "Admins" },
] as const;

export default function AdminUsersPage() {
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["key"]>("all");
  const [q, setQ] = useState("");
  const [search, setSearch] = useState("");
  const [users, setUsers] = useState<UserItem[] | null>(null);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState("");

  const load = useCallback(async () => {
    const params = new URLSearchParams({ filter });
    if (search) params.set("q", search);
    const res = await fetch(`/api/admin/users?${params}`);
    if (!res.ok) {
      setError("Could not load users");
      return;
    }
    setError("");
    setUsers((await res.json()).users);
  }, [filter, search]);

  useEffect(() => {
    setUsers(null);
    load();
  }, [load]);

  async function act(u: UserItem, action: "block" | "unblock" | "restrict" | "unrestrict") {
    const text: Record<string, string> = {
      block: `BLOCK ${u.name}? They will not be able to log in.`,
      unblock: `Unblock ${u.name}?`,
      restrict: `Restrict ${u.name}? They can view the site but cannot take actions.`,
      unrestrict: `Remove the restriction on ${u.name}?`,
    };
    if (!confirm(text[action])) return;
    let reason: string | undefined;
    if (action === "block" || action === "restrict") {
      reason = prompt("Reason (optional)") ?? undefined;
    }
    setBusyId(u.id);
    const res = await fetch("/api/admin/users", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId: u.id, action, reason }),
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
        <h1 className="text-2xl font-bold text-slate-900">Users</h1>
        <p className="text-sm text-slate-500">Search accounts, and block or restrict them when needed.</p>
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
          placeholder="Search by name, email or phone"
          className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm"
        />
        <button className="btn btn-primary" type="submit">
          Search
        </button>
      </form>

      <div className="flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <button
            key={f.key}
            onClick={() => setFilter(f.key)}
            className={`rounded-full border px-4 py-1.5 text-sm ${
              filter === f.key ? "border-brand-600 bg-brand-600 text-white" : "border-slate-300 bg-white text-slate-700"
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {error && <p className="text-sm text-brand-700">{error}</p>}
      {users === null && !error && <p className="text-sm text-slate-500">Loading...</p>}
      {users?.length === 0 && <p className="text-sm text-slate-500">No users found.</p>}

      <ul className="space-y-3">
        {users?.map((u) => (
          <li key={u.id} className="card flex flex-wrap items-center gap-3 p-4">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-slate-900">{u.name}</span>
                {u.role === "admin" && <span className="badge bg-slate-900 text-white">Admin</span>}
                {u.donor && <span className="badge bg-brand-50 text-brand-700">Donor {u.donor.bloodGroup}</span>}
                {u.isBlocked && <span className="badge bg-brand-600 text-white">Blocked</span>}
                {u.isRestricted && <span className="badge bg-amber-100 text-amber-800">Restricted</span>}
              </div>
              <p className="text-sm text-slate-600">
                {u.email}
                {u.phone ? ` | ${u.phone}` : ""}
              </p>
              <p className="text-xs text-slate-400">
                Joined {formatDateTime(u.createdAt)}
                {u.donor ? ` | ${u.donor.city}` : ""}
              </p>
              {(u.isBlocked || u.isRestricted) && u.moderationReason && (
                <p className="mt-1 text-xs text-slate-500">Reason: {u.moderationReason}</p>
              )}
            </div>

            {u.role !== "admin" && (
              <div className="flex flex-wrap gap-2">
                {u.isBlocked ? (
                  <button disabled={busyId === u.id} onClick={() => act(u, "unblock")} className="btn btn-outline">
                    Unblock
                  </button>
                ) : (
                  <>
                    {u.isRestricted ? (
                      <button disabled={busyId === u.id} onClick={() => act(u, "unrestrict")} className="btn btn-outline">
                        Remove restriction
                      </button>
                    ) : (
                      <button disabled={busyId === u.id} onClick={() => act(u, "restrict")} className="btn btn-outline">
                        Restrict
                      </button>
                    )}
                    <button disabled={busyId === u.id} onClick={() => act(u, "block")} className="btn btn-primary">
                      Block
                    </button>
                  </>
                )}
              </div>
            )}
          </li>
        ))}
      </ul>
    </main>
  );
}
