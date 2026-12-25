"""What the detector should say about plain cases, and what it must not say when it knows nothing."""
import pytest
from fastapi.testclient import TestClient

from backend import main
from backend.content_analyser import analyze_multimodal_content
from backend.facebook_scraper import read_meta_tags as read_facebook_tags, read_visible_counts
from backend.instagram_scraper import read_meta_tags
from backend.scoring import add_content_risk
from backend.scraper_base import blank_profile, parse_count
from models.predict import predict

client = TestClient(main.app)

SPAM = {"platform": "twitter", "username": "bot987654321", "followers": 12, "following": 4500, "post_count": 5000,
        "verified": 0, "description_length": 0, "account_age_days": 2}
NEW_PERSON = {"platform": "twitter", "username": "asha_k", "followers": 40, "following": 90, "post_count": 15,
              "verified": 0, "description_length": 30, "account_age_days": 60}
MUSICIAN = {"platform": "meta", "followers": 863_000, "following": 104, "post_count": 1116, "has_profile_pic": 1, "bio_length": 45}


@pytest.mark.parametrize("account, verdict", [(SPAM, "FAKE"), (NEW_PERSON, "REAL"), (MUSICIAN, "REAL")])
def test_plain_cases(account, verdict):
    assert client.post("/analyze", json=account).json()["classification"] == verdict


def test_unknown_is_not_zero():
    counts = {"followers": 300, "following": 280}
    assert predict(counts, "twitter")["risk_score"] < predict({**counts, "post_count": 0, "account_age_days": 0}, "twitter")["risk_score"]


def test_unknown_fields_are_never_given_as_reasons():
    reasons = " ".join(predict({"followers": 2, "following": 3000}, "twitter")["reasons"])
    assert not any(word in reasons for word in ("bio", "username", "days old", "posts", "verified"))


def _scan(monkeypatch, url, **read):
    async def page(_url):
        return {**blank_profile("someone", "meta"), **read}
    monkeypatch.setattr(main, "scrape_with_playwright", page)
    monkeypatch.setattr(main, "scrape_profile_data", lambda _url: {})
    return client.post("/analyze/url", json={"url": url})


def test_unread_profile_gets_no_verdict(monkeypatch):
    body = _scan(monkeypatch, "https://www.instagram.com/someone/", bio="hello there").json()
    assert body["classification"] is None and body["risk_score"] is None and body["reasons"] == []
    assert body["raw_features"]["followers"] is None


def test_read_profile_is_scored_with_its_own_numbers(monkeypatch):
    body = _scan(monkeypatch, "https://www.instagram.com/someone/", followers=863_000, following=104, post_count=1116,
                 has_profile_pic=1, bio="Concerts", bio_length=8).json()
    assert body["classification"] == "REAL" and body["raw_features"]["followers"] == 863_000


def test_other_sites_are_refused(monkeypatch):
    assert _scan(monkeypatch, "https://example.com/someone").status_code == 400


def test_content_can_raise_the_risk_but_never_lower_it():
    clean = {"risk_score": 90.0}
    add_content_risk(clean, 0)
    assert clean["risk_score"] == 90 and clean["classification"] == "FAKE"
    wording_only = {"risk_score": 5.0}
    add_content_risk(wording_only, 100)
    assert wording_only["classification"] == "SUSPICIOUS"


@pytest.mark.parametrize("url, level", [
    ("https://bit.ly/x", "HIGH"), ("https://shop.xyz/buy", "HIGH"), ("https://t.me/x", "HIGH"),
    ("https://phoenix.com", "LOW"), ("https://linktr.ee/me", "LOW"), ("https://m.youtube.com/@me", "SAFE"),
])
def test_link_risk_goes_by_the_site_not_the_letters(url, level):
    assert analyze_multimodal_content("", url, [])["outbound_link_audit"]["risk_level"] == level


def test_instagram_meta_tags():
    counts = "863K Followers, 104 Following, 1,116 Posts - "
    found = read_meta_tags("Thaman S (@musicthaman) • Instagram photos and videos", counts + "See Instagram photos",
                           counts + 'Thaman S (@musicthaman) on Instagram: "For Concerts"')
    assert found == {"followers": 863_000, "following": 104, "post_count": 1116, "display_name": "Thaman S", "bio": "For Concerts"}
    assert read_meta_tags("Instagram", None, None)["followers"] is None


def test_facebook_header_and_counts():
    page = '<meta property="og:title" content="NASA"><meta property="og:description" ' \
           'content="NASA. 28,726,512 followers &#xb7; 74,415 talking about this. Explore the universe.">'
    tags = read_facebook_tags(page)
    assert tags["followers"] == 28_726_512 and tags["bio"] == "Explore the universe."
    assert read_facebook_tags("")["followers"] is None
    assert read_visible_counts("Log in\nNASA\n28M followers • 52 following\nMore") == {"followers": 28_000_000, "following": 52}
    assert read_visible_counts("Log in") == {}
    assert [parse_count(t) for t in ("1.2K", "1,116", "0", "many")] == [1200, 1116, 0, None]


def test_blank_csv_cells_are_unknown_and_missing_counts_are_an_error():
    csv = b"username,followers,following,post_count,account_age_days\nann,300,280,900,\nbo,,10,3,5\n"
    rows = client.post("/analyze/batch/csv", files={"file": ("a.csv", csv, "text/csv")}).json()["results"]
    assert rows[0]["classification"] == "REAL" and "error" not in rows[0]
    assert "both needed" in rows[1]["error"]


def test_report_shows_unknown_inputs():
    result = client.post("/analyze", json=NEW_PERSON).json()
    r = client.post("/analyze/report", json={"username": "asha_k", "features": {"followers": 40, "following": 90}, "prediction": result})
    assert r.status_code == 200 and r.content.startswith(b"%PDF")
