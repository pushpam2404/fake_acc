"""Build data/processed/{twitter,meta}_master.csv from data/raw.

    python feature_extractor/fetch_instagram.py
    python feature_extractor/build_tables.py

Each row keeps the `source` it came from, so training can hold a whole source back
and measure how the model does on accounts collected by somebody else. A column a
source doesn't have is left blank, not filled with 0.

Left out on purpose:
- nidhekshaa/twitter_profiles_*.csv: generated people with random-word bios.
- nidhekshaa/facebook_profiles_7000.csv: not real profiles either (typical account:
  over 90,000 followers and a 500-character bio, fake or not).
- imfad/LIMFADD.csv and nidhekshaa/facebook_profiles_dataset.csv: random numbers. Every
  LIMFADD bot has at most 48 followers, and the Facebook real accounts are spread evenly from 0 to 5,000.
- satish/*.csv: no new accounts. About 65% of its rows carry a genuinefake/ name, and the rest have no
  name and made-up numbers (0.24 lists, 354.26 posts). satish/*.xlsx is generated too.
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


# genuinefake is the E13 (real) and INT (fake) part of Cresci-2015, account for account. It doesn't say when each account was read, so both of its files share one date: just
# after the newest account in either. Never a date worked out per file, which would differ by label.
GENUINEFAKE_READ = "2013-05-01"


def _number(column: pd.Series) -> pd.Series:
    return pd.to_numeric(column, errors="coerce")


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


COUNTS = ["followers", "following", "post_count"]


def _without(table: pd.DataFrame, *others: pd.DataFrame) -> pd.DataFrame:
    """Drop accounts whose three counts all appear in another source: most are the same account."""
    known = pd.MultiIndex.from_frame(pd.concat(others)[COUNTS].astype(float))
    return table[~pd.MultiIndex.from_frame(table[COUNTS].astype(float)).isin(known)]


def build_meta() -> pd.DataFrame:
    kaggle = pd.read_csv(RAW / "nidhekshaa/Instagram.csv")
    kaggle = pd.DataFrame({
        # The first 576 rows are the original accounts. The rest are copies of them with small random changes.
        "source": ["kaggle" if row < 576 else "kaggle_copies" for row in range(len(kaggle))],
        "followers": kaggle["#followers"],
        "following": kaggle["#follows"],
        "post_count": kaggle["#posts"],
        "has_profile_pic": kaggle["profile pic"],
        "bio_length": kaggle["description length"],
        "username_digit_share": kaggle["nums/length username"],
        "is_fake": kaggle["fake"],
    }).drop_duplicates()

    instafake = pd.concat([pd.read_json(RAW / f"instagram_real/{kind}AccountData.json") for kind in ("fake", "real")])
    instafake = pd.DataFrame({
        "source": "instafake",
        "followers": instafake["userFollowerCount"],
        "following": instafake["userFollowingCount"],
        "post_count": instafake["userMediaCount"],
        "has_profile_pic": instafake["userHasProfilPic"],
        "bio_length": instafake["userBiographyLength"],
        "username_digit_share": instafake["usernameDigitCount"] / instafake["usernameLength"],
        "is_fake": instafake["isFake"],
    }).drop_duplicates()

    macerul = pd.read_csv(RAW / "instagram_real/ig_PD.csv").drop_duplicates()
    # Its has_pic column says 99% of real accounts have no picture, so it is left blank.
    macerul = pd.DataFrame({
        "source": "macerul",
        "followers": macerul["num_followers"],
        "following": macerul["num_followings"],
        "post_count": macerul["num_post"],
        "bio_length": macerul["bio_len"],
        "username_digit_share": macerul["username_digits"] / macerul["username_len"],
        "is_fake": macerul["isFake"],
    })
    return pd.concat([kaggle, _without(macerul, kaggle, instafake), _without(instafake, kaggle)], ignore_index=True)


if __name__ == "__main__":
    for name, table in (("twitter", build_twitter()), ("meta", build_meta())):
        table.to_csv(DATA / "processed" / f"{name}_master.csv", index=False)
        print(name, len(table))
        print(table.groupby("source")["is_fake"].agg(accounts="size", fake="mean").round(3).to_string())
