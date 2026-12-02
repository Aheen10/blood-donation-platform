import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { confirmDonationSchema } from "@/lib/validators";
import { includesId, sameId } from "@/lib/utils";
import { notifyInApp } from "@/lib/notifications";
import { DONATION_GAP_DAYS } from "@/lib/constants";
import { retireMatchNotifications } from "@/lib/lifecycle";
import { awardDonationPoints } from "@/lib/points";
import BloodRequest from "@/models/BloodRequest";
import DonationHistory from "@/models/DonationHistory";
import DonorProfile from "@/models/DonorProfile";

const DAY_MS = 24 * 60 * 60 * 1000;

// POST /api/requests/:id/confirm-donation  { donorId }
// Only the requester can confirm that an accepted donor really donated.
// Confirmed donations feed the monthly dashboard, the yearly ranking and reward points.
export async function POST(req: Request, { params }: { params: { id: string } }) {
  const g = await requireUser();
  if (!g.ok) return g.res;
  if (!mongoose.isValidObjectId(params.id)) {
    return NextResponse.json({ error: "Request not found" }, { status: 404 });
  }

  const parsed = confirmDonationSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success || !mongoose.isValidObjectId(parsed.data.donorId)) {
    return NextResponse.json({ error: "Invalid donor" }, { status: 400 });
  }
  const donorId = parsed.data.donorId;

  await connectDB();
  const request = await BloodRequest.findById(params.id);
  if (!request) return NextResponse.json({ error: "Request not found" }, { status: 404 });
  if (!sameId(request.requester, g.user.id)) {
    return NextResponse.json({ error: "Only the requester can confirm a donation" }, { status: 403 });
  }
  if (!includesId(request.acceptedDonors, donorId)) {
    return NextResponse.json(
      { error: "This donor is not on the accepted list (they may have been released from the request)" },
      { status: 400 }
    );
  }

  // A donation can only be confirmed on a request that is still real.
  // An expired request is allowed: the donor may have given blood just before the deadline.
  if (request.status === "flagged") {
    return NextResponse.json({ error: "This request is frozen by an admin" }, { status: 409 });
  }
  if (request.status === "closed") {
    return NextResponse.json({ error: "This request was closed. Reopen it first if the donation really happened." }, { status: 409 });
  }
  const alreadyConfirmed = await DonationHistory.countDocuments({ request: request._id });
  if (alreadyConfirmed >= request.unitsNeeded) {
    return NextResponse.json({ error: "All the needed units are already confirmed" }, { status: 409 });
  }

  const already = await DonationHistory.findOne({ donor: donorId, request: request._id });
  if (already) return NextResponse.json({ error: "Already confirmed" }, { status: 409 });

  const now = new Date();
  await DonationHistory.create({
    donor: donorId,
    request: request._id,
    confirmedBy: g.user.id,
    donatedAt: now,
    hospitalName: request.hospitalName,
  });

  // TODO (after Jesan's task is merged): use calculateNextEligibleDate(now) from lib/eligibility.ts
  await DonorProfile.updateOne(
    { user: donorId },
    {
      $set: {
        lastDonationDate: now,
        nextEligibleDate: new Date(now.getTime() + DONATION_GAP_DAYS * DAY_MS),
      },
      $inc: { totalDonations: 1 },
    }
  );

  // Reward points. A failure here must never undo a confirmed donation.
  let pointsEarned = 0;
  try {
    const donationCount = await DonationHistory.countDocuments({ donor: donorId });
    pointsEarned = await awardDonationPoints({
      donorId,
      requestId: String(request._id),
      urgency: request.urgency,
      isFirstDonation: donationCount === 1,
    });
  } catch (err) {
    console.error("Awarding points failed", err);
  }

  const confirmedCount = await DonationHistory.countDocuments({ request: request._id });
  const fulfilled = confirmedCount >= request.unitsNeeded;
  if (fulfilled) {
    await BloodRequest.updateOne(
      { _id: request._id },
      { $set: { status: "fulfilled", fulfilledAt: now, closedAt: now, closedReason: "completed" } }
    );

    // Other donors who had accepted but are no longer needed: thank them and tell them it is complete,
    // so nobody travels to the hospital for nothing. Their eligibility is not affected.
    try {
      const confirmedDonors = (await DonationHistory.find({ request: request._id }).select("donor").lean()).map((c) =>
        String(c.donor)
      );
      const notNeeded = request.acceptedDonors.map(String).filter((id) => !confirmedDonors.includes(id));
      for (const id of notNeeded) {
        await notifyInApp({
          userId: id,
          type: "request_fulfilled",
          title: "Request completed. Thank you!",
          message: `All the blood needed at ${request.hospitalName} has been received, so you do not need to go. Thank you for being ready to help. You can still donate to someone else.`,
          requestId: String(request._id),
        });
      }
      await retireMatchNotifications(String(request._id), request.acceptedDonors.map(String));
    } catch (err) {
      console.error("Fulfilled notifications failed", err);
    }
  }

  await notifyInApp({
    userId: donorId,
    type: "request_fulfilled",
    title: "Thank you for donating",
    message: `Your donation at ${request.hospitalName} was confirmed.${
      pointsEarned > 0 ? ` You earned ${pointsEarned} reward points.` : ""
    } It counts toward this year's ranking.`,
    requestId: String(request._id),
  });

  return NextResponse.json({ ok: true, confirmedCount, fulfilled, pointsEarned });
}
