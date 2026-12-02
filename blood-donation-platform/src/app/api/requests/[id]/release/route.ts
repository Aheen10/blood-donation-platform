import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { sameId } from "@/lib/utils";
import { releaseDonorSchema } from "@/lib/validators";
import { notifyInApp } from "@/lib/notifications";
import { expireOverdueRequests } from "@/lib/lifecycle";
import BloodRequest from "@/models/BloodRequest";
import DonationHistory from "@/models/DonationHistory";

// POST /api/requests/:id/release  { donorId, reason: "not_needed" | "no_show" }
// The requester releases one accepted donor. This is NOT a donation: no points, no 90-day gap,
// and no penalty for the donor. The place becomes free again, so the request can be matched again.
export async function POST(req: Request, { params }: { params: { id: string } }) {
  const g = await requireUser();
  if (!g.ok) return g.res;
  if (!mongoose.isValidObjectId(params.id)) {
    return NextResponse.json({ error: "Request not found" }, { status: 404 });
  }
  const parsed = releaseDonorSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success || !mongoose.isValidObjectId(parsed.data.donorId)) {
    return NextResponse.json({ error: "Invalid input" }, { status: 400 });
  }
  const { donorId, reason } = parsed.data;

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
  if (!request.acceptedDonors.some((d) => String(d) === donorId)) {
    return NextResponse.json({ error: "This donor is not on the accepted list" }, { status: 404 });
  }
  const donated = await DonationHistory.exists({ request: request._id, donor: donorId });
  if (donated) {
    return NextResponse.json({ error: "This donation is already confirmed and cannot be released" }, { status: 409 });
  }

  await BloodRequest.updateOne(
    { _id: request._id },
    {
      $pull: { acceptedDonors: donorId },
      // "no_show" is remembered for the show-up model. "not_needed" is never held against the donor.
      $addToSet: { releasedDonors: donorId, ...(reason === "no_show" ? { noShowDonors: donorId } : {}) },
    }
  );
  // Nobody left: the request goes back to "open" so the agent can look for donors again
  await BloodRequest.updateOne({ _id: request._id, status: "matched", acceptedDonors: { $size: 0 } }, { $set: { status: "open" } });

  try {
    await notifyInApp({
      userId: donorId,
      type: "donor_released",
      title: reason === "not_needed" ? "Blood is no longer needed. Thank you!" : "You were released from a request",
      message:
        reason === "not_needed"
          ? `The ${request.bloodGroup} request at ${request.hospitalName} no longer needs your blood. Thank you for being ready to help. This does not count as a donation and does not change your eligibility, so you can still donate to someone else.`
          : `The requester released you from the ${request.bloodGroup} request at ${request.hospitalName}. It does not count as a donation, and you are free to help other requests.`,
      requestId: String(request._id),
    });
  } catch (err) {
    console.error("Release notification failed", err);
  }

  return NextResponse.json({ ok: true });
}
