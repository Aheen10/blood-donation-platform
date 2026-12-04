import { connectDB } from "@/lib/db";
import { DONATION_GAP_DAYS } from "@/lib/constants";
import { notifyInApp } from "@/lib/notifications";
import DonorProfile from "@/models/DonorProfile";
import User from "@/models/User";

const DAY_MS = 24 * 60 * 60 * 1000;
const BATCH = 500;

export interface ReminderSummary {
  checked: number;
  reminded: number;
}

interface ProfileLean {
  _id: unknown;
  user: unknown;
  bloodGroup: string;
  lastDonationDate?: Date | null;
  nextEligibleDate?: Date | null;
  lastReminderSentAt?: Date | null;
}

/**
 * The reminder agent. When a donor's 90-day waiting period is over, tell them once that they can
 * donate again. "Once" means once per waiting period: after the donor donates again and the next
 * period ends, a new reminder is allowed. Donors who paused availability, withdrew consent,
 * or are blocked or restricted are never contacted.
 */
export async function runReminders(): Promise<ReminderSummary> {
  await connectDB();
  const now = Date.now();

  const profiles = (await DonorProfile.find({
    isAvailable: true,
    consentToContact: true,
    lastDonationDate: { $ne: null },
  })
    .select("user bloodGroup lastDonationDate nextEligibleDate lastReminderSentAt")
    .limit(BATCH)
    .lean()) as unknown as ProfileLean[];

  // Who is eligible again, and has not been reminded for this waiting period yet?
  const due: { profile: ProfileLean; eligibleAt: Date }[] = [];
  for (const p of profiles) {
    const eligibleAt = p.nextEligibleDate
      ? new Date(p.nextEligibleDate)
      : new Date(new Date(p.lastDonationDate as Date).getTime() + DONATION_GAP_DAYS * DAY_MS);
    if (eligibleAt.getTime() > now) continue;
    if (p.lastReminderSentAt && new Date(p.lastReminderSentAt).getTime() >= eligibleAt.getTime()) continue;
    due.push({ profile: p, eligibleAt });
  }
  if (due.length === 0) return { checked: profiles.length, reminded: 0 };

  const bad = (await User.find({
    _id: { $in: due.map((d) => d.profile.user) },
    $or: [{ isBlocked: true }, { isRestricted: true }],
  })
    .select("_id")
    .lean()) as unknown as { _id: unknown }[];
  const badIds = new Set(bad.map((u) => String(u._id)));

  let reminded = 0;
  for (const { profile, eligibleAt } of due) {
    if (badIds.has(String(profile.user))) continue;

    // Claim the reminder first, so two agent runs at the same moment never send it twice
    const claim = await DonorProfile.updateOne(
      {
        _id: profile._id,
        $or: [{ lastReminderSentAt: null }, { lastReminderSentAt: { $lt: eligibleAt } }],
      },
      { $set: { lastReminderSentAt: new Date() } }
    );
    if (claim.modifiedCount === 0) continue;

    try {
      await notifyInApp({
        userId: String(profile.user),
        type: "eligibility_reminder",
        title: "You can donate blood again",
        message: `Your ${DONATION_GAP_DAYS}-day waiting period is over, so you are eligible to donate again. Open the Donate page to see who needs ${profile.bloodGroup} blood near you.`,
      });
      reminded++;
    } catch (err) {
      console.error("Reminder failed", err);
    }
  }

  return { checked: profiles.length, reminded };
}
