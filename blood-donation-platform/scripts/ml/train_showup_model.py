"""
Donor show-up probability model for BloodConnect.

Question the model answers:
    "This donor tapped 'I can donate'. How likely is it that they really come and donate?"

Model: logistic regression (scikit-learn, free). After training, the weights are folded back
into plain numbers and written to src/lib/showUpModel.json, so the Next.js app only needs
a few multiplications at run time. No Python server and no paid service is needed.

Run (from the project folder):
    pip install numpy pandas scikit-learn
    python scripts/ml/train_showup_model.py                      # train on synthetic data
    python scripts/ml/train_showup_model.py --csv real_data.csv  # train on real exported data

IMPORTANT, about the data:
  * The first version is trained on SYNTHETIC data. The platform does not yet have enough real
    accept -> donated outcomes (a capstone demo has only a handful), so the generator below encodes
    our ASSUMPTIONS about what makes a donor more likely to come. The model therefore reproduces
    those assumptions; it does NOT prove them. Say this clearly in the report and the viva.
  * As real outcomes accumulate, export them to a CSV with the columns in FEATURES plus `showed_up`
    (1 = the requester confirmed the donation, 0 = released as no-show or never confirmed) and
    re-run with --csv. Nothing else in the app has to change.
"""
import argparse
import json
import pathlib

import numpy as np
import pandas as pd
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, brier_score_loss, roc_auc_score
from sklearn.model_selection import train_test_split
from sklearn.preprocessing import StandardScaler

# Same order and same meaning as src/lib/showUp.ts
FEATURES = [
    "distance_km",      # donor's saved location to the hospital, capped at 50
    "exact_group",      # 1 if donor's group equals the patient's group
    "past_accepts",     # earlier requests this donor accepted, capped at 20
    "show_rate",        # (past donations + 1) / (past accepts + 2), 0.5 for a new donor
    "no_shows",         # times a requester marked "did not come", capped at 5
    "log_donations",    # ln(1 + total confirmed donations), donations capped at 30
    "critical",         # 1 if the request is critical
    "live_now",         # 1 if the donor shares a live location right now
]

OUT_JSON = pathlib.Path(__file__).resolve().parents[2] / "src" / "lib" / "showUpModel.json"


def synthetic(n: int, seed: int) -> pd.DataFrame:
    """Assumption-driven data: each row is one donor who accepted one request."""
    rng = np.random.default_rng(seed)
    distance = np.minimum(rng.gamma(2.0, 4.0, n), 50)
    exact = rng.binomial(1, 0.6, n)
    accepts = np.minimum(rng.poisson(2.0, n), 20)
    true_rate = rng.beta(6, 2, n)  # each donor's underlying reliability
    past_donations = rng.binomial(accepts, true_rate)
    show_rate = (past_donations + 1) / (accepts + 2)
    no_shows = np.minimum(rng.binomial(accepts, 1 - true_rate) // 2, 5)
    total_donations = np.minimum(past_donations + rng.poisson(1.0, n), 30)
    log_don = np.log1p(total_donations)
    critical = rng.binomial(1, 0.3, n)
    live = rng.binomial(1, 0.25, n)

    # Assumed relationship (the "ground truth" of the simulation)
    logit = (
        0.9
        - 0.09 * distance
        + 0.25 * exact
        + 2.2 * (show_rate - 0.5)
        - 0.55 * no_shows
        + 0.15 * log_don
        + 0.35 * critical
        + 0.45 * live
        + rng.normal(0, 0.5, n)  # everything we cannot observe: traffic, mood, family news
    )
    showed = rng.binomial(1, 1 / (1 + np.exp(-logit)))
    df = pd.DataFrame(
        {
            "distance_km": distance,
            "exact_group": exact,
            "past_accepts": accepts,
            "show_rate": show_rate,
            "no_shows": no_shows,
            "log_donations": log_don,
            "critical": critical,
            "live_now": live,
            "showed_up": showed,
        }
    )
    return df


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--csv", help="real data CSV (columns = FEATURES + showed_up)")
    ap.add_argument("--n", type=int, default=6000, help="synthetic rows")
    ap.add_argument("--seed", type=int, default=42)
    args = ap.parse_args()

    if args.csv:
        df = pd.read_csv(args.csv)
        source = f"real data ({len(df)} rows) from {args.csv}"
    else:
        df = synthetic(args.n, args.seed)
        source = f"synthetic data ({len(df)} rows, seed {args.seed}); encodes assumptions, not measurements"

    X = df[FEATURES].to_numpy(dtype=float)
    y = df["showed_up"].to_numpy(dtype=int)
    X_tr, X_te, y_tr, y_te = train_test_split(X, y, test_size=0.25, random_state=args.seed, stratify=y)

    scaler = StandardScaler().fit(X_tr)
    clf = LogisticRegression(C=1.0, max_iter=1000).fit(scaler.transform(X_tr), y_tr)

    p = clf.predict_proba(scaler.transform(X_te))[:, 1]
    metrics = {
        "auc": round(float(roc_auc_score(y_te, p)), 3),
        "accuracy": round(float(accuracy_score(y_te, p >= 0.5)), 3),
        "brier": round(float(brier_score_loss(y_te, p)), 3),
        "base_rate_test": round(float(y_te.mean()), 3),
    }

    # Fold the scaler into the weights so the app can use raw feature values:
    #   z = sum(w_i * (x_i - mean_i) / scale_i) + b  ==  sum(w_raw_i * x_i) + b_raw
    w = clf.coef_[0]
    w_raw = w / scaler.scale_
    b_raw = float(clf.intercept_[0] - np.sum(w * scaler.mean_ / scaler.scale_))

    model = {
        "name": "BloodConnect donor show-up (logistic regression)",
        "features": FEATURES,
        "weights": [round(float(v), 6) for v in w_raw],
        "bias": round(b_raw, 6),
        "means": [round(float(v), 6) for v in scaler.mean_],  # used only to explain a score
        "trainedOn": source,
        "metrics": metrics,
    }
    OUT_JSON.write_text(json.dumps(model, indent=2) + "\n", encoding="utf-8")

    print("Trained on:", source)
    print("Held-out metrics:", metrics)
    print("Weights per feature (raw units):")
    for f, v in zip(FEATURES, model["weights"]):
        print(f"  {f:15s} {v:+.4f}")
    print("bias", model["bias"])
    print("Wrote", OUT_JSON)


if __name__ == "__main__":
    main()
