import Link from "next/link";
import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import DonationHistory from "@/models/DonationHistory";
import BloodRequest from "@/models/BloodRequest";
import { getDonorStatus } from "@/lib/donorStatus";
import { formatDate } from "@/lib/format";
import ReportOutsideDonation from "@/components/donation/ReportOutsideDonation";

export const dynamic = "force-dynamic";

interface Row {
  _id: unknown;
  request: unknown;
  donatedAt?: Date;
}
interface Req {
  _id: unknown;
  hospitalName?: string;
  city?: string;
  bloodGroup?: string;
}

// My confirmed donations + when I can donate again
export default async function DonorHistoryPage() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) redirect("/login");
  const userId = String(session.user.id);

  const status = await getDonorStatus(userId);

  await connectDB();
  const rows = (await DonationHistory.find({ donor: userId })
    .sort({ donatedAt: -1 })
    .limit(50)
    .lean()) as unknown as Row[];

  const requestIds = rows.map((r) => String(r.request));
  const requests = (await BloodRequest.find({ _id: { $in: requestIds } })
    .select("hospitalName city bloodGroup")
    .lean()) as unknown as Req[];
  const byId = new Map(requests.map((r) => [String(r._id), r]));

  return (
    <main className="mx-auto max-w-3xl space-y-6 px-4 py-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">My donation history</h1>
          <p className="text-sm text-slate-500">Every donation confirmed by the person you helped.</p>
        </div>
        <Link href="/donor" className="btn-outline">
          Back
        </Link>
      </div>

      {!status.isDonor && (
        <p className="rounded-xl bg-amber-50 p-4 text-sm text-amber-800">
          You are not registered as a donor yet.{" "}
          <Link href="/donor" className="font-medium underline">
            Become a donor
          </Link>
        </p>
      )}

      <section className="grid gap-3 sm:grid-cols-3">
        <div className="card p-5 text-center">
          <p className="text-3xl font-extrabold text-brand-600">{status.totalDonations}</p>
          <p className="mt-1 text-xs text-slate-500">Confirmed donations</p>
        </div>
        <div className="card p-5 text-center">
          <p className="text-lg font-bold text-slate-900">
            {status.lastDonationDate ? formatDate(status.lastDonationDate.toISOString()) : "Never"}
          </p>
          <p className="mt-1 text-xs text-slate-500">Last donation</p>
        </div>
        <div
          className={`card p-5 text-center ${status.canDonateNow ? "border-emerald-200 bg-emerald-50" : ""}`}
        >
          {status.canDonateNow ? (
            <>
              <p className="text-lg font-bold text-emerald-700">You can donate now</p>
              <p className="mt-1 text-xs text-emerald-700/80">Thank you for being ready to help</p>
            </>
          ) : (
            <>
              <p className="text-lg font-bold text-slate-900">
                {status.nextEligibleDate ? formatDate(status.nextEligibleDate.toISOString()) : ""}
              </p>
              <p className="mt-1 text-xs text-slate-500">Next eligible ({status.daysUntilEligible} days left)</p>
            </>
          )}
        </div>
      </section>

      {status.isDonor && <ReportOutsideDonation />}

      <section>
        {rows.length === 0 ? (
          <div className="card p-8 text-center">
            <p className="font-medium text-slate-800">No confirmed donations yet</p>
            <p className="mt-1 text-sm text-slate-500">Accept an open request and your donation will appear here.</p>
          </div>
        ) : (
          <ul className="space-y-3">
            {rows.map((r) => {
              const req = byId.get(String(r.request));
              return (
                <li key={String(r._id)} className="card flex items-center gap-4 p-4">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-brand-600 text-sm font-bold text-white">
                    {req?.bloodGroup ?? "?"}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-slate-900">
                      {req?.hospitalName ?? "Request removed"}
                      {req?.city ? `, ${req.city}` : ""}
                    </p>
                    <p className="text-xs text-slate-500">
                      {r.donatedAt ? formatDate(new Date(r.donatedAt).toISOString()) : ""}
                    </p>
                  </div>
                  <span className="badge bg-emerald-100 text-emerald-700">Donated</span>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </main>
  );
}
