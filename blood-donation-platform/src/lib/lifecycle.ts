import { connectDB } from "@/lib/db";
import { LEGACY_EXPIRY_HOURS } from "@/lib/constants";
import { notifyInApp } from "@/lib/notifications";
import BloodRequest from "@/models/BloodRequest";
import Notification from "@/models/Notification";

const HOUR_MS = 60 * 60 * 1000;

/** True when enough donors have accepted to cover the units needed. */
export function isCovered(r: { unitsNeeded?: number | null; acceptedDonors?: unknown[] | null }): boolean {
  return (r.acceptedDonors?.length ?? 0) >= (r.unitsNeeded ?? 1);
}

/**
 * Remove the unread "blood needed" notifications of a request from every donor who is not
 * one of the helpers. Used when a request is covered, closed or expired, so nobody is
 * asked to help a request that no longer needs them.
 */
export async function retireMatchNotifications(requestId: string, keepUserIds: string[] = []): Promise<void> {
  await Notification.deleteMany({
    request: requestId,
    type: "match_request",
    isRead: false,
    user: { $nin: keepUserIds },
  });
}

interface OverdueLean {
  _id: unknown;
  requester: unknown;
  acceptedDonors?: unknown[];
  bloodGroup: string;
  hospitalName: string;
}

/**
 * Lazy expiry. Marks every open/matched request whose deadline has passed as "expired",
 * notifies the requester and the donors who had accepted, and retires the other donors' alerts.
 * Called before listing, matching and accepting, and by the escalation agent.
 * Requests created before deadlines existed expire LEGACY_EXPIRY_HOURS after creation.
 */
export async function expireOverdueRequests(): Promise<number> {
  await connectDB();
  const now = new Date();
  const legacyCutoff = new Date(now.getTime() - LEGACY_EXPIRY_HOURS * HOUR_MS);

  const overdue = (await BloodRequest.find({
    status: { $in: ["open", "matched"] },
    $or: [{ expiresAt: { $lt: now } }, { expiresAt: null, createdAt: { $lt: legacyCutoff } }],
  })
    .select("requester acceptedDonors bloodGroup hospitalName")
    .limit(200)
    .lean()) as unknown as OverdueLean[];

  let count = 0;
  for (const r of overdue) {
    // The status filter makes this safe if two requests run it at the same moment
    const res = await BloodRequest.updateOne(
      { _id: r._id, status: { $in: ["open", "matched"] } },
      { $set: { status: "expired", closedAt: now, closedReason: "expired" } }
    );
    if (res.modifiedCount === 0) continue;
    count++;

    const id = String(r._id);
    const accepted = (r.acceptedDonors ?? []).map(String);
    try {
      await notifyInApp({
        userId: String(r.requester),
        type: "request_expired",
        title: "Your blood request expired",
        message: `Your ${r.bloodGroup} request at ${r.hospitalName} passed its deadline. If you still need blood, extend the deadline from the request page.`,
        requestId: id,
      });
      for (const donorId of accepted) {
        await notifyInApp({
          userId: donorId,
          type: "request_expired",
          title: "Request expired",
          message: `The ${r.bloodGroup} request at ${r.hospitalName} has expired. Thank you for offering to help.`,
          requestId: id,
        });
      }
      await retireMatchNotifications(id, accepted);
    } catch (err) {
      console.error("Expiry notifications failed", err);
    }
  }
  return count;
}
