import pandas as pd
import pytest

from feature_extractor import build_tables


def _account(tmp_path, file: str, label: int, **dates) -> float:
    row = {"screen_name": "a", "followers_count": 1, "friends_count": 1, "statuses_count": 1,
           "verified": "", "description": "", **dates}
    pd.DataFrame([row]).to_csv(tmp_path / file, index=False)
    return build_tables._twitter("genuinefake", file, label)["account_age_days"].iloc[0]


@pytest.mark.parametrize("dates, age", [
    ({"created_at": "2013-04-01"}, 30),
    ({"created_at": "2013-04-01", "crawled_at": "2014-04-01"}, 365),
])
def test_age_does_not_depend_on_the_label_file(tmp_path, monkeypatch, dates, age):
    monkeypatch.setattr(build_tables, "RAW", tmp_path)
    assert _account(tmp_path, "real.csv", 0, **dates) == _account(tmp_path, "fake.csv", 1, **dates) == age


def test_an_account_in_two_sources_is_kept_once():
    first = pd.DataFrame({"followers": [10, 20], "following": [1, 2], "post_count": [0, 5]})
    second = pd.DataFrame({"followers": [20.0, 20.0], "following": [2.0, 3.0], "post_count": [5.0, 5.0]})
    assert build_tables._without(second, first)["following"].tolist() == [3]
