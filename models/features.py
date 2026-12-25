"""The model inputs, built the same way for training and for scoring.

Anything unknown stays NaN. XGBoost learns what to do with a missing value, so
an unread field is never scored as if it were zero.
"""
import numpy as np
import pandas as pd

# +1: more of it can only raise the risk, -1: only lower it, 0: the data decides.
FEATURES = {
    "twitter": {
        "followers": -1,
        "following": 0,
        "post_count": 0,
        "verified": -1,
        "description_length": -1,
        "account_age_days": -1,
        "follower_following_ratio": -1,
        "username_length": 0,
        "digits_in_username": 1,
        "posts_per_day": 0,
        "follows_per_day": 1,
    },
    "meta": {
        "followers": -1,
        "following": 0,
        "post_count": -1,
        "has_profile_pic": -1,
        "has_bio": -1,
        "follower_following_ratio": -1,
        "username_digit_share": 1,
    },
}

RAW_COLUMNS = {
    "twitter": ["username", "followers", "following", "post_count", "verified", "description_length", "account_age_days"],
    "meta": ["username", "followers", "following", "post_count", "has_profile_pic", "bio_length"],
}


def build_features(raw: pd.DataFrame, platform: str) -> pd.DataFrame:
    """Turn raw account columns into the model's columns. Missing columns become NaN."""
    # The Instagram and Facebook sources give this share but not the username itself.
    known_share = raw.get("username_digit_share")
    raw = raw.reindex(columns=RAW_COLUMNS[platform])
    numbers = raw.drop(columns="username", errors="ignore").apply(pd.to_numeric, errors="coerce")
    # Negative counts and ages are how some sources write "unknown".
    x = numbers.astype(float).replace([np.inf, -np.inf], np.nan).where(lambda v: v >= 0)
    x["follower_following_ratio"] = x["followers"] / (x["following"] + 1)

    name = raw["username"].astype("string").str.strip().replace("", pd.NA)
    length = name.str.len().astype("Float64").to_numpy(float, na_value=np.nan)
    digits = name.str.count(r"\d").astype("Float64").to_numpy(float, na_value=np.nan)
    if platform == "twitter":
        x["username_length"] = length
        x["digits_in_username"] = digits
        x["follows_per_day"] = x["following"] / (x["account_age_days"] + 1)
        x["posts_per_day"] = x["post_count"] / (x["account_age_days"] + 1)
    else:
        x["username_digit_share"] = digits / length if known_share is None else known_share
        x["has_bio"] = (x["bio_length"] > 0).astype(float).where(x["bio_length"].notna())
    return x[list(FEATURES[platform])]
