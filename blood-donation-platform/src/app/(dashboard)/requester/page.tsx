import Link from "next/link";
import RequestList from "@/components/request/RequestList";

export default function RequesterPage() {
  return (
    <main className="mx-auto max-w-3xl space-y-6 px-4 py-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">My blood requests</h1>
          <p className="text-sm text-slate-500">Track who accepted and confirm donations.</p>
        </div>
        <Link href="/requests/new" className="btn-primary px-5 py-2.5">
          New request
        </Link>
      </div>
      <RequestList mine />
    </main>
  );
}
