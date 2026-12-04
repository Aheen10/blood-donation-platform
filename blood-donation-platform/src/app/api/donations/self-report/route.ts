import { NextResponse } from "next/server";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { notifyInApp } from "@/lib/notifications";
import { DONATION_GAP_DAYS } from "@/lib/constants";
import BloodRequest from "@/models/BloodRequest";
import DonationHistory from "@/models/DonationHistory";
import DonorProfile from "@/models/DonorProfile";
import SelfReportedDonation from "@/models/SelfReportedDonation";

const DAY_MS = 24 * 60 * 60 * 1000;

const bodySchema = z.object({
  // A calendar date, like 2026-11-20
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a date"),
  place: z.string().trim().max(120).optional(),
  note: z.string().trim().max(300).optional(),
});

// GET /api/donations/self-report -> my self-reported donations
export async function GET() {
  const g = await requireUser({ allowRestricted: true });
  if (!g.ok) return g.res;
  await connectDB();
  const rows = await SelfReportedDonation.find({ donor: g.user.id }).sort({ donatedAt: -1 }).limit(20).lean();
  return NextResponse.json({
    donations: rows.map((r) => ({
      id: String(r._id),
      date: r.donatedAt,
      place: r.place ?? null,
      note: r.note ?? null,
    })),
  });
}

// POST /api/donations/self-report  { date, place?, note? }
// The donor says "I gave blood somewhere else on this date".
export async function POST(req: Request) {
  const g = await requireUser();
  if (!g.ok) return g.res;

  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid input" }, { status: 400 });
  }
  const { date, place, note } = parsed.data;
  const donatedAt = new Date(`${date}T00:00:00.000Z`);
  const now = Date.now();
  if (Number.isNaN(donatedAt.getTime()) || donatedAt.getTime() > now + DAY_MS) {
    return NextResponse.json({ error: "The date cannot be in the future" }, { status: 400 });
  }
  if (donatedAt.getTime() < now - 365 * DAY_MS) {
    return NextResponse.json({ error: "Please report a donation from the last 12 months" }, { status: 400 });
  }

  await connectDB();
  const profile = await DonorProfile.findOne({ user: g.user.id });
  if (!profile) {
    return NextResponse.json({ error: "Register as a donor first" }, { status: 403 });
  }

  // Misuse prevention: one report per 14 days
  const recent = await SelfReportedDonation.exists({
    donor: g.user.id,
    createdAt: { $gte: new Date(now - 14 * DAY_MS) },
  });
  if (recent) {
    return NextResponse.json({ error: "You already reported a donation recently" }, { status: 429 });
  }

  try {
    await SelfReportedDonation.create({ donor: g.user.id, donatedAt, place, note });
  } catch {
    return NextResponse.json({ error: "You already reported a donation on this date" }, { status: 409 });
  }

  // Only a newer date moves the waiting period. An older report is saved but changes nothing.
  const current = profile.lastDonationDate ? new Date(profile.lastDonationDate).getTime() : 0;
  let nextEligibleDate = profile.nextEligibleDate ?? null;
  if (donatedAt.getTime() > current) {
    nextEligibleDate = new Date(donatedAt.getTime() + DONATION_GAP_DAYS * DAY_MS);
    await DonorProfile.updateOne(
      { _id: profile._id },
      { $set: { lastDonationDate: donatedAt, nextEligibleDate, lastReminderSentAt: null } }
    );
  }

  // If the donor cannot donate now, take them off the open requests they had accepted
  // (unless their donation there was already confirmed), and tell the requesters.
  let withdrawn = 0;
  if (nextEligibleDate && nextEligibleDate.getTime() > now) {
    const confirmed = (await DonationHistory.find({ donor: g.user.id }).select("request").lean()).map((c) =>
      String(c.request)
    );
    const open = await BloodRequest.find({
      status: { $in: ["open", "matched"] },
      acceptedDonors: g.user.id,
    });
    for (const r of open) {
      if (confirmed.includes(String(r._id))) continue;
      await BloodRequest.updateOne(
        { _id: r._id },
        { $pull: { acceptedDonors: g.user.id }, $addToSet: { declinedDonors: g.user.id } }
      );
      await BloodRequest.updateOne(
        { _id: r._id, status: "matched", acceptedDonors: { $size: 0 } },
        { $set: { status: "open" } }
      );
      withdrawn++;
      try {
        await notifyInApp({
          userId: String(r.requester),
          type: "system",
          title: "A donor is no longer available",
          message: `${g.user.name} gave blood recently, so they cannot donate for your ${r.bloodGroup} request at ${r.hospitalName}. The request is open for other donors.`,
          requestId: String(r._id),
        });
      } catch (err) {
        console.error("Withdraw notification failed", err);
      }
    }
  }

  return NextResponse.json({ ok: true, nextEligibleDate, withdrawnFromRequests: withdrawn }, { status: 201 });
}
