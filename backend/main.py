import sys
import os
import io
import logging
import pandas as pd
from contextlib import asynccontextmanager
from fastapi import FastAPI, HTTPException, UploadFile, File
from fastapi.concurrency import run_in_threadpool
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

# Append root directory to path to allow importing from the models directory
sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), '..')))

from backend.schemas import (
    AccountFeatures, AnalyzeResponse, BatchRequest, ReportRequest, UrlRequest,
    SessionCaptureRequest, SessionImportRequest, SessionStatusResponse, PlatformSessionInfo,
)
from backend.scoring import ScoringError, add_content_risk, score_account
from backend.scraper_base import parse_platform_and_handle
from models.features import RAW_COLUMNS
from models.predict import resolve_platform
from backend.report_generator import build_pdf_report
from backend.session_manager import get_all_session_status, save_session, revoke_session, parse_and_import_session
from fastapi.responses import StreamingResponse
from backend.content_analyser import analyze_multimodal_content
from backend.osint_scraper import scrape_profile_data
from backend.playwright_scraper import scrape_with_playwright
from backend.cases import router as cases_router, create_tables
from backend.seed_cases import seed_cases

logger = logging.getLogger("api")


@asynccontextmanager
async def lifespan(app: FastAPI):
    """On startup: ensure DB tables exist and seed mock cases if empty."""
    create_tables()
    seed_cases()
    yield



app = FastAPI(
    title="SIH1775 Fake Account Detector API",
    description="Live dual-platform inference API powered by tuned XGBoost and SHAP explainability.",
    version="2.0.0",
    lifespan=lifespan,
)

# CORS Middleware (Mandatory for React Frontend Integration)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include the escalation cases router
app.include_router(cases_router)

@app.post("/analyze", response_model=AnalyzeResponse)
def analyze(features: AccountFeatures):
    try:
        result = score_account(features.model_dump())
    except ScoringError as e:
        raise HTTPException(status_code=422, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Prediction failed: {str(e)}")
    return result


@app.post("/analyze/batch")
def analyze_batch(payload: BatchRequest):
    results = []
    for acc in payload.accounts:
        try:
            results.append(score_account(acc.model_dump()))
        except Exception as e:
            results.append({"error": str(e)})
    return {"results": results}

@app.post("/analyze/batch/csv")
async def analyze_batch_csv(file: UploadFile = File(...)):
    if not file.filename.endswith('.csv'):
        raise HTTPException(status_code=400, detail="Invalid file format. CSV file required.")
        
    content = await file.read()
    try:
        df = pd.read_csv(io.BytesIO(content))
        platform = resolve_platform(dict.fromkeys(df.columns))

        results = []
        for i, row in enumerate(df.to_dict("records"), 1):
            # A blank cell is unknown, not zero.
            features = {k: v for k, v in row.items() if pd.notna(v)}
            account_id = features.get("username", features.pop("account_id", f"row {i}"))
            features["platform"] = platform

            try:
                results.append({**score_account(features), "account_id": str(account_id)})
            except Exception as e:
                results.append({"account_id": str(account_id), "error": str(e)})
                
        return {"results": results}
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Failed to process CSV: {str(e)}")

@app.post("/analyze/report")
def export_report(payload: ReportRequest):
    try:
        pdf_bytes = build_pdf_report(payload.username, payload.features, payload.prediction)
        return StreamingResponse(
            io.BytesIO(pdf_bytes),
            media_type="application/pdf",
            headers={"Content-Disposition": f"attachment; filename=ITBP_Forensic_Report_{payload.username}.pdf"}
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to generate report: {str(e)}")

async def _read_profile(url: str) -> dict:
    """What the page showed. Anything it didn't show is None. X and Facebook have one reader each;
    Instagram has a second try through Instaloader."""
    try:
        profile = await scrape_with_playwright(url)
    except Exception as e:
        logger.warning("Could not read %s: %s", url, e)
        profile = {}
    if profile.get("followers") is None or profile.get("following") is None:
        second = await run_in_threadpool(scrape_profile_data, url)
        profile = {**profile, **{k: v for k, v in second.items() if v is not None}}
    return profile


def _add_content(result: dict, profile: dict) -> None:
    """Check the bio, posts, name and links that were read, and fold them into `result` in place."""
    content = analyze_multimodal_content(
        bio=profile.get("bio") or "",
        external_url=profile.get("external_url"),
        posts=profile.get("posts") or [],
        avatar_url=profile.get("avatar_url"),
        username=profile["username"],
        display_name=profile.get("display_name"),
        followers=profile["followers"],
        post_count=profile.get("post_count"),
    )
    result["content_analysis"] = content
    add_content_risk(result, content["content_risk_score"])
    for finding in reversed(content["forensic_reasons"]):
        if content["content_risk_score"] > 0:
            result["reasons"].insert(0, f"In the posts and bio: {finding}")


@app.post("/analyze/url")
async def analyze_url(payload: UrlRequest):
    """Read a public profile and score it. When the page doesn't show both followers and following,
    `classification` is null and `raw_features` holds whatever was read."""
    platform, handle = parse_platform_and_handle(payload.url)
    if platform == "auto":
        raise HTTPException(status_code=400, detail="That is not an Instagram, X or Facebook profile link.")

    profile = {"username": handle, **await _read_profile(payload.url)}
    model_platform = "twitter" if platform == "twitter" else "meta"
    features = {k: profile.get(k) for k in ("username", *RAW_COLUMNS[model_platform])}
    page = {
        "username": handle,
        "raw_features": {**features, "platform": model_platform},
        **{k: profile.get(k) for k in ("display_name", "posts", "avatar_url", "bio", "external_url")},
    }
    try:
        result = score_account(page["raw_features"])
    except ScoringError:
        return {**page, "platform": model_platform, "risk_score": None, "classification": None,
                "confidence": None, "reasons": []}
    _add_content(result, profile)
    return {**result, **page}


@app.post("/analyze/deep")
async def analyze_deep(payload: UrlRequest):
    """Alias for deep Playwright multimodal audit."""
    return await analyze_url(payload)


# ============================================================================
# SESSION MANAGEMENT ENDPOINTS
# ============================================================================

@app.get("/session/status", response_model=SessionStatusResponse)
def session_status():
    """
    Returns which platforms have active saved sessions.
    Used by the frontend Settings panel to show connection status.
    """
    raw = get_all_session_status()
    return SessionStatusResponse(
        twitter=PlatformSessionInfo(**raw["twitter"]),
        instagram=PlatformSessionInfo(**raw["instagram"]),
        facebook=PlatformSessionInfo(**raw["facebook"]),
    )


@app.post("/session/capture")
async def session_capture(payload: SessionCaptureRequest):
    """
    Launches a VISIBLE (non-headless) Playwright Chromium browser window.
    The user logs in to the platform manually (handles 2FA/CAPTCHA themselves).
    Once login is detected, the session is saved and the browser closes.

    The user's PASSWORD is never stored — only the browser session cookies.
    """
    from playwright.async_api import async_playwright
    import asyncio

    platform = payload.platform
    login_urls = {
        "twitter": "https://x.com/i/flow/login",
        "instagram": "https://www.instagram.com/accounts/login/",
        "facebook": "https://www.facebook.com/login/",
    }
    success_domains = {
        "twitter": "x.com",
        "instagram": "instagram.com",
        "facebook": "facebook.com",
    }
    # Patterns that indicate a successful login (not on a login/flow page)
    login_complete_patterns = {
        "twitter": lambda url: "x.com" in url and "/login" not in url and "/flow" not in url,
        "instagram": lambda url: "instagram.com" in url and "/login" not in url and "/accounts" not in url,
        "facebook": lambda url: "facebook.com" in url and "/login" not in url and "/checkpoint" not in url,
    }

    # Check if running in a headless cloud environment without a display
    is_headless_cloud = bool(os.environ.get("RENDER")) or (sys.platform.startswith("linux") and not os.environ.get("DISPLAY"))
    if is_headless_cloud:
        raise HTTPException(
            status_code=400,
            detail=(
                "Interactive browser login is only available when running the backend locally on your computer (localhost:8000). "
                "Cloud deployments (like Render) run headlessly without a desktop display to open a pop-up browser window."
            ),
        )

    try:
        async with async_playwright() as p:
            browser = await p.chromium.launch(
                headless=False,   # VISIBLE window — user logs in themselves
                args=["--no-sandbox", "--disable-setuid-sandbox"],
            )
            context = await browser.new_context(
                viewport={"width": 1100, "height": 800},
                user_agent=(
                    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
                    "AppleWebKit/537.36 (KHTML, like Gecko) "
                    "Chrome/122.0.0.0 Safari/537.36"
                ),
            )
            page = await context.new_page()
            await page.goto(login_urls[platform])

            # Wait up to 3 minutes for the user to log in
            is_logged_in = login_complete_patterns[platform]
            timeout = 180  # seconds
            interval = 2
            elapsed = 0
            while elapsed < timeout:
                await asyncio.sleep(interval)
                elapsed += interval
                current_url = page.url
                if is_logged_in(current_url):
                    # Give the page a moment to fully load cookies
                    await asyncio.sleep(2)
                    break
            else:
                await browser.close()
                raise HTTPException(
                    status_code=408,
                    detail=f"Login timeout: user did not complete {platform} login within 3 minutes."
                )

            # Save the full browser session state (cookies + localStorage)
            storage_state = await context.storage_state()
            await browser.close()

        path = save_session(platform, storage_state)
        cookie_count = len(storage_state.get("cookies", []))
        return {
            "status": "captured",
            "platform": platform,
            "cookies_saved": cookie_count,
            "session_path": path,
            "message": f"Session captured for {platform}. {cookie_count} cookies saved. Future scans will use this session."
        }

    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Session capture failed: {str(e)}")


@app.post("/session/revoke")
def session_revoke(payload: SessionCaptureRequest):
    """
    Deletes the saved session for a platform.
    The user will need to reconnect before scraping that platform again.
    """
    deleted = revoke_session(payload.platform)
    return {
        "status": "revoked" if deleted else "not_found",
        "platform": payload.platform,
        "message": f"Session for {payload.platform} {'deleted' if deleted else 'was not found'}."
    }


@app.post("/session/import")
def session_import(payload: SessionImportRequest):
    """
    Directly imports session cookies, storageState JSON, or a raw session token.
    Allows authenticating cloud-hosted backend instances (e.g. Render) where
    interactive GUI pop-up windows cannot be opened.
    """
    try:
        res = parse_and_import_session(payload.platform, payload.data)
        return res
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to import session: {str(e)}")


@app.get("/health")
def health():
    return {"status": "ok", "message": "Backend, ML Models, and Playwright Multimodal Engine are online."}


# Mount built React frontend if dist directory exists
FRONTEND_DIST_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', 'frontend', 'dist'))
if os.path.exists(FRONTEND_DIST_DIR):
    app.mount("/", StaticFiles(directory=FRONTEND_DIST_DIR, html=True), name="frontend")
