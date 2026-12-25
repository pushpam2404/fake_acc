"""
backend/seed_cases.py
=====================
Seeds the cases.db with 8-10 realistic mock cases spanning all four statuses
and both platforms. Every person, office and account in them is invented. Called once on startup if the table is empty.

Handle names and reason text match the style in frontend/src/presets.ts
so the demo dashboard is never empty on first load.
"""

import json
import uuid
from datetime import datetime, timezone, timedelta

from backend.cases import SessionLocal, Case, create_tables


SEED_CASES = [
    # ── TWITTER / FAKE ──────────────────────────────────────────────────────
    {
        "platform": "twitter",
        "handle": "bot987654321",
        "risk_score": 94.7,
        "classification": "FAKE",
        "reasons": [
            "It follows 4,500 accounts and has 12 followers (ratio 375 to 1). Fake follower networks often look like this.",
            "The account is 2 days old and already has 5,000 posts. No person posts that fast.",
            "The username has 9 digits in a row, as automatically made names do.",
            "The bio is empty, as on many throwaway accounts.",
            "A brand-new account with nobody following it already has a web link (URL). This is often a phishing trick.",
        ],
        "status": "TAKEDOWN_CONFIRMED",
        "reviewed_by": "Inspector R. Sharma",
        "report_generated": True,
        "created_at_offset_hours": -96,
        "updated_at_offset_hours": -12,
    },
    {
        "platform": "twitter",
        "handle": "crypto_guy_99",
        "risk_score": 67.3,
        "classification": "SUSPICIOUS",
        "reasons": [
            "It follows 1,900 accounts and has 210 followers (ratio 9 to 1), as follow-for-follow accounts do.",
            "The account is 60 days old with only 25 posts. Quiet accounts like this are sometimes kept for later use.",
            "The bio is very short (14 characters), too little to tell who this is.",
            "It has a web link (URL) but a small audience, likely an advert or a redirect.",
            "The username ends in 99 and the display name is about crypto, a common pattern in investment scams.",
        ],
        "status": "REPORT_SENT",
        "reviewed_by": "Analyst P. Nair",
        "report_generated": True,
        "created_at_offset_hours": -72,
        "updated_at_offset_hours": -24,
    },
    {
        "platform": "twitter",
        "handle": "official_relief_board_real",
        "risk_score": 88.4,
        "classification": "FAKE",
        "reasons": [
            "In the posts and bio: The handle starts with 'official_' and names a government office, which is how impersonators pose.",
            "In the posts and bio: The name shown is 'National Relief Board', but the handle does not match the office it claims to be.",
            "The account is only 14 days old. Fake government accounts are often this new.",
            "The username uses words like 'official' and 'real' to claim authority.",
            "It claims to be an official government channel but has no verified badge.",
        ],
        "status": "UNDER_REVIEW",
        "reviewed_by": "Inspector R. Sharma",
        "report_generated": False,
        "created_at_offset_hours": -48,
        "updated_at_offset_hours": -6,
    },
    {
        "platform": "twitter",
        "handle": "reel_arjun_velani_official",
        "risk_score": 91.2,
        "classification": "FAKE",
        "reasons": [
            "In the posts and bio: The name shown is 'Arjun Velani', an actor, but 'reel_arjun_velani_official' is not the real handle.",
            "In the posts and bio: The handle adds 'reel_' and 'official', a common way to copy celebrities.",
            "1,988 followers vs 48,000 following, the reverse of what a celebrity would have.",
            "Only 2 posts, on an account posing as a public figure with millions of followers.",
            "The bio links to a Telegram group, a common route from a fake celebrity to an investment scam.",
        ],
        "status": "FLAGGED",
        "reviewed_by": "Unassigned",
        "report_generated": False,
        "created_at_offset_hours": -2,
        "updated_at_offset_hours": -2,
    },

    # ── META (INSTAGRAM / FACEBOOK) / FAKE ──────────────────────────────────
    {
        "platform": "meta",
        "handle": "stockstrading0",
        "risk_score": 82.1,
        "classification": "FAKE",
        "reasons": [
            "In the posts and bio: Captions are 81.3% alike. The posts are near-copies of one advert.",
            "In the posts and bio: The bio sends people to a Telegram group for stock tips (t.me/stocksignal_free) with no registration shown.",
            "In the posts and bio: The link leads to a Telegram group of over 50,000 members used for money scams.",
            "0 followers but 4,000 following, hoping to be followed back.",
            "Every post is the same advert: '120 DAYS FREE NIFTY CALLS'.",
        ],
        "status": "TAKEDOWN_CONFIRMED",
        "reviewed_by": "Analyst P. Nair",
        "report_generated": True,
        "created_at_offset_hours": -120,
        "updated_at_offset_hours": -48,
    },
    {
        "platform": "meta",
        "handle": "up9o_official_kabir_sen",
        "risk_score": 96.5,
        "classification": "FAKE",
        "reasons": [
            "In the posts and bio: The name shown is 'arjun.velani' but the handle is 'up9o_official_kabir_sen'. The two share nothing, so it is copying a celebrity.",
            "In the posts and bio: The profile picture is copied from the verified Instagram account of Arjun Velani.",
            "In the posts and bio: The handle puts 'official_' next to an unrelated name.",
            "Only 2 posts and 1,988 followers, typical of a newly set up copycat account.",
            "It claims to be a verified public figure but has no verification badge.",
        ],
        "status": "REPORT_SENT",
        "reviewed_by": "Inspector R. Sharma",
        "report_generated": True,
        "created_at_offset_hours": -60,
        "updated_at_offset_hours": -18,
    },
    {
        "platform": "meta",
        "handle": "meta_ig_bot_farm_49",
        "risk_score": 78.9,
        "classification": "FAKE",
        "reasons": [
            "It has no profile picture while following 4,000 accounts, as machine-made accounts do.",
            "0 posts, 0 followers and 4,000 following: it only follows others.",
            "The bio is empty, as in accounts created in batches.",
            "The username has numbers in a row and the words 'bot_farm'.",
            "No likes, no comments and no earlier posts.",
        ],
        "status": "UNDER_REVIEW",
        "reviewed_by": "Analyst P. Nair",
        "report_generated": False,
        "created_at_offset_hours": -36,
        "updated_at_offset_hours": -4,
    },
    {
        "platform": "meta",
        "handle": "free_iphone_giveaway_2024",
        "risk_score": 73.4,
        "classification": "SUSPICIOUS",
        "reasons": [
            "In the posts and bio: The bio promises a prize: 'Win FREE iPhone 15 Pro - click link below'.",
            "In the posts and bio: The link is shortened (bit.ly) to hide where it goes, often to steal passwords.",
            "In the posts and bio: Scam warning level is raised: 3 of 5 trick signs were found.",
            "47 posts in total after only 8 days, far faster than real giveaway accounts.",
            "0 followers but 2,100 following, building reach before sending scams.",
        ],
        "status": "FLAGGED",
        "reviewed_by": "Unassigned",
        "report_generated": False,
        "created_at_offset_hours": -4,
        "updated_at_offset_hours": -4,
    },
    {
        "platform": "twitter",
        "handle": "infowar_cell_77",
        "risk_score": 85.6,
        "classification": "FAKE",
        "reasons": [
            "In the posts and bio: The wording looks like an organised hate campaign against a person or group.",
            "In the posts and bio: The bio uses abusive anti-government hashtags seen in hostile campaigns.",
            "The account is 7 days old and part of a group of accounts acting together.",
            "It follows 3,200 accounts after one week, as automated networks do.",
            "What it posts counted for more than its numbers in this score.",
        ],
        "status": "REPORT_SENT",
        "reviewed_by": "Inspector R. Sharma",
        "report_generated": True,
        "created_at_offset_hours": -80,
        "updated_at_offset_hours": -32,
    },
    {
        "platform": "meta",
        "handle": "loan_offer_fast_approval",
        "risk_score": 69.8,
        "classification": "SUSPICIOUS",
        "reasons": [
            "In the posts and bio: The bio offers instant loans and names no registered lender.",
            "In the posts and bio: The link opens a WhatsApp group invite, a common route for money scams.",
            "Captions are 67.4% alike: the same loan advert across 35 posts.",
            "The profile picture is a stock photo also used by 14 other flagged accounts.",
            "1 follower vs 890 following, not yet used for a wider scam.",
        ],
        "status": "FLAGGED",
        "reviewed_by": "Unassigned",
        "report_generated": False,
        "created_at_offset_hours": -1,
        "updated_at_offset_hours": -1,
    },
]


def seed_cases() -> int:
    """
    Insert seed cases into the database.
    Returns the number of cases inserted.
    Called only if the cases table is empty (idempotent).
    """
    create_tables()
    db = SessionLocal()
    try:
        existing = db.query(Case).count()
        if existing > 0:
            return 0  # Already seeded

        now = datetime.now(timezone.utc)
        inserted = 0

        for data in SEED_CASES:
            offset_created = data.get("created_at_offset_hours", 0)
            offset_updated = data.get("updated_at_offset_hours", 0)
            created_at = now + timedelta(hours=offset_created)
            updated_at = now + timedelta(hours=offset_updated)

            case = Case(
                id=str(uuid.uuid4()),
                platform=data["platform"],
                handle=data["handle"],
                risk_score=float(data["risk_score"]),
                classification=data["classification"],
                reasons=json.dumps(data["reasons"]),
                status=data["status"],
                created_at=created_at,
                updated_at=updated_at,
                reviewed_by=data.get("reviewed_by", "Unassigned"),
                report_generated=bool(data.get("report_generated", False)),
            )
            db.add(case)
            inserted += 1

        db.commit()
        print(f"[seed_cases] Seeded {inserted} mock cases into cases.db.")
        return inserted
    finally:
        db.close()


if __name__ == "__main__":
    # Allow running directly: python -m backend.seed_cases
    n = seed_cases()
    print(f"Done. {n} cases inserted.")
