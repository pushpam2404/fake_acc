import os
import sys


def is_hosted() -> bool:
    """True on a shared server, where a saved login would be used by every visitor."""
    return bool(os.environ.get("RENDER")) or (
        sys.platform.startswith("linux") and not os.environ.get("DISPLAY")
    )
