import mongoose, { Schema, InferSchemaType, Model } from "mongoose";

// A donation the donor reports themselves: given outside the platform (blood bank, Red Crescent, a relative's operation).
// It is NOT verified, so it never counts for reward points, the monthly dashboard or the yearly ranking.
// It only tells the system when the donor last gave blood, so the 90-day waiting period is respected.
const SelfReportedDonationSchema = new Schema(
  {
    donor: { type: Schema.Types.ObjectId, ref: "User", required: true },
    donatedAt: { type: Date, required: true },
    place: { type: String, trim: true, maxlength: 120 },
    note: { type: String, trim: true, maxlength: 300 },
  },
  { timestamps: true }
);

SelfReportedDonationSchema.index({ donor: 1, donatedAt: -1 });
SelfReportedDonationSchema.index({ donor: 1, donatedAt: 1 }, { unique: true });

export type SelfReportedDonationDoc = InferSchemaType<typeof SelfReportedDonationSchema>;
const SelfReportedDonation: Model<SelfReportedDonationDoc> =
  mongoose.models.SelfReportedDonation ||
  mongoose.model<SelfReportedDonationDoc>("SelfReportedDonation", SelfReportedDonationSchema);
export default SelfReportedDonation;
