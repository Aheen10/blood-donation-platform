import { distanceKm } from "@/lib/matchingHelpers";
import { scoreShowUp, type ShowUpResult } from "@/lib/showUp";
import BloodRequest from "@/models/BloodRequest";
import DonationHistory from "@/models/DonationHistory";
import DonorProfile from "@/models/DonorProfile";

const LIVE_FRESH_MS = 5 * 60 * 1000;

export type ScoredDonor = ShowUpResult & { distanceKm: number | null };

interface RequestForScoring {
  _id: unknown;
  bloodGroup: string;
  urgency?: string;
  location?: { lat?: number | null; lng?: number | null } | null;
}

interface ProfileLean {
  user: unknown;
  bloodGroup: string;
  totalDonations?: number;
  shareLiveLocation?: boolean;
  location?: { lat?: number; lng?: number };
  liveLocation?: { updatedAt?: Date };
}

interface HistoryRequestLean {
  acceptedDonors?: unknown[];
  releasedDonors?: unknown[];
  noShowDonors?: unknown[];
}

/**
 * Scores a list of donors who accepted one request.
 * Returns a map donorId -> { percent, reasons }.
 * Past behaviour comes from the database: earlier accepts, confirmed donations and no-shows.
 */
export async function scoreDonorsForRequest(
  request: RequestForScoring,
  donorIds: string[]
): Promise<Map<string, ScoredDonor>> {
  const out = new Map<string, ScoredDonor>();
  if (donorIds.length === 0) return out;

  const profiles = (await DonorProfile.find({ user: { $in: donorIds } })
    .select("user bloodGroup totalDonations shareLiveLocation location liveLocation")
    .lean()) as unknown as ProfileLean[];
  const profileBy = new Map(profiles.map((p) => [String(p.user), p]));

  // Earlier requests (not this one) where each donor accepted, were released, or was marked no-show
  const past = (await BloodRequest.find({
    _id: { $ne: request._id },
    $or: [{ acceptedDonors: { $in: donorIds } }, { releasedDonors: { $in: donorIds } }],
  })
    .select("acceptedDonors releasedDonors noShowDonors")
    .lean()) as unknown as HistoryRequestLean[];

  const accepts = new Map<string, number>();
  const noShows = new Map<string, number>();
  for (const r of past) {
    const involved = new Set([...(r.acceptedDonors ?? []), ...(r.releasedDonors ?? [])].map(String));
    for (const id of donorIds) if (involved.has(id)) accepts.set(id, (accepts.get(id) ?? 0) + 1);
    for (const id of (r.noShowDonors ?? []).map(String)) noShows.set(id, (noShows.get(id) ?? 0) + 1);
  }

  const donated = await DonationHistory.find({ donor: { $in: donorIds }, request: { $ne: request._id } })
    .select("donor")
    .lean();
  const donations = new Map<string, number>();
  for (const h of donated) donations.set(String(h.donor), (donations.get(String(h.donor)) ?? 0) + 1);

  const now = Date.now();
  for (const id of donorIds) {
    const p = profileBy.get(id);
    const rLat = request.location?.lat;
    const rLng = request.location?.lng;
    const dLat = p?.location?.lat;
    const dLng = p?.location?.lng;
    // Unknown distance stays unknown; the scorer then uses an average distance instead of "very far"
    const dist = rLat != null && rLng != null && dLat != null && dLng != null ? distanceKm(rLat, rLng, dLat, dLng) : null;
    const liveAt = p?.liveLocation?.updatedAt ? new Date(p.liveLocation.updatedAt).getTime() : 0;

    const result = scoreShowUp({
        distanceKm: dist,
        exactGroup: p?.bloodGroup === request.bloodGroup,
        pastAccepts: accepts.get(id) ?? 0,
        pastDonations: donations.get(id) ?? 0,
        noShows: noShows.get(id) ?? 0,
        totalDonations: p?.totalDonations ?? 0,
        critical: request.urgency === "critical",
        liveNow: !!p?.shareLiveLocation && now - liveAt <= LIVE_FRESH_MS,
    });
    out.set(id, { ...result, distanceKm: dist === null ? null : Math.round(dist * 10) / 10 });
  }
  return out;
}
