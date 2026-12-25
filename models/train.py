"""Train both models and measure them on sources they never saw.

    python models/train.py

A random split flatters these models: rows from one dataset look alike, so the test
rows are half familiar. Here each source is held back in turn and scored by a model
trained on the others. Those held-out scores also calibrate the final model, so a
risk of 70 means roughly 7 in 10 such accounts were fake.
"""
import json
import sys
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score
from sklearn.model_selection import train_test_split
from xgboost import XGBClassifier

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from models.features import FEATURES, build_features  # noqa: E402

SAVED = ROOT / "models" / "saved"
MAX_DEPTH = {"twitter": 6, "meta": 4}
# A scanned page or a half-filled form rarely shows everything, so training often hides these.
HIDEABLE = [
    ["post_count", "posts_per_day"],
    ["account_age_days", "posts_per_day", "follows_per_day"],
    ["verified"],
    ["description_length"],
    ["has_bio"],
    ["has_profile_pic"],
    ["username_length", "digits_in_username"],
    ["username_digit_share"],
]
HIDE_SHARE = 0.3


def _fit(x: pd.DataFrame, y: pd.Series, source: pd.Series, platform: str) -> XGBClassifier:
    rng = np.random.default_rng(42)
    x = x.copy()
    for group in HIDEABLE:
        columns = [c for c in group if c in x]
        if columns:
            x.loc[rng.random(len(x)) < HIDE_SHARE, columns] = np.nan
    model = XGBClassifier(
        n_estimators=250, max_depth=MAX_DEPTH[platform], learning_rate=0.05, min_child_weight=5,
        subsample=0.8, colsample_bytree=0.7, reg_lambda=5, random_state=42, n_jobs=4,
        monotone_constraints=tuple(FEATURES[platform].values()),
    )
    # Fakes and real accounts weigh the same within each source. Otherwise a column that only some
    # sources have would teach the model that leaving it blank is itself a sign.
    share = y.groupby([source, y]).transform("size") / y.groupby(source).transform("size")
    return model.fit(x, y, sample_weight=0.5 / share)


def _margin(model: XGBClassifier, x: pd.DataFrame) -> np.ndarray:
    return model.predict(x, output_margin=True)


def _calibrate(margin: np.ndarray, y: pd.Series, source: pd.Series) -> LogisticRegression:
    """Every source counts the same, however many accounts it has."""
    weight = 1 / source.groupby(source).transform("size")
    # The weights sum to len(y), so the default regularisation stays negligible.
    return LogisticRegression().fit(margin.reshape(-1, 1), y, sample_weight=weight * len(y) / source.nunique())


def _scores(y: pd.Series, risk: np.ndarray) -> dict:
    fake, real = risk > 0.7, risk < 0.3
    return {
        "accounts": len(y),
        "auc": round(float(roc_auc_score(y, risk)), 3),
        "accuracy": round(float(((risk > 0.5) == y).mean()), 3),
        "called_fake": round(float(fake.mean()), 3),
        "right_when_fake": round(float(y[fake].mean()), 3) if fake.any() else None,
        "called_real": round(float(real.mean()), 3),
        "right_when_real": round(float(1 - y[real].mean()), 3) if real.any() else None,
    }


def train(platform: str) -> dict:
    table = pd.read_csv(ROOT / "data" / "processed" / f"{platform}_master.csv")
    x, y, source = build_features(table, platform), table["is_fake"], table["source"]

    margin = np.zeros(len(table))
    for name in source.unique():
        held = source == name
        margin[held] = _margin(_fit(x[~held], y[~held], source[~held], platform), x[held])

    unseen = {}
    for name in source.unique():
        held = source == name
        # Calibrated on the other sources only, so this one stays unseen here too.
        calibrator = _calibrate(margin[~held], y[~held], source[~held])
        unseen[name] = _scores(y[held], calibrator.predict_proba(margin[held].reshape(-1, 1))[:, 1])

    calibrator = _calibrate(margin, y, source)
    a, b = train_test_split(table.index, test_size=0.2, random_state=42, stratify=y)
    split = _margin(_fit(x.loc[a], y[a], source[a], platform), x.loc[b])

    model = _fit(x, y, source, platform)
    model.save_model(SAVED / f"{platform}.json")
    return {
        "slope": float(calibrator.coef_[0, 0]),
        "intercept": float(calibrator.intercept_[0]),
        "random_split": _scores(y[b], calibrator.predict_proba(split.reshape(-1, 1))[:, 1]),
        "unseen_source": unseen,
    }


if __name__ == "__main__":
    report = {platform: train(platform) for platform in FEATURES}
    (SAVED / "calibration.json").write_text(json.dumps(report, indent=2) + "\n")
    print(json.dumps(report, indent=2))
