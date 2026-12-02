import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { sameId } from "@/lib/utils";
import { notifyInApp } from "@/lib/notifications";
import { scoreDonorsForRequest } from "@/lib/showUpFeatures";
import BloodRequest from "@/models/BloodRequest";
import DonationHistory from "@/models/DonationHistory";
import Notification from "@/models/Notification";

const COOLDOWN_MS = 30 * 60 * 1000;

// POST /api/requests/:id/standby
// The requester calls the donors most likely to come first. This tells all the other accepted donors
// to stay ready: they should not travel yet, but they may be called if the first donors cannot come.
export async function POST(_req: Request, { params }: { params: { id: string } }) {
  const g = await requireUser();
  if (!g.ok) return g.res;
  if (!mongoose.isValidObjectId(params.id)) {
    return NextResponse.json({ error: "Request not found" }, { status: 404 });
  }

  await connectDB();
  const request = await BloodRequest.findById(params.id);
  if (!request) return NextResponse.json({ error: "Request not found" }, { status: 404 });
  if (!sameId(request.requester, g.user.id)) {
    return NextResponse.json({ error: "Only the requester can do this" }, { status: 403 });
  }
  if (request.status !== "open" && request.status !== "matched") {
    return NextResponse.json({ error: "This request is not active" }, { status: 409 });
  }

  const confirmed = (await DonationHistory.find({ request: request._id }).select("donor").lean()).map((c) => String(c.donor));
  const waiting = request.acceptedDonors.map(String).filter((id) => !confirmed.includes(id));
  const missing = Math.max(0, request.unitsNeeded - confirmed.length);

  const scores = await scoreDonorsForRequest(request, waiting);
  const ranked = [...waiting].sort((a, b) => (scores.get(b)?.percent ?? 0) - (scores.get(a)?.percent ?? 0));
  const standby = ranked.slice(missing);
  if (standby.length === 0) {
    return NextResponse.json({ error: "There is nobody extra to put on standby yet", notified: 0 }, { status: 400 });
  }

  // Do not spam: one standby message per request every 30 minutes
  const recent = await Notification.exists({
    request: request._id,
    title: "Please stay ready",
    createdAt: { $gte: new Date(Date.now() - COOLDOWN_MS) },
  });
  if (recent) {
    return NextResponse.json({ error: "Standby message was already sent a moment ago", notified: 0 }, { status: 429 });
  }

  for (const id of standby) {
    await notifyInApp({
      userId: id,
      type: "system",
      title: "Please stay ready",
      message: `Thank you for accepting the ${request.bloodGroup} request at ${request.hospitalName}. Other donors are being called first, so do not travel yet. Please stay ready in case you are needed.`,
      requestId: String(request._id),
    });
  }

  return NextResponse.json({ ok: true, notified: standby.length });
}
