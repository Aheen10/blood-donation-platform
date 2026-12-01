"use client";

import { useEffect, useState } from "react";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import AuthShell from "@/components/auth/AuthShell";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");

  // Keep ?callbackUrl=... when switching to the register page (set after mount to avoid hydration mismatch)
  useEffect(() => setSearch(window.location.search), []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    const res = await signIn("credentials", { email, password, redirect: false });
    setLoading(false);
    if (res?.error) {
      setError("Invalid email or password");
      return;
    }
    // Go back to the page the user came from (e.g. a shared request link), but only to a local path
    const cb = new URLSearchParams(window.location.search).get("callbackUrl");
    const safe = cb && cb.startsWith("/") && !cb.startsWith("//") ? cb : "/dashboard";
    router.push(safe);
    router.refresh();
  }

  const input = "w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm";
  const label = "mb-1 block text-sm font-medium text-slate-700";

  return (
    <AuthShell
      title="Welcome back"
      subtitle="Log in to request blood or respond to a request."
      footer={
        <>
          No account?{" "}
          <Link href={`/register${search}`} className="font-medium text-brand-600 underline">
            Register
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className={label}>Email</label>
          <input
            type="email"
            required
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className={input}
          />
        </div>
        <div>
          <label className={label}>Password</label>
          <input
            type="password"
            required
            placeholder="Your password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={input}
          />
        </div>
        {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        <button type="submit" disabled={loading} className="btn-primary w-full py-2.5 disabled:opacity-50">
          {loading ? "Signing in..." : "Login"}
        </button>
      </form>
    </AuthShell>
  );
}