import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { notifyInApp } from "@/lib/notifications";
import { expireOverdueRequests, isCovered, retireMatchNotifications } from "@/lib/lifecycle";
import BloodRequest from "@/models/BloodRequest";
import User from "@/models/User";

export const dynamic = "force-dynamic";

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// GET /api/admin/requests?status=all|open|matched|fulfilled|closed|flagged|expired&q=text
export async function GET(req: Request) {
  const g = await requireUser({ roles: ["admin"], allowRestricted: true });
  if (!g.ok) return g.res;
  await connectDB();
  await expireOverdueRequests();

  const url = new URL(req.url);
  const status = url.searchParams.get("status") ?? "all";
  const q = (url.searchParams.get("q") ?? "").trim();

  const filter: Record<string, unknown> = {};
  if (status !== "all") filter.status = status;
  if (q) {
    const rx = new RegExp(escapeRegex(q), "i");
    filter.$or = [{ hospitalName: rx }, { city: rx }, { patientName: rx }, { bloodGroup: rx }];
  }

  const docs = await BloodRequest.find(filter).sort({ createdAt: -1 }).limit(100).lean();
  const users = await User.find({ _id: { $in: docs.map((d) => d.requester) } })
    .select("name email")
    .lean();
  const byId = new Map(users.map((u) => [String(u._id), u]));

  return NextResponse.json({
    requests: docs.map((d) => ({
      id: String(d._id),
      bloodGroup: d.bloodGroup,
      unitsNeeded: d.unitsNeeded,
      urgency: d.urgency,
      hospitalName: d.hospitalName,
      city: d.city,
      patientName: d.patientName,
      status: d.status,
      acceptedCount: d.acceptedDonors?.length ?? 0,
      covered: isCovered(d),
      expiresAt: d.expiresAt ?? null,
      createdAt: d.createdAt,
      requester: byId.get(String(d.requester))
        ? { name: byId.get(String(d.requester))!.name, email: byId.get(String(d.requester))!.email }
        : null,
    })),
  });
}

const actionSchema = z.object({
  requestId: z.string().min(1),
  action: z.enum(["freeze", "unfreeze", "close"]),
});

// PATCH /api/admin/requests  { requestId, action: "freeze" | "unfreeze" | "close" }
export async function PATCH(req: Request) {
  const g = await requireUser({ roles: ["admin"] });
  if (!g.ok) return g.res;

  const parsed = actionSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success || !mongoose.isValidObjectId(parsed.data.requestId)) {
    return NextResponse.json({ error: "Invalid input" }, { status: 400 });
  }
  const { requestId, action } = parsed.data;

  await connectDB();
  const r = await BloodRequest.findById(requestId);
  if (!r) return NextResponse.json({ error: "Request not found" }, { status: 404 });

  let message = "";
  if (action === "freeze") {
    if (r.status !== "open" && r.status !== "matched") {
      return NextResponse.json({ error: "Only an active request can be frozen" }, { status: 409 });
    }
    r.status = "flagged";
    message = "An admin froze your request for review. It is hidden from donors until it is reviewed.";
  } else if (action === "unfreeze") {
    if (r.status !== "flagged") {
      return NextResponse.json({ error: "This request is not frozen" }, { status: 409 });
    }
    r.status = r.acceptedDonors.length > 0 ? "matched" : "open";
    message = "An admin reviewed your request and made it active again.";
  } else {
    if (!["open", "matched", "flagged"].includes(r.status)) {
      return NextResponse.json({ error: "This request is already finished" }, { status: 409 });
    }
    r.status = "closed";
    r.closedAt = new Date();
    r.closedReason = "other";
    message = "An admin closed your request.";
  }
  await r.save();

  if (action !== "unfreeze") {
    await retireMatchNotifications(String(r._id), r.acceptedDonors.map(String)).catch(() => null);
  }
  try {
    await notifyInApp({
      userId: String(r.requester),
      type: "system",
      title: "Update on your blood request",
      message,
      requestId: String(r._id),
    });
  } catch (err) {
    console.error("Admin request notification failed", err);
  }

  return NextResponse.json({ ok: true, status: r.status });
}
