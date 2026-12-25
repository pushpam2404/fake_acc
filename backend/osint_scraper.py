"""Second try for Instagram: Instaloader's public lookup, for when the page itself shows no counts."""
import logging

import instaloader

from backend.scraper_base import parse_platform_and_handle

logger = logging.getLogger("OSINT_Scraper")


def scrape_profile_data(url: str) -> dict:
    """What Instaloader can see, or {} when it's refused or the link isn't Instagram."""
    platform, handle = parse_platform_and_handle(url)
    if platform != "meta":
        return {}
    loader = instaloader.Instaloader(
        max_connection_attempts=1, request_timeout=4.0, fatal_status_codes=[429, 401, 403, 404], quiet=True,
    )
    try:
        profile = instaloader.Profile.from_username(loader.context, handle)
        return {
            "followers": profile.followers,
            "following": profile.followees,
            "post_count": profile.mediacount,
            "display_name": profile.full_name,
            "bio": profile.biography or "",
            "bio_length": len(profile.biography or ""),
        }
    except Exception as e:
        logger.warning("Instaloader could not read @%s: %s", handle, e)
        return {}
