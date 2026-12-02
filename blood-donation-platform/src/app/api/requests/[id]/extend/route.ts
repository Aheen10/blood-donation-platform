import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { sameId } from "@/lib/utils";
import { extendRequestSchema } from "@/lib/validators";
import BloodRequest from "@/models/BloodRequest";

// POST /api/requests/:id/extend  { hours }
// Sets a new deadline (hours from now). An expired request becomes active again.
export async function POST(req: Request, { params }: { params: { id: string } }) {
  const g = await requireUser();
  if (!g.ok) return g.res;
  if (!mongoose.isValidObjectId(params.id)) {
    return NextResponse.json({ error: "Request not found" }, { status: 404 });
  }
  const parsed = extendRequestSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid deadline" }, { status: 400 });

  await connectDB();
  const request = await BloodRequest.findById(params.id);
  if (!request) return NextResponse.json({ error: "Request not found" }, { status: 404 });

  if (!sameId(request.requester, g.user.id) && g.user.role !== "admin") {
    return NextResponse.json({ error: "Only the requester can do this" }, { status: 403 });
  }
  if (!["open", "matched", "expired"].includes(request.status)) {
    return NextResponse.json({ error: "This request is closed and cannot be extended" }, { status: 409 });
  }

  const expiresAt = new Date(Date.now() + parsed.data.hours * 60 * 60 * 1000);
  const reopen = request.status === "expired";
  await BloodRequest.updateOne(
    { _id: request._id },
    {
      $set: {
        expiresAt,
        ...(reopen
          ? { status: request.acceptedDonors.length > 0 ? "matched" : "open", closedAt: null, closedReason: null, lastEscalatedAt: null }
          : {}),
      },
    }
  );

  return NextResponse.json({ ok: true, expiresAt });
}
