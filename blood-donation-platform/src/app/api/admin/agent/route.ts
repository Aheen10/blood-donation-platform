import { NextResponse } from "next/server";
import { requireUser } from "@/lib/session";
import { runEscalation } from "@/lib/matching";
import { runReminders } from "@/lib/reminders";

// POST /api/admin/agent -> admin runs the agents now, ignoring the waiting time (for demos and emergencies)
export async function POST() {
  const g = await requireUser({ roles: ["admin"] });
  if (!g.ok) return g.res;

  const summary = await runEscalation({ force: true });
  const reminders = await runReminders().catch((err) => {
    console.error("Reminder agent failed", err);
    return { checked: 0, reminded: 0 };
  });
  return NextResponse.json({ ...summary, reminders });
}
