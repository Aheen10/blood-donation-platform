"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { BLOOD_GROUPS, URGENCY_LEVELS } from "@/lib/constants";
import LocationPicker from "@/components/location/LocationPicker";
import DeadlineSelect, { defaultHoursFor } from "@/components/request/DeadlineSelect";

export default function NewRequestPage() {
  const router = useRouter();
  const [form, setForm] = useState({
    patientName: "",
    bloodGroup: "O+",
    unitsNeeded: "1",
    urgency: "high",
    hospitalName: "",
    city: "",
    lat: "",
    lng: "",
    contactPhone: "",
    note: "",
  });
  const [expiresInHours, setExpiresInHours] = useState<number>(defaultHoursFor("high"));
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const set = (k: string, v: string) => setForm((f) => ({ ...f, [k]: v }));

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");

    if (form.lat === "" || form.lng === "") {
      setError("Please pick the hospital location on the map.");
      return;
    }
    setLoading(true);

    const res = await fetch("/api/requests", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...form,
        unitsNeeded: Number(form.unitsNeeded),
        expiresInHours,
        lat: Number(form.lat),
        lng: Number(form.lng),
        note: form.note || undefined,
      }),
    });
    setLoading(false);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(data.error || "Could not create the request");
      return;
    }
    router.push(`/requests/${data.id}`);
  }

  const input = "w-full rounded border px-3 py-2";

  return (
    <main className="mx-auto max-w-md space-y-4 px-4 py-8">
      <h1 className="text-2xl font-bold text-brand-600">New blood request</h1>
      <form onSubmit={handleSubmit} className="space-y-4 rounded-lg bg-white p-6 shadow">
        <input required placeholder="Patient name" className={input} value={form.patientName} onChange={(e) => set("patientName", e.target.value)} />
        <div className="flex gap-2">
          <select className={input} value={form.bloodGroup} onChange={(e) => set("bloodGroup", e.target.value)}>
            {BLOOD_GROUPS.map((g) => (
              <option key={g}>{g}</option>
            ))}
          </select>
          <input type="number" min={1} max={10} required className={input} value={form.unitsNeeded} onChange={(e) => set("unitsNeeded", e.target.value)} />
        </div>
        <select
          className={input}
          value={form.urgency}
          onChange={(e) => {
            set("urgency", e.target.value);
            // suggest a sensible deadline for the chosen urgency (the user can still change it)
            setExpiresInHours(defaultHoursFor(e.target.value as "critical" | "high" | "normal"));
          }}
        >
          {URGENCY_LEVELS.map((u) => (
            <option key={u} value={u}>
              Urgency: {u}
            </option>
          ))}
        </select>
        <DeadlineSelect value={expiresInHours} onChange={setExpiresInHours} />
        <input required placeholder="Hospital name" className={input} value={form.hospitalName} onChange={(e) => set("hospitalName", e.target.value)} />
        <input required placeholder="City" className={input} value={form.city} onChange={(e) => set("city", e.target.value)} />

        <div>
          <p className="mb-1 text-sm font-medium text-gray-700">Hospital location</p>
          <p className="mb-2 text-xs text-gray-500">
            Search the hospital name or click on the map. If you are at the hospital, use &quot;Use my current location&quot;.
          </p>
          <LocationPicker
            lat={form.lat === "" ? null : Number(form.lat)}
            lng={form.lng === "" ? null : Number(form.lng)}
            onChange={(la, ln) => {
              set("lat", String(la));
              set("lng", String(ln));
            }}
          />
        </div>

        <input required placeholder="Contact phone" className={input} value={form.contactPhone} onChange={(e) => set("contactPhone", e.target.value)} />
        <textarea placeholder="Note for donors (optional)" className={input} rows={3} value={form.note} onChange={(e) => set("note", e.target.value)} />
        <p className="text-xs text-gray-500">
          Your phone number is shown only to donors who accept the request. Fake or misused requests can lead to a ban.
        </p>
        {error && <p className="text-sm text-red-600">{error}</p>}
        <button type="submit" disabled={loading} className="w-full rounded bg-brand-600 py-2 text-white hover:bg-brand-700 disabled:opacity-50">
          {loading ? "Submitting..." : "Submit request"}
        </button>
      </form>
    </main>
  );
}
