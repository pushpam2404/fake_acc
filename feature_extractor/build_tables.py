"""Build data/processed/{twitter,meta}_master.csv from data/raw.

    python feature_extractor/build_tables.py

Each row keeps the `source` it came from, so training can hold a whole source back
and measure how the model does on accounts collected by somebody else. A column a
source doesn't have is left blank, not filled with 0.

Left out on purpose:
- nidhekshaa/twitter_profiles_*.csv: generated people with random-word bios.
- nidhekshaa/facebook_profiles_7000.csv: not real profiles either (typical account:
  over 90,000 followers and a 500-character bio, fake or not).
- satish/: its columns are shifted, and nearly every account in it is in genuinefake/ too.
"""
from pathlib import Path

import pandas as pd

DATA = Path(__file__).resolve().parents[1] / "data"
RAW = DATA / "raw"

TWITTER_SOURCES = [
    ("cresci2017", "cresci2017/genuine_users.csv", 0),
    ("cresci2017", "cresci2017/spam_user.csv", 1),
    ("genuinefake", "genuinefake/users.csv", 0),
    ("genuinefake", "genuinefake/fusers.csv", 1),
    ("humanbots", "twitter_humanbots/twitter_human_bots_dataset.csv", None),
]


# genuinefake doesn't say when each account was read, so both of its files share one date: just
# after the newest account in either. Never a date worked out per file, which would differ by label.
GENUINEFAKE_READ = "2013-05-01"


def _number(column: pd.Series) -> pd.Series:
    return pd.to_numeric(column, errors="coerce")


def _yes_no(column: pd.Series) -> pd.Series:
    return column.astype(str).str.strip().str.lower().map({"yes": 1, "y": 1, "no": 0, "n": 0})


def _twitter(source: str, path: str, label: int | None) -> pd.DataFrame:
    raw = pd.read_csv(RAW / path)
    if "account_age_days" in raw:
        age = _number(raw["account_age_days"])
    else:
        # Age on the day the counts were read, as when the app scores a live profile. cresci2017
        # records that day for every account (2014 for spam, 2015 for genuine).
        date = lambda c: pd.to_datetime(raw[c], format="mixed", errors="coerce", utc=True)
        read_on = date("crawled_at") if "crawled_at" in raw else pd.Timestamp(GENUINEFAKE_READ, tz="UTC")
        age = (read_on - date("created_at")).dt.days
    return pd.DataFrame({
        "source": source,
        "username": raw["screen_name"],
        "followers": _number(raw["followers_count"]),
        "following": _number(raw["friends_count"]),
        "post_count": _number(raw["statuses_count"]),
        "verified": raw["verified"].astype(str).str.lower().isin(["true", "1", "1.0"]).astype(int),
        "description_length": raw["description"].fillna("").astype(str).str.len(),
        "account_age_days": age,
        "is_fake": label if label is not None else (raw["account_type"] == "bot").astype(int),
    })


def build_twitter() -> pd.DataFrame:
    table = pd.concat([_twitter(*s) for s in TWITTER_SOURCES], ignore_index=True)
    return table.dropna(subset=["username"]).drop_duplicates("username")


def build_meta() -> pd.DataFrame:
    limfadd = pd.read_csv(RAW / "imfad/LIMFADD.csv")
    instagram = pd.read_csv(RAW / "nidhekshaa/Instagram.csv")
    facebook = pd.read_csv(RAW / "nidhekshaa/facebook_profiles_dataset.csv")
    table = pd.concat([
        pd.DataFrame({
            "source": "limfadd",
            "followers": _number(limfadd["Followers"]),
            "following": _number(limfadd["Following"]),
            "post_count": _number(limfadd["Posts"]),
            "has_profile_pic": _yes_no(limfadd["Profile Picture"]),
            # This source only says whether there is a bio, so 1 stands for "has one".
            "bio_length": _yes_no(limfadd["Bio"]),
            "is_fake": (limfadd["Labels"] != "Real").astype(int),
        }),
        pd.DataFrame({
            "source": "instagram",
            "followers": instagram["#followers"],
            "following": instagram["#follows"],
            "post_count": instagram["#posts"],
            "has_profile_pic": instagram["profile pic"],
            "bio_length": instagram["description length"],
            "username_digit_share": instagram["nums/length username"],
            "is_fake": instagram["fake"],
        }),
        pd.DataFrame({
            "source": "facebook",
            "followers": facebook["followers_count"],
            "following": facebook["following_count"],
            "post_count": facebook["posts_count"],
            "has_profile_pic": facebook["profile_pic"],
            "bio_length": facebook["bio_length"],
            "username_digit_share": facebook["username_digit_ratio"],
            "is_fake": facebook["is_fake"],
        }),
    ], ignore_index=True)
    return table.drop_duplicates()


if __name__ == "__main__":
    for name, table in (("twitter", build_twitter()), ("meta", build_meta())):
        table.to_csv(DATA / "processed" / f"{name}_master.csv", index=False)
        print(name, len(table))
        print(table.groupby("source")["is_fake"].agg(accounts="size", fake="mean").round(3).to_string())
