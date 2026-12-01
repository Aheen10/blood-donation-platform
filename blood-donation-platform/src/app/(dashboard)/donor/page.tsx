import Link from "next/link";
import RequestList from "@/components/request/RequestList";
import DonorProfileForm from "@/components/forms/DonorProfileForm";

// Main page for every member: donate to open requests, manage donor status, and ask for blood.
export default function DonorPage() {
  return (
    <main className="mx-auto max-w-3xl space-y-10 px-4 py-10">
      <section className="space-y-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">My donor profile</h1>
          <p className="text-sm text-slate-500">Manage your availability, live location and leaderboard settings.</p>
        </div>
        <DonorProfileForm />
      </section>

      <section className="space-y-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Open blood requests</h2>
          <p className="text-sm text-slate-500">People who need blood right now. Open one to accept.</p>
        </div>
        <RequestList mine={false} />
      </section>

      <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-brand-100 bg-brand-50 p-6">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Need blood yourself?</h2>
          <p className="text-sm text-slate-600">Post a request and nearby donors are alerted automatically.</p>
          <Link href="/requester" className="mt-2 inline-block text-sm font-medium text-brand-600 underline">
            See my requests
          </Link>
        </div>
        <Link href="/requests/new" className="btn-primary px-5 py-2.5">
          Create a request
        </Link>
      </section>
    </main>
  );
}