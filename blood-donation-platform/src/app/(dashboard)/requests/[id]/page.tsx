"use client";

import { useCallback, useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { formatDate } from "@/lib/format";
import SharePanel from "@/components/request/SharePanel";
import ChatPanel from "@/components/request/ChatPanel";
import ReportForm from "@/components/request/ReportForm";
import { StatusBadge, UrgencyBadge } from "@/components/request/StatusBadges";

interface RequestData {
  id: string;
  shareCode: string;
  bloodGroup: string;
  unitsNeeded: number;
  urgency: string;
  hospitalName: string;
  city: string;
  status: string;
  note: string | null;
  createdAt: string;
  patientName: string | null;
  contactPhone: string | null;
  requester: { id: string; name: string };
  acceptedCount: number;
  confirmedCount: number;
  viewerRole: "requester" | "admin" | "accepted_donor" | "other";
  myResponse: "accepted" | "declined" | null;
  iDonated: boolean;
  acceptedDonors: { id: string; name: string; confirmed: boolean }[] | null;
}

export default function RequestPage({ params }: { params: { id: string } }) {
  const { data: session } = useSession();
  const [data, setData] = useState<RequestData | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [chatWith, setChatWith] = useState<{ id: string; name: string } | null>(null);
  const [reportTarget, setReportTarget] = useState<{ id: string; name: string } | null>(null);

  const load = useCallback(async () => {
    const res = await fetch(`/api/requests/${params.id}`);
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(json.error || "Could not load this request");
      return;
    }
    setData(json);
  }, [params.id]);

  useEffect(() => {
    load();
  }, [load]);

  // A donor who accepted chats with the requester automatically
  useEffect(() => {
    if (data?.viewerRole === "accepted_donor") setChatWith(data.requester);
  }, [data]);

  async function post(url: string, body: unknown) {
    setBusy(true);
    setNotice("");
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    setBusy(false);
    const json = await res.json().catch(() => ({}));
    if (!res.ok) setNotice(json.error || "Something went wrong");
    else await load();
    return res.ok;
  }

  if (error) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-10">
        <p className="rounded-xl bg-red-50 p-4 text-sm text-red-700">{error}</p>
      </main>
    );
  }
  if (!data) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-10">
        <p className="text-sm text-slate-500">Loading...</p>
      </main>
    );
  }

  const open = data.status === "open" || data.status === "matched";
  const isRequester = data.viewerRole === "requester";
  const isDonorView = data.viewerRole === "accepted_donor";
  const canAct = session ? !(session.user.role === "admin") : false;
  const progress = Math.min(100, Math.round((data.confirmedCount / Math.max(1, data.unitsNeeded)) * 100));

  return (
    <main className="mx-auto max-w-3xl space-y-5 px-4 py-10">
      {/* Summary */}
      <section className="card overflow-hidden">
        <div className="flex flex-wrap items-center gap-4 bg-gradient-to-r from-brand-600 to-brand-700 p-5 text-white">
          <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-white text-xl font-extrabold text-brand-600 shadow">
            {data.bloodGroup}
          </span>
          <div>
            <h1 className="text-xl font-bold">
              {data.unitsNeeded} {data.unitsNeeded === 1 ? "unit" : "units"} needed
            </h1>
            <p className="text-brand-100">
              {data.hospitalName}, {data.city}
            </p>
          </div>
        </div>

        <div className="space-y-4 p-5">
          <div className="flex flex-wrap items-center gap-2">
            <UrgencyBadge urgency={data.urgency} />
            <StatusBadge status={data.status} />
            <span className="text-xs text-slate-500">Posted {formatDate(data.createdAt)}</span>
          </div>

          <p className="text-sm text-slate-700">
            Requested by <strong>{data.requester.name}</strong> | {data.acceptedCount} accepted
          </p>

          <div>
            <div className="mb-1 flex justify-between text-xs text-slate-500">
              <span>Donated</span>
              <span>
                {data.confirmedCount}/{data.unitsNeeded}
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
              <div className="h-2 rounded-full bg-emerald-500" style={{ width: `${progress}%` }} />
            </div>
          </div>

          {data.note && <p className="rounded-xl bg-slate-50 p-3 text-sm text-slate-700">{data.note}</p>}
          {data.patientName && (
            <p className="text-sm text-slate-700">
              Patient: <strong>{data.patientName}</strong>
              {data.contactPhone && (
                <>
                  {" "}
                  | Phone:{" "}
                  <a className="font-medium text-brand-600 underline" href={`tel:${data.contactPhone}`}>
                    {data.contactPhone}
                  </a>
                </>
              )}
            </p>
          )}
          {data.status === "flagged" && (
            <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800">
              This request was frozen by an admin after a report.
            </p>
          )}
        </div>
      </section>

      {notice && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{notice}</p>}

      {/* Donor actions */}
      {!isRequester && canAct && open && !data.iDonated && (
        <section className="card space-y-3 p-5">
          {data.myResponse === "accepted" ? (
            <p className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">
              You accepted this request. Please contact the family and go to the hospital.
            </p>
          ) : (
            <p className="text-sm text-slate-700">Can you donate {data.bloodGroup} blood for this patient?</p>
          )}
          <div className="flex flex-wrap gap-2">
            {data.myResponse !== "accepted" && (
              <button
                disabled={busy}
                onClick={() => post(`/api/requests/${data.id}/respond`, { action: "accept" })}
                className="btn-primary disabled:opacity-50"
              >
                I can donate
              </button>
            )}
            {data.myResponse !== "declined" && (
              <button
                disabled={busy}
                onClick={() => post(`/api/requests/${data.id}/respond`, { action: "decline" })}
                className="btn-outline disabled:opacity-50"
              >
                {data.myResponse === "accepted" ? "Withdraw" : "Not available"}
              </button>
            )}
          </div>
        </section>
      )}
      {data.iDonated && (
        <p className="rounded-2xl bg-emerald-50 p-4 text-sm text-emerald-800">
          Your donation was confirmed. Thank you for saving a life.
        </p>
      )}

      {/* Requester: accepted donors */}
      {(isRequester || data.viewerRole === "admin") && (
        <section className="card space-y-3 p-5">
          <h2 className="font-semibold text-slate-900">Donors who accepted</h2>
          {data.acceptedDonors?.length ? (
            <ul className="divide-y divide-slate-100">
              {data.acceptedDonors.map((d) => (
                <li key={d.id} className="flex flex-wrap items-center gap-2 py-3">
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-50 text-sm font-semibold text-brand-700">
                    {d.name.charAt(0).toUpperCase()}
                  </span>
                  <span className="mr-auto font-medium text-slate-900">{d.name}</span>
                  {d.confirmed ? (
                    <span className="badge bg-emerald-100 text-emerald-700">Donated</span>
                  ) : (
                    isRequester && (
                      <button
                        disabled={busy}
                        onClick={() => {
                          if (confirm(`Confirm that ${d.name} has donated blood? This cannot be undone.`))
                            post(`/api/requests/${data.id}/confirm-donation`, { donorId: d.id });
                        }}
                        className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                      >
                        Confirm donated
                      </button>
                    )
                  )}
                  {isRequester && (
                    <>
                      <button
                        onClick={() => setChatWith({ id: d.id, name: d.name })}
                        className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        Message
                      </button>
                      <button
                        onClick={() => setReportTarget({ id: d.id, name: d.name })}
                        className="rounded-lg border border-red-300 px-3 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50"
                      >
                        Report
                      </button>
                    </>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-slate-500">No one has accepted yet.</p>
          )}
        </section>
      )}

      {/* Donor: report the requester */}
      {isDonorView && (
        <p className="text-sm text-slate-600">
          Something wrong with this request?{" "}
          <button onClick={() => setReportTarget(data.requester)} className="text-red-600 underline">
            Report {data.requester.name}
          </button>
        </p>
      )}

      {/* Chat */}
      {chatWith && (
        <ChatPanel
          key={chatWith.id}
          requestId={data.id}
          peerId={chatWith.id}
          peerName={chatWith.name}
          canSend
        />
      )}

      {/* Share */}
      {open && (
        <SharePanel
          requestId={data.id}
          shareCode={data.shareCode}
          bloodGroup={data.bloodGroup}
          hospitalName={data.hospitalName}
          city={data.city}
        />
      )}

      {reportTarget && (
        <ReportForm
          requestId={data.id}
          reportedUserId={reportTarget.id}
          reportedName={reportTarget.name}
          onClose={() => setReportTarget(null)}
        />
      )}
    </main>
  );
}