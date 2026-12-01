"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { signIn } from "next-auth/react";
import { BLOOD_GROUPS } from "@/lib/constants";
import LocationPicker from "@/components/location/LocationPicker";
import AuthShell from "@/components/auth/AuthShell";

export default function RegisterPage() {
  const router = useRouter();
  // One account for everyone. Tick this box if you also want to donate blood.
  const [wantsToDonate, setWantsToDonate] = useState(true);
  const [form, setForm] = useState({
    name: "",
    email: "",
    password: "",
    phone: "",
    bloodGroup: "O+",
    city: "",
    area: "",
    lat: "",
    lng: "",
    lastDonationDate: "",
    consent: false,
  });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const set = (k: string, v: string | boolean) => setForm((f) => ({ ...f, [k]: v }));

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");

    if (wantsToDonate && (form.lat === "" || form.lng === "")) {
      setError("Please pick your location on the map.");
      return;
    }
    setLoading(true);

    const payload: Record<string, unknown> = {
      name: form.name,
      email: form.email,
      password: form.password,
      phone: form.phone || undefined,
    };
    if (wantsToDonate) {
      payload.donor = {
        bloodGroup: form.bloodGroup,
        city: form.city,
        area: form.area || undefined,
        lat: Number(form.lat),
        lng: Number(form.lng),
        lastDonationDate: form.lastDonationDate
          ? new Date(form.lastDonationDate).toISOString()
          : null,
        consentToContact: form.consent,
      };
    }

    const res = await fetch("/api/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      setLoading(false);
      const data = await res.json().catch(() => ({}));
      setError(data.error || "Registration failed");
      return;
    }

    // Account created: log the user in straight away (no second login step).
    const login = await signIn("credentials", {
      email: form.email,
      password: form.password,
      redirect: false,
    });
    setLoading(false);

    if (!login || login.error) {
      router.push(`/login${window.location.search}`);
      return;
    }

    const cb = new URLSearchParams(window.location.search).get("callbackUrl");
    const safe = cb && cb.startsWith("/") && !cb.startsWith("//") ? cb : "/dashboard";
    router.push(safe);
    router.refresh();
  }

  const input = "w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm";
  const label = "mb-1 block text-sm font-medium text-slate-700";

  return (
    <AuthShell
      wide
      title="Create your account"
      subtitle="One account to ask for blood and to donate."
      footer={
        <>
          Already registered?{" "}
          <Link href="/login" className="font-medium text-brand-600 underline">
            Login
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className={label}>Full name</label>
          <input required placeholder="Your full name" className={input} value={form.name} onChange={(e) => set("name", e.target.value)} />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className={label}>Email</label>
            <input required type="email" placeholder="you@example.com" className={input} value={form.email} onChange={(e) => set("email", e.target.value)} />
          </div>
          <div>
            <label className={label}>Phone</label>
            <input placeholder="01XXXXXXXXX" className={input} value={form.phone} onChange={(e) => set("phone", e.target.value)} />
          </div>
        </div>
        <div>
          <label className={label}>Password</label>
          <input required type="password" minLength={8} placeholder="At least 8 characters" className={input} value={form.password} onChange={(e) => set("password", e.target.value)} />
        </div>

        <label className="flex items-start gap-3 rounded-xl border border-brand-100 bg-brand-50 p-4 text-sm">
          <input type="checkbox" className="mt-0.5" checked={wantsToDonate} onChange={(e) => setWantsToDonate(e.target.checked)} />
          <span>
            <span className="font-medium text-slate-900">I also want to donate blood</span>
            <span className="block text-slate-600">
              You can always ask for blood too. You can turn this on or off later.
            </span>
          </span>
        </label>

        {wantsToDonate && (
          <div className="space-y-4 rounded-xl border border-slate-200 p-4">
            <h2 className="text-sm font-semibold text-slate-900">Donor details</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className={label}>Blood group</label>
                <select className={input} value={form.bloodGroup} onChange={(e) => set("bloodGroup", e.target.value)}>
                  {BLOOD_GROUPS.map((g) => (
                    <option key={g}>{g}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className={label}>City</label>
                <input required placeholder="e.g. Dhaka" className={input} value={form.city} onChange={(e) => set("city", e.target.value)} />
              </div>
            </div>
            <div>
              <label className={label}>Area (optional)</label>
              <input placeholder="e.g. Mirpur 10" className={input} value={form.area} onChange={(e) => set("area", e.target.value)} />
            </div>

            <div>
              <p className={label}>Your location</p>
              <LocationPicker
                lat={form.lat === "" ? null : Number(form.lat)}
                lng={form.lng === "" ? null : Number(form.lng)}
                onChange={(la, ln) => {
                  set("lat", String(la));
                  set("lng", String(ln));
                }}
              />
            </div>

            <div>
              <label className={label}>Last donation date (leave empty if never)</label>
              <input type="date" className={input} value={form.lastDonationDate} onChange={(e) => set("lastDonationDate", e.target.value)} />
            </div>
            <label className="flex items-start gap-2 text-sm text-slate-700">
              <input type="checkbox" className="mt-0.5" checked={form.consent} onChange={(e) => set("consent", e.target.checked)} />
              I agree to be contacted for emergency blood requests. I can pause this any time.
            </label>
          </div>
        )}

        {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        <button
          type="submit"
          disabled={loading || (wantsToDonate && !form.consent)}
          className="btn-primary w-full py-2.5 disabled:opacity-50"
        >
          {loading ? "Creating account..." : "Create account"}
        </button>
      </form>
    </AuthShell>
  );
}