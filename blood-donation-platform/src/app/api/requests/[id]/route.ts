import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { includesId, sameId } from "@/lib/utils";
import { expireOverdueRequests, isCovered } from "@/lib/lifecycle";
import { scoreDonorsForRequest } from "@/lib/showUpFeatures";
import BloodRequest from "@/models/BloodRequest";
import DonationHistory from "@/models/DonationHistory";
import User from "@/models/User";

// GET /api/requests/:id
// Patient name and phone are shown only to the requester, admins and donors who accepted.
export async function GET(_req: Request, { params }: { params: { id: string } }) {
  const g = await requireUser({ allowRestricted: true });
  if (!g.ok) return g.res;
  if (!mongoose.isValidObjectId(params.id)) {
    return NextResponse.json({ error: "Request not found" }, { status: 404 });
  }
  await connectDB();
  await expireOverdueRequests();

  const r = await BloodRequest.findById(params.id).lean();
  if (!r) return NextResponse.json({ error: "Request not found" }, { status: 404 });

  const isRequester = sameId(r.requester, g.user.id);
  const isAdmin = g.user.role === "admin";
  const isAccepted = includesId(r.acceptedDonors, g.user.id);
  const privileged = isRequester || isAdmin || isAccepted;

  const requester = await User.findById(r.requester).select("name").lean();
  const confirmed = await DonationHistory.find({ request: r._id }).select("donor").lean();
  const confirmedIds = confirmed.map((c) => String(c.donor));

  interface AcceptedDonorOut {
    id: string;
    name: string;
    confirmed: boolean;
    showUpPercent: number | null;
    showUpReasons: string[];
    distanceKm: number | null;
    callFirst: boolean;
  }
  let acceptedDonors: AcceptedDonorOut[] | undefined;
  if (isRequester || isAdmin) {
    const users = await User.find({ _id: { $in: r.acceptedDonors } }).select("name").lean();
    const scores = await scoreDonorsForRequest(r, users.map((u) => String(u._id))).catch(() => new Map());
    const list: AcceptedDonorOut[] = users.map((u) => {
      const sc = scores.get(String(u._id));
      return {
        id: String(u._id),
        name: u.name,
        confirmed: confirmedIds.includes(String(u._id)),
        showUpPercent: sc ? sc.percent : null,
        showUpReasons: sc ? sc.reasons : [],
        distanceKm: sc ? sc.distanceKm : null,
        callFirst: false,
      };
    });
    // Donors who already donated first, then the others from most to least likely to come
    list.sort((a, b) => Number(b.confirmed) - Number(a.confirmed) || (b.showUpPercent ?? 0) - (a.showUpPercent ?? 0));
    // The most likely donors, as many as the units still missing, are the ones to call first
    let missing = Math.max(0, r.unitsNeeded - confirmedIds.length);
    for (const d of list) {
      if (!d.confirmed && missing > 0) {
        d.callFirst = true;
        missing--;
      }
    }
    acceptedDonors = list;
  }

  return NextResponse.json({
    id: String(r._id),
    shareCode: r.shareCode,
    bloodGroup: r.bloodGroup,
    unitsNeeded: r.unitsNeeded,
    urgency: r.urgency,
    hospitalName: r.hospitalName,
    city: r.city,
    status: r.status,
    expiresAt: r.expiresAt ?? null,
    closedReason: r.closedReason ?? null,
    covered: isCovered(r),
    note: r.note ?? null,
    createdAt: r.createdAt,
    patientName: privileged ? r.patientName : null,
    contactPhone: privileged ? r.contactPhone : null,
    requester: { id: String(r.requester), name: requester?.name ?? "Unknown" },
    acceptedCount: r.acceptedDonors?.length ?? 0,
    confirmedCount: confirmedIds.length,
    viewerRole: isRequester ? "requester" : isAdmin ? "admin" : isAccepted ? "accepted_donor" : "other",
    myResponse: isAccepted ? "accepted" : includesId(r.declinedDonors, g.user.id) ? "declined" : null,
    iDonated: confirmedIds.includes(g.user.id),
    acceptedDonors: acceptedDonors ?? null,
  });
}
