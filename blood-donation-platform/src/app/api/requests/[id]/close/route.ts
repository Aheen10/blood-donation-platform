import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { sameId } from "@/lib/utils";
import { closeRequestSchema } from "@/lib/validators";
import { notifyInApp } from "@/lib/notifications";
import { expireOverdueRequests, retireMatchNotifications } from "@/lib/lifecycle";
import BloodRequest from "@/models/BloodRequest";

// POST /api/requests/:id/close  { reason: "completed" | "not_needed" | "other", note? }
// The requester ends the whole request. "completed" = the blood was received.
export async function POST(req: Request, { params }: { params: { id: string } }) {
  const g = await requireUser();
  if (!g.ok) return g.res;
  if (!mongoose.isValidObjectId(params.id)) {
    return NextResponse.json({ error: "Request not found" }, { status: 404 });
  }
  const parsed = closeRequestSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid input" }, { status: 400 });
  const { reason, note } = parsed.data;

  await connectDB();
  await expireOverdueRequests();
  const request = await BloodRequest.findById(params.id);
  if (!request) return NextResponse.json({ error: "Request not found" }, { status: 404 });

  if (!sameId(request.requester, g.user.id) && g.user.role !== "admin") {
    return NextResponse.json({ error: "Only the requester can do this" }, { status: 403 });
  }
  if (request.status !== "open" && request.status !== "matched") {
    return NextResponse.json({ error: "This request is already closed" }, { status: 409 });
  }

  const now = new Date();
  const completed = reason === "completed";
  const res = await BloodRequest.updateOne(
    { _id: request._id, status: { $in: ["open", "matched"] } },
    {
      $set: {
        status: completed ? "fulfilled" : "closed",
        closedAt: now,
        closedReason: reason,
        ...(completed ? { fulfilledAt: now } : {}),
      },
    }
  );
  if (res.modifiedCount === 0) {
    return NextResponse.json({ error: "This request is already closed" }, { status: 409 });
  }

  const accepted = request.acceptedDonors.map(String);
  try {
    for (const donorId of accepted) {
      await notifyInApp({
        userId: donorId,
        type: completed ? "request_fulfilled" : "request_closed",
        title: completed ? "Request completed. Thank you!" : "Blood is no longer needed. Thank you!",
        message: completed
          ? `The ${request.bloodGroup} request at ${request.hospitalName} is complete. Thank you for helping.`
          : `The ${request.bloodGroup} request at ${request.hospitalName} was closed by the requester${note ? `: "${note}"` : "."} Thank you for being ready to help. Nothing changes for your eligibility, so you can donate to someone else.`,
        requestId: String(request._id),
      });
    }
    await retireMatchNotifications(String(request._id), accepted);
  } catch (err) {
    console.error("Close notifications failed", err);
  }

  return NextResponse.json({ ok: true, status: completed ? "fulfilled" : "closed" });
}
