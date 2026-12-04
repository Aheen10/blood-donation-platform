import model from "@/lib/showUpModel.json";

/**
 * Donor show-up probability: "this donor tapped 'I can donate'. How likely is it that they really come?"
 * A logistic regression trained offline by scripts/ml/train_showup_model.py. The trained numbers live in
 * showUpModel.json, so scoring here is only a few multiplications and a sigmoid. Free, instant, no API.
 *
 * Feature order and meaning must match the Python script.
 */
export interface ShowUpInput {
  distanceKm: number | null; // saved location to the hospital, null when unknown
  exactGroup: boolean; // donor's blood group equals the patient's
  pastAccepts: number; // earlier requests this donor accepted
  pastDonations: number; // of those, how many ended in a confirmed donation
  noShows: number; // times a requester marked "did not come"
  totalDonations: number; // all confirmed donations ever
  critical: boolean;
  liveNow: boolean; // sharing a live location right now
}

export interface ShowUpResult {
  /** 0 to 100 */
  percent: number;
  /** Short human-readable reasons, strongest first */
  reasons: string[];
}

function vectorize(x: ShowUpInput): number[] {
  const accepts = Math.min(x.pastAccepts, 20);
  const donations = Math.min(x.pastDonations, accepts);
  return [
    // Unknown distance is treated as an average donor's distance, not as "very far"
    x.distanceKm === null ? model.means[0] : Math.min(x.distanceKm, 50),
    x.exactGroup ? 1 : 0,
    accepts,
    (donations + 1) / (accepts + 2),
    Math.min(x.noShows, 5),
    Math.log1p(Math.min(x.totalDonations, 30)),
    x.critical ? 1 : 0,
    x.liveNow ? 1 : 0,
  ];
}

const sigmoid = (z: number) => 1 / (1 + Math.exp(-z));

// How to describe a feature when it pushes the score up or down
const WORDS: { up: string; down: string }[] = [
  { up: "lives close to the hospital", down: "lives far from the hospital" },
  { up: "exact blood group match", down: "compatible, not exact, group" },
  { up: "has helped before", down: "has little history" },
  { up: "usually shows up after accepting", down: "often did not follow through" },
  { up: "no missed visits", down: "missed a visit before" },
  { up: "experienced donor", down: "new donor" },
  { up: "critical request", down: "not a critical request" },
  { up: "is online near the hospital now", down: "not sharing a live location" },
];

export function scoreShowUp(input: ShowUpInput): ShowUpResult {
  const x = vectorize(input);
  const w = model.weights;
  let z = model.bias;
  for (let i = 0; i < w.length; i++) z += w[i] * x[i];
  // Never show 0% or 100%: an estimate from a few features is not that certain
  const percent = Math.min(95, Math.max(5, Math.round(sigmoid(z) * 100)));

  // Explain: how far each feature pushes this donor away from the average donor
  const effects = w.map((wi, i) => ({ i, effect: wi * (x[i] - model.means[i]) }));
  effects.sort((a, b) => Math.abs(b.effect) - Math.abs(a.effect));
  // Only say something about behaviour when there is real history to talk about
  const hasHistory = input.pastAccepts >= 2;
  const reasons = effects
    .filter((e) => Math.abs(e.effect) >= 0.15)
    .filter((e) => (e.i === 3 ? hasHistory : true)) // "show rate" reason needs at least 2 past accepts
    .filter((e) => (e.i === 2 ? false : true)) // "few past accepts" alone is not worth showing
    .filter((e) => (e.i === 5 ? input.totalDonations > 0 || e.effect > 0 : true))
    .slice(0, 2)
    .map((e) => (e.effect > 0 ? WORDS[e.i].up : WORDS[e.i].down));

  return { percent, reasons };
}

export const SHOW_UP_MODEL_INFO = {
  trainedOn: model.trainedOn as string,
  metrics: model.metrics,
};
