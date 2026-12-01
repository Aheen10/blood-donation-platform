import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { notifyInApp } from "@/lib/notifications";
import User from "@/models/User";
import DonorProfile from "@/models/DonorProfile";

export const dynamic = "force-dynamic";

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// GET /api/admin/users?q=text&filter=all|donors|blocked|restricted|admins
export async function GET(req: Request) {
  const g = await requireUser({ roles: ["admin"], allowRestricted: true });
  if (!g.ok) return g.res;
  await connectDB();

  const url = new URL(req.url);
  const q = (url.searchParams.get("q") ?? "").trim();
  const filterName = url.searchParams.get("filter") ?? "all";

  const filter: Record<string, unknown> = {};
  if (q) {
    const rx = new RegExp(escapeRegex(q), "i");
    filter.$or = [{ name: rx }, { email: rx }, { phone: rx }];
  }
  if (filterName === "blocked") filter.isBlocked = true;
  if (filterName === "restricted") filter.isRestricted = true;
  if (filterName === "admins") filter.role = "admin";
  if (filterName === "donors") {
    const ids = await DonorProfile.find().distinct("user");
    filter._id = { $in: ids };
  }

  const users = await User.find(filter)
    .select("name email phone role isBlocked isRestricted moderationReason createdAt")
    .sort({ createdAt: -1 })
    .limit(100)
    .lean();

  const profiles = await DonorProfile.find({ user: { $in: users.map((u) => u._id) } })
    .select("user bloodGroup city isAvailable")
    .lean();
  const byUser = new Map(profiles.map((p) => [String(p.user), p]));

  return NextResponse.json({
    users: users.map((u) => {
      const p = byUser.get(String(u._id));
      return {
        id: String(u._id),
        name: u.name,
        email: u.email,
        phone: u.phone ?? null,
        role: u.role,
        isBlocked: !!u.isBlocked,
        isRestricted: !!u.isRestricted,
        moderationReason: u.moderationReason ?? null,
        createdAt: u.createdAt,
        donor: p ? { bloodGroup: p.bloodGroup, city: p.city, isAvailable: p.isAvailable } : null,
      };
    }),
  });
}

const actionSchema = z.object({
  userId: z.string().min(1),
  action: z.enum(["block", "unblock", "restrict", "unrestrict"]),
  reason: z.string().trim().max(300).optional(),
});

// PATCH /api/admin/users  { userId, action, reason? }
export async function PATCH(req: Request) {
  const g = await requireUser({ roles: ["admin"] });
  if (!g.ok) return g.res;

  const parsed = actionSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success || !mongoose.isValidObjectId(parsed.data.userId)) {
    return NextResponse.json({ error: "Invalid input" }, { status: 400 });
  }
  const { userId, action, reason } = parsed.data;

  if (userId === g.user.id) {
    return NextResponse.json({ error: "You cannot change your own account" }, { status: 400 });
  }

  await connectDB();
  const target = await User.findById(userId);
  if (!target) return NextResponse.json({ error: "User not found" }, { status: 404 });
  if (target.role === "admin") {
    return NextResponse.json({ error: "Admin accounts cannot be blocked or restricted" }, { status: 400 });
  }

  const now = new Date();
  if (action === "block") {
    target.isBlocked = true;
    target.isRestricted = false;
    target.moderationReason = reason || "Blocked by an admin";
    target.moderatedAt = now;
  } else if (action === "restrict") {
    target.isRestricted = true;
    target.moderationReason = reason || "Restricted by an admin";
    target.moderatedAt = now;
  } else if (action === "unblock") {
    target.isBlocked = false;
    target.isRestricted = false;
    target.moderationReason = undefined;
    target.moderatedAt = now;
  } else {
    target.isRestricted = false;
    target.moderationReason = undefined;
    target.moderatedAt = now;
  }
  await target.save();

  if (action !== "block") {
    try {
      await notifyInApp({
        userId,
        type: "account_action",
        title:
          action === "restrict" ? "Your account was restricted" : action === "unblock" ? "Your account was restored" : "Your restriction was removed",
        message:
          action === "restrict"
            ? `An admin restricted your account${reason ? `: ${reason}` : "."} You can still view the site but cannot take actions.`
            : "An admin restored your account. You can use the platform normally again.",
      });
    } catch (err) {
      console.error("Account notification failed", err);
    }
  }

  return NextResponse.json({ ok: true });
}
