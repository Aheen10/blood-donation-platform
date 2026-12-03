"use client";

import { DEFAULT_EXPIRY_HOURS, EXPIRY_HOURS_OPTIONS } from "@/lib/constants";

export function defaultHoursFor(urgency: "critical" | "high" | "normal"): number {
  return DEFAULT_EXPIRY_HOURS[urgency];
}

export function hoursLabel(h: number): string {
  if (h < 24) return `${h} hours`;
  const d = h / 24;
  return `${d} ${d === 1 ? "day" : "days"}`;
}

// Dropdown for "blood is needed within ..." used on the new request form.
export default function DeadlineSelect({
  value,
  onChange,
}: {
  value: number;
  onChange: (hours: number) => void;
}) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-medium text-slate-700">Blood is needed within</span>
      <select
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
      >
        {EXPIRY_HOURS_OPTIONS.map((h) => (
          <option key={h} value={h}>
            {hoursLabel(h)}
          </option>
        ))}
      </select>
      <span className="mt-1 block text-xs text-slate-500">
        After this time the request closes automatically and donors stop being notified. You can extend it later.
      </span>
    </label>
  );
}
