"""Instagram profile reader.

Opens the public page (with the saved login, if there is one) and reads its meta tags, bio, picture,
link and recent posts. If that shows no counts and there is a saved login, asks Instaloader instead.
"""

import asyncio
import logging
import re
from typing import Dict, Any, Optional, List

try:
    import instaloader
except ImportError:
    instaloader = None

try:
    from playwright.async_api import async_playwright
except ImportError:
    async_playwright = None

from backend.scraper_base import (
    PlaywrightError, ProfileScraper, blank_profile, find_count, first_match, safe_attr, safe_text,
)
from backend.session_manager import get_session_path, extract_instagram_session_id

logger = logging.getLogger("InstagramScraper")

_BROWSER_ARGS = [
    "--no-sandbox",
    "--disable-setuid-sandbox",
    "--disable-dev-shm-usage",
    "--disable-blink-features=AutomationControlled",
]

_USER_AGENT = (
    "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) "
    "AppleWebKit/605.1.15 (KHTML, like Gecko) "
    "Version/17.0 Mobile/15E148 Safari/604.1"
)


# The grey silhouette Instagram shows for accounts without a picture.
_DEFAULT_AVATAR = "44884218_345707102882519"


def read_meta_tags(title: Optional[str], og_description: Optional[str], description: Optional[str]) -> Dict[str, Any]:
    """Instagram puts the counts, name and bio in the page's meta tags, even for visitors who aren't logged in.

    og:title        Name (@handle) • Instagram photos and videos
    og:description  863K Followers, 104 Following, 1,116 Posts - See Instagram photos and videos from ...
    description     863K Followers, ... Posts - Name (@handle) on Instagram: "the bio"
    """
    found: Dict[str, Any] = {}
    counts = og_description or description
    for field, label in (("followers", "Followers?"), ("following", "Following"), ("post_count", "Posts?")):
        found[field] = find_count(counts, label)
    name = re.match(r"^(.+?)\s*\(@", title or "")
    if name:
        found["display_name"] = name.group(1).strip()
    if found["followers"] is not None and description:
        bio = re.search(r'on Instagram: "(.*)"\s*$', description, re.DOTALL)
        found["bio"] = bio.group(1).strip() if bio else ""
    return found


def _decode_instagram_redirect(url: str) -> str:
    """
    Instagram wraps external URLs in l.instagram.com redirects.
    Decodes the real destination URL from the 'u' query parameter.
    """
    match = re.search(r"[?&]u=([^&]+)", url)
    if match:
        from urllib.parse import unquote
        return unquote(match.group(1))
    return url


async def _playwright_scrape(handle: str, session_path: Optional[str]) -> Dict[str, Any]:
    """Playwright-based scrape of an Instagram profile."""
    result = blank_profile(handle, "meta")

    target_url = f"https://www.instagram.com/{handle}/"

    try:
        async with async_playwright() as p:
            browser = await p.chromium.launch(headless=True, args=_BROWSER_ARGS)
            ctx_kwargs: Dict[str, Any] = {
                "user_agent": _USER_AGENT,
                "viewport": {"width": 390, "height": 844},   # Mobile viewport — more stable
                "locale": "en-US",
                "is_mobile": True,
            }
            if session_path:
                ctx_kwargs["storage_state"] = session_path
                logger.info(f"Instagram Playwright: using saved session for @{handle}")
            else:
                logger.info(f"Instagram Playwright: no session for @{handle}")

            context = await browser.new_context(**ctx_kwargs)
            page = await context.new_page()
            page.set_default_timeout(12000)

            await page.goto(target_url, wait_until="domcontentloaded")
            await page.wait_for_timeout(2500)

            # Dismiss cookie/login popups
            try:
                await page.keyboard.press("Escape")
                await page.wait_for_timeout(300)
            except PlaywrightError as e:
                logger.debug("Escape press failed: %s", e)

            result.update(read_meta_tags(
                await safe_attr(page, 'meta[property="og:title"]', "content"),
                await safe_attr(page, 'meta[property="og:description"]', "content"),
                await safe_attr(page, 'meta[name="description"]', "content"),
            ))

            if result["bio"] is None:
                for bio_sel in ('header section div._aa_c', 'header section span._ap3a'):
                    text = await safe_text(page, bio_sel)
                    if text:
                        result["bio"] = text.strip()
                        break
            if result["bio"] is not None:
                result["bio_length"] = len(result["bio"])

            # External URL
            for link_sel in [
                'header a[href*="l.instagram.com"]',
                'header a[target="_blank"]',
                'header a[href*="t.me"]',
            ]:
                if await first_match(page, link_sel) is not None:
                    href = await safe_attr(page, link_sel, "href") or ""
                    result["external_url"] = _decode_instagram_redirect(href)
                    break

            src = await safe_attr(page, 'meta[property="og:image"]', "content") or await safe_attr(page, "header img", "src")
            if src:
                result["avatar_url"] = src
                result["has_profile_pic"] = int(_DEFAULT_AVATAR not in src and "/rsrc.php/" not in src)

            # Post grid
            try:
                img_locators = page.locator(
                    'a[href^="/p/"] img, a[href^="/reel/"] img, div._aagv img, article img'
                )
                count = await img_locators.count()
                posts: List[Dict[str, Any]] = []
                for i in range(min(count, 6)):
                    img = img_locators.nth(i)
                    src = await img.get_attribute("src")
                    alt = await img.get_attribute("alt") or ""
                    if src and "profile" not in alt.lower():
                        posts.append({
                            "id": f"post_{i+1}",
                            "thumbnail_url": src,
                            "caption": alt,
                            "likes": 0,
                            "comments": 0,
                            "timestamp": "Recent",
                        })
                if posts:
                    result["posts"] = posts
            except PlaywrightError as e:
                logger.debug("post grid extraction failed for @%s: %s", handle, e)

            await browser.close()

    except Exception as e:
        logger.warning(f"Instagram Playwright scrape failed for @{handle}: {e}")

    return result


def _instaloader_scrape(handle: str, session_id: str) -> Optional[Dict[str, Any]]:
    """
    Fallback: use Instaloader authenticated with the saved sessionid cookie.
    Returns structured metadata or None on failure.
    """
    logger.info(f"Instagram Instaloader fallback for @{handle}")
    L = instaloader.Instaloader(
        compress_json=False,
        download_geotags=False,
        download_comments=False,
        save_metadata_json=False,
        quiet=True,
    )
    try:
        # Load session from the cookie value (no password needed)
        L.context._session.cookies.update({"sessionid": session_id})
        L.context._session.headers.update({
            "User-Agent": (
                "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) "
                "AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram"
            )
        })
        profile = instaloader.Profile.from_username(L.context, handle)
        has_pic = 1
        if not profile.profile_pic_url or _DEFAULT_AVATAR in profile.profile_pic_url:
            has_pic = 0
        return {
            "followers": profile.followers,
            "following": profile.followees,
            "post_count": profile.mediacount,
            "bio": profile.biography or "",
            "bio_length": len(profile.biography) if profile.biography else 0,
            "has_profile_pic": has_pic,
            "avatar_url": profile.profile_pic_url,
            "display_name": profile.full_name,
        }
    except Exception as e:
        logger.warning(f"Instaloader fallback failed for @{handle}: {e}")
        return None


async def scrape_instagram(url: str, handle: str) -> Dict[str, Any]:
    """
    Main Instagram scraper entry point.
    Returns a standardised profile dict.
    """
    session_path = get_session_path("instagram")
    profile = await _playwright_scrape(handle, session_path)
    session_id = extract_instagram_session_id("instagram")
    if profile["followers"] is None and session_id:
        profile.update(await asyncio.to_thread(_instaloader_scrape, handle, session_id) or {})
    logger.info("Instagram @%s: followers=%s following=%s", handle, profile["followers"], profile["following"])
    return profile


class InstagramScraper(ProfileScraper):
    async def _scrape(self, url: str, handle: str) -> Dict[str, Any]:
        return await scrape_instagram(url, handle)
