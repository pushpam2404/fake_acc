"""Facebook profile reader: the page's meta tags, embedded JSON and visible follower counts."""

import json
import logging
import re
from html import unescape
from typing import Any, Dict, Optional, Tuple

try:
    from playwright.async_api import async_playwright
except ImportError:
    async_playwright = None

from backend.scraper_base import COUNT, ProfileScraper, blank_profile, find_count, parse_count
from backend.session_manager import get_session_path

logger = logging.getLogger("FacebookScraper")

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


def _deep_search(obj: Any, target_keys: list[str]) -> Dict[str, Any]:
    """
    Recursively searches a nested dict/list for any of the target keys.
    Returns a flat dict of found key→value pairs.
    """
    found: Dict[str, Any] = {}
    if isinstance(obj, dict):
        for k, v in obj.items():
            if k in target_keys and v is not None:
                found[k] = v
            found.update(_deep_search(v, target_keys))
    elif isinstance(obj, list):
        for item in obj:
            found.update(_deep_search(item, target_keys))
    return found


def _extract_from_script_tags(html: str) -> Dict[str, Any]:
    """
    Extracts profile data by parsing Facebook's embedded JSON script tags.
    Facebook injects structured data in multiple <script> blocks.
    """
    extracted: Dict[str, Any] = {}

    # --- Strategy A: application/ld+json (structured SEO data) ---
    ld_json_blocks = re.findall(
        r'<script[^>]+type=["\']application/ld\+json["\'][^>]*>(.*?)</script>',
        html, re.DOTALL | re.IGNORECASE
    )
    for block in ld_json_blocks:
        try:
            data = json.loads(block.strip())
            if isinstance(data, list):
                data = data[0] if data else {}
            # Common ld+json fields
            if data.get("name"):
                extracted["display_name"] = data["name"]
            if data.get("description"):
                extracted["bio"] = data["description"]
            if data.get("url"):
                extracted["external_url"] = data["url"]
            img = data.get("image")
            if isinstance(img, dict) and img.get("url"):
                extracted["avatar_url"] = img["url"]
            elif isinstance(img, str):
                extracted["avatar_url"] = img
        except (json.JSONDecodeError, KeyError):
            continue

    # --- Strategy B: application/json inline React data ---
    json_script_blocks = re.findall(
        r'<script[^>]+type=["\']application/json["\'][^>]*>(.*?)</script>',
        html, re.DOTALL | re.IGNORECASE
    )
    for block in json_script_blocks:
        try:
            data = json.loads(block.strip())
            target_keys = [
                "name", "biography", "profile_pic_url", "profile_picture",
                "website", "about", "description",
            ]
            found = _deep_search(data, target_keys)
            if found.get("name") and not extracted.get("display_name"):
                extracted["display_name"] = found["name"]
            if found.get("biography") and not extracted.get("bio"):
                extracted["bio"] = found["biography"]
            if found.get("about") and not extracted.get("bio"):
                extracted["bio"] = found["about"]
            if found.get("description") and not extracted.get("bio"):
                extracted["bio"] = found["description"]
            for pic_key in ("profile_pic_url", "profile_picture"):
                if found.get(pic_key) and not extracted.get("avatar_url"):
                    extracted["avatar_url"] = found[pic_key]
            if found.get("website") and not extracted.get("external_url"):
                extracted["external_url"] = found["website"]
        except (json.JSONDecodeError, KeyError):
            continue

    # --- Strategy C: og: meta tags (minimal, but there without a login) ---
    def og(name: str) -> Optional[str]:
        m = re.search(rf'<meta[^>]+property="og:{name}"[^>]+content="([^"]*)"', html)
        return unescape(m.group(1)).strip() if m else None

    description = og("description") or ""
    # "Name. 12,345 followers · 901 talking about this. The intro text"
    extracted["followers"] = find_count(description, "followers?")
    intro = re.split(r"(?:followers?|likes?|talking about this|were here)\. ", description)
    if extracted["followers"] is not None and not extracted.get("bio"):
        extracted["bio"] = intro[-1].strip() if len(intro) > 1 else ""
    extracted["display_name"] = extracted.get("display_name") or og("title")
    extracted["avatar_url"] = extracted.get("avatar_url") or og("image")
    return extracted


def read_visible_counts(text: str) -> Dict[str, Optional[int]]:
    """The profile header reads '28M followers • 52 following'. Anything further down belongs to someone else."""
    m = re.search(rf"{COUNT}\s*followers?\s*[•·]\s*{COUNT}\s*following", text)
    return {"followers": parse_count(m.group(1)), "following": parse_count(m.group(2))} if m else {}


async def _fetch_page(url: str, storage_state_path: Optional[str]) -> Tuple[str, str]:
    """The page's HTML and its visible text, both empty when it didn't load."""
    try:
        async with async_playwright() as p:
            browser = await p.chromium.launch(headless=True, args=_BROWSER_ARGS)
            ctx_kwargs: Dict[str, Any] = {
                "user_agent": _USER_AGENT,
                "viewport": {"width": 1280, "height": 900},
                "locale": "en-US",
            }
            if storage_state_path:
                ctx_kwargs["storage_state"] = storage_state_path
            context = await browser.new_context(**ctx_kwargs)
            page = await context.new_page()
            page.set_default_timeout(12000)
            await page.goto(url, wait_until="domcontentloaded")
            await page.wait_for_timeout(2500)
            html, text = await page.content(), await page.inner_text("body")
            await browser.close()
            return html, text
    except Exception as e:
        logger.warning(f"Playwright fetch failed for {url}: {e}")
        return "", ""


async def scrape_facebook(url: str, handle: str) -> Dict[str, Any]:
    """
    Main Facebook scraper entry point.
    Returns a standardised profile dict.
    """
    profile = blank_profile(handle, "meta")
    # Most public pages open without a login; the saved one is only for those that don't.
    for session_path in dict.fromkeys((None, get_session_path("facebook"))):
        html, text = await _fetch_page(url, session_path)
        extracted = {**_extract_from_script_tags(html), **read_visible_counts(text)}
        if extracted["followers"] is not None:
            profile.update(extracted)
            profile["bio_length"] = len(extracted["bio"] or "")
            # Facebook's grey silhouette is a static image, not an uploaded one.
            avatar = extracted["avatar_url"]
            profile["has_profile_pic"] = int(bool(avatar) and "static" not in avatar)
            break
    logger.info("Facebook @%s: followers=%s following=%s", handle, profile["followers"], profile["following"])
    return profile


class FacebookScraper(ProfileScraper):
    async def _scrape(self, url: str, handle: str) -> Dict[str, Any]:
        return await scrape_facebook(url, handle)
