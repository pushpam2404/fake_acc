"""What the detector should say about plain cases, and what it must not say when it knows nothing."""
import pytest
from fastapi.testclient import TestClient

from backend import main
from backend.content_analyser import analyze_multimodal_content
from backend.facebook_scraper import read_meta_tags as read_facebook_tags, read_visible_counts
from backend.instagram_scraper import read_meta_tags
from backend.scam_signs import identity_signs, text_signs
from backend.scoring import add_content_risk
from backend.scraper_base import blank_profile, parse_count
from backend.twitter_scraper import read_user_response
from models.predict import TOO_LITTLE, predict

client = TestClient(main.app)

SPAM = {"platform": "twitter", "username": "bot987654321", "followers": 12, "following": 4500, "post_count": 5000,
        "verified": 0, "description_length": 0, "account_age_days": 2}
NEW_PERSON = {"platform": "twitter", "username": "asha_k", "followers": 40, "following": 90, "post_count": 15,
              "verified": 0, "description_length": 30, "account_age_days": 60}
MUSICIAN = {"platform": "meta", "followers": 863_000, "following": 104, "post_count": 1116, "has_profile_pic": 1, "bio_length": 45}
QUIET_PERSON = {"platform": "meta", "username": "meera.k", "followers": 110, "following": 210, "post_count": 25,
                "has_profile_pic": 1, "bio_length": 60}
EMPTY_FOLLOWER = {"platform": "meta", "username": "user8839201", "followers": 3, "following": 1900, "post_count": 0,
                  "has_profile_pic": 0, "bio_length": 0}


@pytest.mark.parametrize("account, verdict", [(SPAM, "FAKE"), (NEW_PERSON, "REAL"), (MUSICIAN, "REAL"),
                                              (QUIET_PERSON, "REAL"), (EMPTY_FOLLOWER, "FAKE")])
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
    clean = {"platform": "twitter", "risk_score": 90.0}
    add_content_risk(clean, 0)
    assert clean["risk_score"] == 90 and clean["classification"] == "FAKE"
    wording_only = {"platform": "twitter", "risk_score": 5.0}
    add_content_risk(wording_only, 100)
    assert wording_only["classification"] == "SUSPICIOUS"


@pytest.mark.parametrize("url, level", [
    ("https://bit.ly/x", "HIGH"), ("https://shop.xyz/buy", "HIGH"), ("https://t.me/x", "HIGH"),
    ("https://phoenix.com", "LOW"), ("https://linktr.ee/me", "LOW"), ("https://m.youtube.com/@me", "SAFE"),
])
def test_link_risk_goes_by_the_site_not_the_letters(url, level):
    assert analyze_multimodal_content("", url, [])["outbound_link_audit"]["risk_level"] == level


@pytest.mark.parametrize("bio", [
    "Earn 5000 daily from home, guaranteed profit, DM to invest",
    "Part time job, work from home, pay registration fee 499",
    "Data entry job, earn 30000 per month. Registration fee 499 only",
    "Refund and KYC help. Send your OTP on WhatsApp",
    "Aapka 25 lakh ka lottery prize laga hai, call karein",
    "Send 1 BTC get 2 BTC back",
    "Instant personal loan without CIBIL, apply now",
    "We recover lost crypto funds, contact on Telegram",
    "Invest 1000 and get 10000 in 1 hour",
    "Ghar baithe kamaye 5000 rozana",
    "DM me to make money from home",
    "Part time job, daily payment 3000, contact on telegram",
    "Your account will be permanently disabled, verify here",
])
def test_scam_bios_are_caught(bio):
    assert text_signs(bio)


@pytest.mark.parametrize("bio", [
    "Official account. Never share your OTP or PIN.",
    "Home baker, Pune. Orders on WhatsApp",
    "HR manager. Hiring! We never ask for a registration fee.",
    "Jobs in Pune. No joining fee.",
    "We never ask for a joining fee. See our jobs.",
    "We're hiring. We don't take a security deposit.",
    "Blockchain engineer, crypto research, opinions mine",
    "Fixed Income investor, dad",
    "I hate the government and this whole corrupt police system",
])
def test_ordinary_bios_and_opinions_are_left_alone(bio):
    assert text_signs(bio) == []


@pytest.mark.parametrize("username, borrowed", [
    ("hdfc_care_0091", True), ("paytmcare9123", True), ("narendram0di_", True), ("elonmusk_giveaway", True),
    ("kotak_rahul", False), ("jiovanni.r", False), ("rahul1998", False), ("sbi_fanpage", False), ("r0hit", False),
])
def test_borrowed_names(username, borrowed):
    assert bool(identity_signs(username, followers=300)) == borrowed


def test_a_borrowed_name_counts_without_a_link_scan():
    counts = {"platform": "meta", "followers": 800, "following": 200, "post_count": 40, "has_profile_pic": 1, "bio_length": 60}
    plain = client.post("/analyze", json={**counts, "username": "asha.k"}).json()
    copy = client.post("/analyze", json={**counts, "username": "hdfc_care"}).json()
    assert copy["risk_score"] > plain["risk_score"] and "hdfc" in copy["reasons"][0]
    assert identity_signs("hdfcbank_care", followers=400_000) == identity_signs("hdfc_care", verified=1) == []


def test_digits_in_the_username_count_on_instagram_and_facebook():
    counts = {"followers": 60, "following": 400, "post_count": 4, "has_profile_pic": 1}
    assert predict({**counts, "username": "asha.k"}, "meta")["risk_score"] < predict({**counts, "username": "asha7736251"}, "meta")["risk_score"]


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


def test_x_profile_answer():
    user = {"core": {"created_at_ms": 1198095632000, "name": "NASA"}, "relationship_counts": {"followers": 92018331, "following": 0},
            "tweet_counts": {"tweets": 74696}, "verification": {"is_blue_verified": True},
            "profile_bio": {"description": "", "entities": {"url": {"urls": [{"expanded_url": "http://www.nasa.gov/"}]}}}}
    found = read_user_response({"data": {"user_result_by_screen_name": {"result": user}}})
    assert (found["followers"], found["following"], found["post_count"], found["verified"]) == (92018331, 0, 74696, 1)
    assert found["description_length"] == 0 and found["external_url"] == "http://www.nasa.gov/" and found["account_age_days"] > 6000


def test_x_profile_answer_leaves_unknowns_out():
    counts_only = {"data": {"user_result_by_screen_name": {"result": {"relationship_counts": {"followers": 5, "following": 9}}}}}
    assert read_user_response(counts_only) == {"followers": 5, "following": 9}
    assert read_user_response({"data": {"user_result_by_screen_name": {"result": {"core": {"screen_name": "x"}}}}}) == {}
    assert read_user_response({"data": {}}) == {}


def test_quiet_accounts_in_the_middle_are_told_so():
    quiet = {"username": "samk", "followers": 45, "following": 120, "post_count": 30, "verified": 0, "description_length": 0, "account_age_days": 900}
    assert predict(quiet, "twitter")["classification"] == "SUSPICIOUS"
    assert predict(quiet, "twitter")["reasons"][0] == TOO_LITTLE
    assert TOO_LITTLE not in predict(SPAM, "twitter")["reasons"]
