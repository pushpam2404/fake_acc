"""Shared pieces for the platform scrapers: the ProfileScraper interface,
URL parsing, and Playwright lookups that treat "not there" as None."""
import logging
import re
from abc import ABC, abstractmethod
from typing import Any, Dict, Optional, Tuple

try:
    from playwright.async_api import Error as PlaywrightError
except ImportError:
    class PlaywrightError(Exception):  # type: ignore[no-redef]
        """Stand-in so `except PlaywrightError` works without Playwright installed."""

logger = logging.getLogger("ScraperBase")


def parse_platform_and_handle(url: str) -> Tuple[str, str]:
    """
    Extracts platform identifier and username handle from a social profile URL.
    Platforms: "twitter", "meta", "meta_fb", "auto"
    """
    url = url.strip()

    tw = re.search(r"(?:twitter\.com|x\.com)/([a-zA-Z0-9_]{1,25})", url)
    if tw:
        return "twitter", tw.group(1)

    ig = re.search(r"instagram\.com/([a-zA-Z0-9_\.]{1,30})", url)
    if ig:
        return "meta", ig.group(1)

    fb = re.search(r"(?:facebook\.com|fb\.com)/([a-zA-Z0-9_\.]{1,50})", url)
    if fb:
        return "meta_fb", fb.group(1)

    # Generic fallback
    clean = url.replace("https://", "").replace("http://", "").split("/")[0].replace("@", "")
    return "auto", clean


COUNT = r"(\d[\d,.]*\s*[KMB]?)"


def parse_count(text: str) -> Optional[int]:
    """'1.2K', '3M' or '450,000' as a number, or None when it isn't one."""
    m = re.fullmatch(r"\s*(\d[\d,.]*?)[.,]?\s*([KMB]?)\s*", text, re.IGNORECASE)
    if not m:
        return None
    scale = {"": 1, "K": 1_000, "M": 1_000_000, "B": 1_000_000_000}[m.group(2).upper()]
    try:
        return round(float(m.group(1).replace(",", "")) * scale)
    except ValueError:
        return None


def find_count(text: Optional[str], label: str) -> Optional[int]:
    """The number written in front of `label`, as in '863K Followers'."""
    m = re.search(rf"{COUNT}\s*{label}\b", text or "", re.IGNORECASE)
    return parse_count(m.group(1)) if m else None


def blank_profile(handle: str, platform: str) -> Dict[str, Any]:
    """Nothing read yet. None means "the page didn't show it", so 0 always means a real zero."""
    fields = ("display_name", "bio", "external_url", "avatar_url", "followers", "following", "post_count",
              "verified", "has_profile_pic", "bio_length", "description_length", "account_age_days")
    return {"username": handle, "platform": platform, "posts": [], **dict.fromkeys(fields)}


class ProfileScraper(ABC):
    """One scraper per platform: `scrape(url)` returns the standardised profile features."""

    async def scrape(self, url: str) -> Dict[str, Any]:
        _, handle = parse_platform_and_handle(url)
        return await self._scrape(url, handle)

    @abstractmethod
    async def _scrape(self, url: str, handle: str) -> Dict[str, Any]:
        ...


async def first_match(page, selector: str):
    """First locator matching `selector`, or None if nothing matches or Playwright errors."""
    try:
        loc = page.locator(selector).first
        return loc if await loc.count() > 0 else None
    except PlaywrightError as e:
        logger.debug("locator failed for %r: %s", selector, e)
        return None


async def safe_text(page, selector: str) -> Optional[str]:
    """inner_text of the first match, or None."""
    loc = await first_match(page, selector)
    if loc is None:
        return None
    try:
        return await loc.inner_text()
    except PlaywrightError as e:
        logger.debug("inner_text failed for %r: %s", selector, e)
        return None


async def safe_attr(page, selector: str, attr: str) -> Optional[str]:
    """Attribute of the first match, or None."""
    loc = await first_match(page, selector)
    if loc is None:
        return None
    try:
        return await loc.get_attribute(attr)
    except PlaywrightError as e:
        logger.debug("get_attribute(%s) failed for %r: %s", attr, selector, e)
        return None
