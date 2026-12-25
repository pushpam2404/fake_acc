import os
import re
import logging
from urllib.parse import urlsplit
from typing import List, Dict, Any, Optional
import numpy as np
import importlib
from sklearn.feature_extraction.text import TfidfVectorizer

from backend.scam_signs import identity_signs, text_signs

# Setup logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("ContentAnalyser")

# Lazy-load neural SentenceTransformer model (all-MiniLM-L6-v2)
_embedding_model = None

def get_embedding_model():
    """Loads the 384-dimensional dense neural embedding model."""
    global _embedding_model
    # The model needs about 330 MB, which does not fit in Render's free 512 MB. Captions use TF-IDF there.
    if os.environ.get("RENDER"):
        return False
    if _embedding_model is None:
        try:
            logger.info("Initializing SentenceTransformer neural model (all-MiniLM-L6-v2)...")
            st_module = importlib.import_module("sentence_transformers")
            SentenceTransformer = getattr(st_module, "SentenceTransformer")
            _embedding_model = SentenceTransformer('all-MiniLM-L6-v2')
            logger.info("SentenceTransformer model loaded successfully.")
        except Exception as e:
            logger.warning(f"SentenceTransformer fallback: {e}")
            _embedding_model = False
    return _embedding_model


KNOWN_HOSTS = {"threads.net", "threads.com", "instagram.com", "youtube.com", "youtu.be", "facebook.com", "x.com",
               "twitter.com", "linkedin.com"}
# Not wa.me: honest shops link their WhatsApp number there.
CHAT_HOSTS = {"t.me", "telegram.me"}
SHORTENER_HOSTS = {"bit.ly", "tinyurl.com", "is.gd", "cutt.ly", "shorturl.at", "rb.gy"}
RISKY_ENDINGS = {"xyz", "top", "ru", "click", "link", "cfd", "gq", "work"}


def _host(url: str) -> str:
    return (urlsplit(url if "://" in url else f"//{url}").hostname or "").lower()


def _is_on(host: str, sites: set) -> bool:
    """True for the site itself or a subdomain, so phoenix.com is not taken for x.com."""
    return any(host == site or host.endswith(f".{site}") for site in sites)


def cosine_similarity(vec1: np.ndarray, vec2: np.ndarray) -> float:
    """Calculates cosine similarity between two 1D numpy vectors."""
    dot = np.dot(vec1, vec2)
    norm1 = np.linalg.norm(vec1)
    norm2 = np.linalg.norm(vec2)
    if norm1 == 0 or norm2 == 0:
        return 0.0
    return float(dot / (norm1 * norm2))


def clean_user_caption(raw_text: str) -> str:
    """
    Strips automated social platform accessibility boilerplate from alt text.
    Ensures that platform metadata (e.g. 'Video by X on July 06, 2026. May be an image...')
    is not falsely treated as bot caption syndication.
    """
    if not raw_text:
        return ""
    text = raw_text.strip()
    # Remove "Video by X on Date." / "Photo by X on Date."
    text = re.sub(r"(?i)\b(video|photo|reel)\s+by\s+[^\.]+\s+on\s+[a-zA-Z0-9,\s]+\.?", "", text)
    # Remove "May be an image of..." / "May be a meme of..."
    text = re.sub(r"(?i)\bmay\s+be\s+an?\s+(image|photo|video|meme)\s+of\s+[^\.]*", "", text)
    # Remove "No photo description available"
    text = re.sub(r"(?i)\bno\s+photo\s+description\s+available\.?", "", text)
    # Remove generic filler "Public media post from @X"
    text = re.sub(r"(?i)\bpublic\s+media\s+post\s+from\s+@[a-zA-Z0-9_\.]+", "", text)
    return text.strip()


def analyze_caption_similarity(captions: List[str]) -> Dict[str, Any]:
    """
    Analyzes semantic and lexical similarity across multiple post captions.
    Uses cleaned human text to prevent platform accessibility metadata false positives.
    """
    cleaned = [clean_user_caption(c) for c in captions]
    valid_captions = [c for c in cleaned if len(c) >= 6]

    # If the user did not write repeated manual captions (typical of personal videos/reels)
    if len(valid_captions) < 2:
        return {
            "similarity_score": 0.0,
            "verdict": "Not enough written captions to compare.",
            "is_repetitive": False,
            "method": "clean_visual_media"
        }

    model = get_embedding_model()

    if model:
        try:
            embeddings = model.encode(valid_captions)
            similarities = []
            for i in range(len(embeddings)):
                for j in range(i + 1, len(embeddings)):
                    sim = cosine_similarity(embeddings[i], embeddings[j])
                    similarities.append(max(0.0, float(sim)))

            avg_similarity = float(np.mean(similarities)) if similarities else 0.0
            similarity_pct = round(avg_similarity * 100, 1)

            if similarity_pct >= 80.0:
                verdict = f"Captions are nearly identical ({similarity_pct}% alike), as when posts are copied automatically."
                is_repetitive = True
            elif similarity_pct >= 60.0:
                verdict = f"Captions are very alike ({similarity_pct}%)."
                is_repetitive = True
            else:
                verdict = f"Captions differ from each other ({similarity_pct}% alike)."
                is_repetitive = False

            return {
                "similarity_score": similarity_pct,
                "verdict": verdict,
                "is_repetitive": is_repetitive,
                "method": "SentenceTransformer Neural Model (all-MiniLM-L6-v2, 384-dim)"
            }
        except Exception as e:
            logger.warning(f"Neural embedding calculation notice, using TF-IDF fallback: {e}")

    # High-performance TF-IDF fallback
    try:
        vec = TfidfVectorizer(ngram_range=(1, 2), stop_words="english", min_df=1)
        tfidf_matrix = vec.fit_transform(valid_captions).toarray()

        similarities = []
        for i in range(len(tfidf_matrix)):
            for j in range(i + 1, len(tfidf_matrix)):
                sim = cosine_similarity(tfidf_matrix[i], tfidf_matrix[j])
                similarities.append(max(0.0, float(sim)))

        avg_similarity = float(np.mean(similarities)) if similarities else 0.0
        similarity_pct = round(avg_similarity * 100, 1)

        return {
            "similarity_score": similarity_pct,
            "verdict": f"Captions are {similarity_pct}% alike.",
            "is_repetitive": similarity_pct >= 50.0,
            "method": "TF-IDF N-Gram Vectorizer"
        }
    except Exception:
        return {
            "similarity_score": 0.0,
            "verdict": "Captions could not be compared.",
            "is_repetitive": False,
            "method": "Lexical Fallback"
        }


def analyze_multimodal_content(
    bio: str,
    external_url: Optional[str],
    posts: List[Dict[str, Any]],
    avatar_url: Optional[str] = None,
    username: Optional[str] = None,
    display_name: Optional[str] = None,
    followers: Optional[int] = None,
    verified: Optional[int] = None,
) -> Dict[str, Any]:
    """Scam signs in the bio, name, link and captions, as one score from 0 to 100."""
    total_threat_points = 0
    phishing_indicators = []
    forensic_reasons = []

    for sign in identity_signs(username, display_name, bio, followers, verified):
        total_threat_points += sign.points
        phishing_indicators.append(sign.sentence)
        forensic_reasons.append(sign.sentence)

    for sign in text_signs(bio):
        total_threat_points += sign.points
        phishing_indicators.append(f"The bio has words linked to {sign.category}: '{sign.matched}'")
        forensic_reasons.append(f"The bio has {sign.sentence}")

    # 5. Analyze External Link URL (Whitelists safe first-party social platforms)
    outbound_link_audit = {
        "url": external_url,
        "risk_level": "SAFE",
        "is_shortened": False,
        "flag": None
    }
    if external_url:
        host = _host(external_url)
        is_telegram = _is_on(host, CHAT_HOSTS)
        is_shortener = _is_on(host, SHORTENER_HOSTS)
        is_risky_tld = host.rsplit(".", 1)[-1] in RISKY_ENDINGS

        if _is_on(host, KNOWN_HOSTS):
            outbound_link_audit["risk_level"] = "SAFE"
            outbound_link_audit["flag"] = "Link to a profile on a well-known site"
        elif is_telegram or is_shortener or is_risky_tld:
            total_threat_points += 30
            outbound_link_audit["risk_level"] = "HIGH"
            outbound_link_audit["is_shortened"] = is_shortener
            outbound_link_audit["flag"] = "Telegram redirect or shortened link"
            phishing_indicators.append(f"The link goes through a risky redirect ({external_url})")
            forensic_reasons.append("The link in the bio is shortened or goes somewhere that cannot be checked.")
        else:
            outbound_link_audit["risk_level"] = "LOW"

    # 6. Analyze Post Captions & Content
    captions = [p.get("caption", "") for p in posts]
    similarity_analysis = analyze_caption_similarity(captions)

    if similarity_analysis["is_repetitive"]:
        total_threat_points += 35
        forensic_reasons.append(similarity_analysis["verdict"])
        phishing_indicators.append(f"Captions across posts are {similarity_analysis['similarity_score']}% alike")

    # Scan individual post captions for threats (using cleaned text)
    post_threat_hits = 0
    for idx, post in enumerate(posts):
        for sign in text_signs(clean_user_caption(post.get("caption", ""))):
            post_threat_hits += 1
            total_threat_points += sign.points // 2
            phishing_indicators.append(f"Post #{idx+1} has words linked to {sign.category}: '{sign.matched}'")

    if post_threat_hits > 0:
        forensic_reasons.append(f"Found {post_threat_hits} warning signs in the post captions.")

    # 7. Avatar Assessment
    # Only described here: the Instagram and Facebook model already weighs the picture.
    has_avatar = bool(avatar_url and "default" not in avatar_url.lower() and "placeholder" not in avatar_url.lower())

    # Compute Normalized Content Risk Score (0 - 100)
    content_risk_score = min(100.0, max(0.0, float(total_threat_points)))

    if content_risk_score >= 60:
        phishing_threat_level = "CRITICAL"
    elif content_risk_score >= 35:
        phishing_threat_level = "ELEVATED"
    elif content_risk_score >= 15:
        phishing_threat_level = "MODERATE"
    else:
        phishing_threat_level = "LOW"

    if not forensic_reasons:
        forensic_reasons = ["The pictures, posts and identity we checked look authentic."]

    return {
        "content_risk_score": round(content_risk_score, 2),
        "phishing_threat_level": phishing_threat_level,
        "phishing_indicators": phishing_indicators,
        "caption_similarity": similarity_analysis,
        "outbound_link_audit": outbound_link_audit,
        "has_avatar": has_avatar,
        "forensic_reasons": forensic_reasons,
        "posts_analyzed": len(posts)
    }
