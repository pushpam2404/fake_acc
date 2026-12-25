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
from backend.scraper_base import ProfileScraper, blank_profile, parse_platform_and_handle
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

    return blank_profile(handle, "auto")
