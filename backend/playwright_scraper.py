"""
playwright_scraper.py
======================
Platform router — delegates scraping to the correct platform-specific module.

Routing:
  twitter / x.com  →  twitter_scraper.scrape_twitter()
  instagram        →  instagram_scraper.scrape_instagram()
  facebook / fb    →  facebook_scraper.scrape_facebook()
"""

import logging
from typing import Dict, Any

from backend.facebook_scraper import FacebookScraper
from backend.instagram_scraper import InstagramScraper
from backend.scraper_base import ProfileScraper, parse_platform_and_handle
from backend.twitter_scraper import TwitterScraper

logger = logging.getLogger("PlaywrightScraper")

SCRAPERS: Dict[str, ProfileScraper] = {
    "twitter": TwitterScraper(),
    "meta_fb": FacebookScraper(),
    "meta": InstagramScraper(),
}


async def scrape_with_playwright(url: str) -> Dict[str, Any]:
    """
    Main entry point — routes to the correct platform scraper.
    All platform scrapers return a standardised dict with the same keys.
    """
    platform, handle = parse_platform_and_handle(url)
    logger.info(f"Routing scrape request: platform={platform}, handle=@{handle}")

    scraper = SCRAPERS.get(platform)
    if scraper:
        return await scraper.scrape(url)

    # Unknown platform — return minimal safe default
    logger.warning(f"Unknown platform for URL: {url}")
    return {
        "username": handle,
        "platform": "auto",
        "display_name": None,
        "bio": "",
        "external_url": None,
        "avatar_url": None,
        "followers": 0,
        "following": 0,
        "post_count": 0,
        "has_profile_pic": 0,
        "bio_length": 0,
        "posts": [],
        "scrape_success": False,
        "scraper_engine": "Unknown platform",
    }
