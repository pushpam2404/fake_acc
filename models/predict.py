"""Score one account and explain the score in plain sentences.

The model's raw output is calibrated on sources it never trained on (see train.py),
so for X the risk reads as "about this many in 100 such accounts were fake". For Instagram
and Facebook it is set lower than that, to keep false alarms on real accounts rare. The reasons
come from SHAP values, which XGBoost computes itself.
"""
import json
from pathlib import Path

import numpy as np
import pandas as pd
import xgboost as xgb

from models.features import FEATURES, build_features

SAVED = Path(__file__).parent / "saved"
CALIBRATION = json.loads((SAVED / "calibration.json").read_text())
MODELS = {platform: xgb.Booster(model_file=SAVED / f"{platform}.json") for platform in FEATURES}

FAKE_FROM = 70.0
REAL_BELOW = 30.0
# Under these, real and fake accounts look much alike: most quiet real ones land in the middle too.
QUIET_FOLLOWERS = 200
QUIET_POSTS = {"twitter": 200, "meta": 20}
TOO_LITTLE = "This account has little activity, so its numbers can't settle it. Many quiet real accounts land here too."
# Smaller pushes than this barely move the score, so they aren't worth a sentence.
WORTH_SAYING = 0.05


def classify(risk_score: float) -> str:
    if risk_score >= FAKE_FROM:
        return "FAKE"
    return "REAL" if risk_score < REAL_BELOW else "SUSPICIOUS"


def confidence(risk_score: float, platform: str) -> float:
    """The chance the account is on the side of 50 the score puts it.

    The Instagram and Facebook risk is lowered on purpose, so that is undone first."""
    fake, real = risk_score * np.exp(CALIBRATION[platform]["lowered"]), 100 - risk_score
    return round(float(min((fake if risk_score >= 50 else real) / (fake + real), 0.99)), 4)


def resolve_platform(features: dict, platform: str = "auto") -> str:
    if platform.lower() != "auto":
        return platform.lower()
    return "meta" if "has_profile_pic" in features or "bio_length" in features else "twitter"


def _count(n: float, noun: str) -> str:
    return f"{int(n):,} {noun}" + ("" if n == 1 else "s")


def _against(name: str, v: float, x: pd.Series) -> str:
    if name == "followers":
        if v == 0:
            return "It has no followers."
        return f"It has only {_count(v, 'follower')}." if v < 100 else f"Its follower count ({int(v):,}) is unusual."
    if name == "following":
        if v > 1500:
            return f"It follows {int(v):,} accounts. Fake accounts often follow many to get followed back."
        return f"It follows {_count(v, 'account')}, which is unusual next to its other numbers."
    if name == "follower_following_ratio":
        if v < 0.5:
            return f"It has very few followers for how many it follows (ratio {v:.2f}). Many fake accounts look like this."
        return f"Its balance of followers and follows (ratio {v:.2f}) is unusual."
    if name == "post_count":
        if v == 0:
            return "It has 0 posts in total, yet it follows other accounts."
        if v < 50:
            return f"It has only {_count(v, 'post')} in total."
        return f"It has {int(v):,} posts in total, which is unusual next to its other numbers."
    if name == "posts_per_day":
        if v > 50:
            return f"It posts {v:,.0f} times a day, more than a person would write by hand."
        if v < 0.1:
            return "It posts less than 0.1 times a day. Some fake accounts sit quiet like this."
        return f"It posts {v:.1f} times a day, which is unusual next to its other numbers."
    if name == "account_age_days":
        if v <= 90:
            return f"The account is only {int(v)} days old. Many fake accounts are new."
        return f"The account is {int(v):,} days old, newer than most real ones in the training data."
    if name == "digits_in_username":
        return f"The username has {_count(v, 'digit')}. Many fake accounts get numbers added automatically."
    if name == "username_digit_share":
        return f"Digits make up {v:.0%} of the username. Many fake accounts get numbers added automatically."
    if name == "follows_per_day":
        return f"It follows about {_count(max(v, 1), 'new account')} every day. Few people keep that up."
    if name == "username_length":
        return f"The username length ({int(v)} characters) is unusual."
    if name == "verified":
        return "It is an unverified account, which counts against it a little."
    if name == "has_profile_pic":
        return "It has no profile picture. Many fake accounts never add one."
    if name == "has_bio" or v == 0:
        return "The bio is empty. Many fake accounts skip it."
    return f"The bio is short ({int(v)} characters)."


def _in_favour(name: str, v: float, x: pd.Series) -> str:
    if name == "followers":
        return f"It has {_count(v, 'follower')}, an audience real accounts build over time."
    if name == "following":
        return f"It follows {_count(v, 'account')}, a normal number for real people."
    if name == "follower_following_ratio":
        if v >= 5:
            return f"It has far more followers ({int(x['followers']):,}) than it follows ({int(x['following']):,}), as popular real accounts do."
        return f"Its followers and follows are balanced (ratio {v:.2f}), as with most real people."
    if name == "post_count":
        return f"It has {_count(v, 'post')} in total, a normal amount for real accounts."
    if name == "posts_per_day":
        return f"It posts {v:.1f} times a day, a normal pace for real people."
    if name == "account_age_days":
        return f"The account is {int(v):,} days old, the kind of history real accounts have."
    if name == "digits_in_username":
        return f"The username has {'no digits' if v == 0 else _count(v, 'digit')}, which is normal for real people."
    if name == "username_digit_share":
        return "The username has few or no digits, which is normal for real people."
    if name == "follows_per_day":
        return "It follows new accounts slowly, as real accounts do."
    if name == "username_length":
        return f"The username is {int(v)} characters long, a normal length for real people."
    if name == "verified":
        return "It is a verified account, a strong sign of a real account." if v else "Being an unverified account is normal for real people."
    if name == "has_profile_pic":
        return "It has a profile picture, as real accounts usually do."
    if name == "has_bio":
        return "The bio is filled in, as real people often do."
    return f"The bio is filled in ({int(v)} characters), as real people often do."


def _reasons(x: pd.Series, pushes: np.ndarray, verdict: str) -> list[str]:
    """The strongest known inputs behind the verdict, strongest first."""
    against = verdict != "REAL"
    signed = pd.Series(pushes if against else -pushes, index=x.index)[x.notna()].sort_values(ascending=False)
    # A push can go against what the input plainly says (a picture counting against); no sentence fits that.
    odd = {"verified": 1, "has_profile_pic": 1, "has_bio": 1, "digits_in_username": 0, "username_digit_share": 0} if against else \
          {"has_profile_pic": 0, "has_bio": 0, "description_length": 0}
    signed = signed.drop([name for name, value in odd.items() if name in signed and x[name] == value])
    # The same goes for a slow follower counting against, and a name full of digits counting for.
    if against and x.get("follows_per_day", 1) < 1:
        signed = signed.drop("follows_per_day", errors="ignore")
    if not against and x.get("username_digit_share", 0) > 0.2:
        signed = signed.drop("username_digit_share", errors="ignore")
    say = _against if against else _in_favour
    top = signed[signed > WORTH_SAYING].head(4 if against else 3)
    if top.empty:
        return ["Several numbers together look unusual."] if against else ["Overall, the numbers look like a real account's."]
    return [say(name, x[name], x) for name in top.index]


def predict(features: dict, platform: str = "auto") -> dict:
    """Leave out anything you don't know: missing and None both mean unknown, 0 means zero."""
    platform = resolve_platform(features, platform)
    if platform not in MODELS:
        return {"error": f"There is no model for '{platform}'."}

    x = build_features(pd.DataFrame([features]), platform)
    matrix = xgb.DMatrix(x)
    pushes = MODELS[platform].predict(matrix, pred_contribs=True)[0]
    fit = CALIBRATION[platform]
    # The pushes and the bias in the last column add up to the model's raw output.
    risk_score = round(float(100 / (1 + np.exp(-(fit["slope"] * pushes.sum() + fit["intercept"])))), 2)
    verdict = classify(risk_score)
    account = x.iloc[0]
    reasons = _reasons(account, pushes[:-1], verdict)
    if verdict == "SUSPICIOUS" and account["followers"] < QUIET_FOLLOWERS and account["post_count"] < QUIET_POSTS[platform]:
        reasons.insert(0, TOO_LITTLE)
    return {
        "platform": platform,
        "risk_score": risk_score,
        "classification": verdict,
        "confidence": confidence(risk_score, platform),
        "reasons": reasons,
    }
