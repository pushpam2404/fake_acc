"""X profile reader.

X refuses this headless browser with a 403 unless it has a saved login. When the page does load, it
asks X for the profile and gets JSON back. Those numbers are exact, so they win over what the page shows.
"""

import logging
import re
from datetime import datetime
from typing import Dict, Any, Optional

try:
    from playwright.async_api import async_playwright
except ImportError:
    async_playwright = None

from backend.scraper_base import (
    PlaywrightError, ProfileScraper, blank_profile, find_count, first_match, safe_attr, safe_text,
)
from backend.session_manager import get_session_path

logger = logging.getLogger("TwitterScraper")

_BROWSER_ARGS = [
    "--no-sandbox",
    "--disable-setuid-sandbox",
    "--disable-dev-shm-usage",
    "--disable-blink-features=AutomationControlled",
]

_USER_AGENT = (
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
    "AppleWebKit/537.36 (KHTML, like Gecko) "
    "Chrome/122.0.0.0 Safari/537.36"
)


def _days_since_joining(text: Optional[str]) -> Optional[int]:
    """'Joined March 2019' as days, counted from the first of that month."""
    m = re.search(r"([A-Z][a-z]+ \d{4})", text or "")
    try:
        return (datetime.now() - datetime.strptime(m.group(1), "%B %Y")).days if m else None
    except ValueError:
        return None


def read_user_response(body: Dict[str, Any]) -> Dict[str, Any]:
    """The profile fields in X's UserByScreenName answer. Leaves out whatever it doesn't carry."""
    user = ((body.get("data") or {}).get("user_result_by_screen_name") or {}).get("result") or {}
    counts = user.get("relationship_counts")
    if not counts:
        return {}
    core, bio = user.get("core") or {}, user.get("profile_bio") or {}
    created, description = core.get("created_at_ms"), bio.get("description")
    links = ((bio.get("entities") or {}).get("url") or {}).get("urls") or [{}]
    found = {
        "followers": counts.get("followers"),
        "following": counts.get("following"),
        "post_count": (user.get("tweet_counts") or {}).get("tweets"),
        "verified": (user.get("verification") or {}).get("is_blue_verified"),
        "account_age_days": None if created is None else (datetime.now() - datetime.fromtimestamp(created / 1000)).days,
        "display_name": core.get("name"),
        "bio": description,
        "description_length": None if description is None else len(description),
        "external_url": links[0].get("expanded_url"),
        "avatar_url": (user.get("avatar") or {}).get("image_url"),
    }
    if found["verified"] is not None:
        found["verified"] = int(found["verified"])
    return {field: value for field, value in found.items() if value is not None}


def _is_login_wall(url: str) -> bool:
    """Detects if X redirected to a login page."""
    return "login" in url.lower() or "x.com/i/flow" in url.lower()


async def scrape_twitter(url: str, handle: str) -> Dict[str, Any]:
    """
    Scrapes a Twitter/X profile using Playwright with session injection.
    Returns a standardised profile dict.
    """
    base = blank_profile(handle, "twitter")
    session_path = get_session_path("twitter")
    target_url = f"https://x.com/{handle}"

    try:
        async with async_playwright() as p:
            browser = await p.chromium.launch(headless=True, args=_BROWSER_ARGS)

            ctx_kwargs: Dict[str, Any] = {
                "user_agent": _USER_AGENT,
                "viewport": {"width": 1280, "height": 900},
                "locale": "en-US",
            }
            if session_path:
                ctx_kwargs["storage_state"] = session_path
                logger.info(f"Twitter: using saved session for @{handle}")
            else:
                logger.info(f"Twitter: no session — limited scrape for @{handle}")

            context = await browser.new_context(**ctx_kwargs)
            page = await context.new_page()
            page.set_default_timeout(12000)
            answer: Dict[str, Any] = {}

            async def keep_profile(response):
                if response.url.split("?")[0].endswith("/UserByScreenName") and response.ok:
                    try:
                        answer.update(read_user_response(await response.json()))
                    except (PlaywrightError, ValueError) as e:
                        logger.debug("X's profile answer for @%s was not readable: %s", handle, e)

            page.on("response", keep_profile)

            opened = await page.goto(target_url, wait_until="domcontentloaded")
            if opened and opened.status == 403:
                logger.warning("X refused the page for @%s (403)", handle)
                await browser.close()
                return base
            await page.wait_for_timeout(2200)
            for _ in range(8):
                if answer:
                    break
                await page.wait_for_timeout(500)

            # Check for login redirect
            current_url = page.url
            if _is_login_wall(current_url):
                logger.warning(f"Twitter session expired or missing for @{handle} — login wall detected")
                await browser.close()
                return base

            # Display name
            raw = await safe_text(page, '[data-testid="UserName"]')
            if raw is not None:
                lines = [l.strip() for l in raw.split("\n") if l.strip()]
                if lines:
                    base["display_name"] = lines[0]

            # Bio / description
            bio = await safe_text(page, '[data-testid="UserDescription"]')
            if bio is not None:
                base["bio"] = bio
                base["description_length"] = len(bio)
            elif raw is not None:
                base["description_length"] = 0

            # X keeps the handle's own capitals in these links, whatever the pasted link used.
            for field, selector in (
                ("following", f'a[href="/{handle}/following" i]'),
                ("followers", f'a[href="/{handle}/verified_followers" i], a[href="/{handle}/followers" i]'),
            ):
                base[field] = find_count(await safe_text(page, selector), "Follow(?:ers?|ing)")
            base["post_count"] = find_count(await safe_text(page, '[data-testid="primaryColumn"]'), "posts?")
            base["account_age_days"] = _days_since_joining(await safe_text(page, '[data-testid="UserJoinDate"]'))
            if raw is not None:
                base["verified"] = int(await first_match(page, '[data-testid="UserName"] [data-testid="icon-verified"]') is not None)

            # Avatar
            src = await safe_attr(
                page,
                'img[alt*="profile image"], [data-testid="Tweet-User-Avatar"] img',
                "src",
            )
            if src:
                base["avatar_url"] = src
                base["has_profile_pic"] = 1

            # External URL in bio
            url_selector = 'a[data-testid="UserUrl"], [data-testid="UserUrl"] a'
            if await first_match(page, url_selector) is not None:
                base["external_url"] = await safe_attr(page, url_selector, "href")

            base.update(answer)

            # Tweets (up to 6)
            try:
                tweet_els = page.locator('article[data-testid="tweet"]')
                t_count = await tweet_els.count()
                posts = []
                for i in range(min(t_count, 6)):
                    el = tweet_els.nth(i)
                    text = ""
                    img_src = ""
                    if await el.locator('[data-testid="tweetText"]').count() > 0:
                        text = await el.locator('[data-testid="tweetText"]').first.inner_text()
                    if await el.locator('[data-testid="tweetPhoto"] img').count() > 0:
                        img_src = await el.locator('[data-testid="tweetPhoto"] img').first.get_attribute("src") or ""
                    if text:
                        posts.append({
                            "id": f"tw_{i+1}",
                            "thumbnail_url": img_src or "https://abs.twimg.com/icons/apple-touch-icon-192x192.png",
                            "caption": text,
                            "likes": 0,
                            "comments": 0,
                            "timestamp": "Recent",
                        })
                if posts:
                    base["posts"] = posts
            except PlaywrightError as e:
                logger.debug("tweet extraction failed for @%s: %s", handle, e)

            await browser.close()

    except Exception as e:
        logger.warning(f"Twitter Playwright scrape failed for @{handle}: {e}")

    logger.info(
        f"Twitter scrape done for @{handle}: "
        f"followers={base['followers']}, following={base['following']}, "
        f"display_name={base['display_name']}"
    )
    return base


class TwitterScraper(ProfileScraper):
    async def _scrape(self, url: str, handle: str) -> Dict[str, Any]:
        return await scrape_twitter(url, handle)
