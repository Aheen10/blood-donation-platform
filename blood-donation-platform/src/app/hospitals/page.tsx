import Link from "next/link";

export default function HospitalsPage() {
  return (
    <main className="mx-auto flex min-h-[60vh] max-w-md flex-col items-center justify-center gap-4 px-4 text-center">
      <span className="flex h-16 w-16 items-center justify-center rounded-full bg-brand-50 text-brand-600">
        <svg viewBox="0 0 24 24" className="h-8 w-8" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
          <path d="M3 21V8l9-5 9 5v13M9 21v-6h6v6M12 8v4M10 10h4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
      <h1 className="text-2xl font-bold text-slate-900">Hospital directory</h1>
      <p className="text-sm text-slate-600">
        This page is not available yet. When you request blood, search the hospital name on the map and place the pin
        on it, and donors will see the exact location.
      </p>
      <Link href="/requests/new" className="btn btn-primary">
        Request blood
      </Link>
    </main>
  );
}
