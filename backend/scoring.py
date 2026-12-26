"""Single entry point for turning account features into a scored result."""
from typing import Any, TypedDict

from backend.scam_signs import identity_signs
from models.predict import classify, confidence, predict


class AnalyzeResult(TypedDict, total=False):
    platform: str
    risk_score: float
    classification: str
    confidence: float
    reasons: list[str]


class ScoringError(Exception):
    """The account could not be scored."""


def score_numbers(features: dict[str, Any]) -> AnalyzeResult:
    """The model's score on its own. `features` may carry a "platform" key (default "auto").
    None means unknown. Without both followers and following there is nothing to judge."""
    known = {k: v for k, v in features.items() if v is not None}
    if "followers" not in known or "following" not in known:
        raise ScoringError("Followers and following are both needed for a score.")
    result = predict(known, platform=known.pop("platform", "auto"))
    if "error" in result:
        raise ScoringError(result["error"])
    return result  # type: ignore[return-value]


def score_account(features: dict[str, Any]) -> AnalyzeResult:
    """The model's score, raised when the username borrows a known name."""
    result = score_numbers(features)
    signs = identity_signs(features.get("username"), followers=features.get("followers"), verified=features.get("verified"))
    if signs:
        add_content_risk(result, sum(sign.points for sign in signs))
        result["reasons"][:0] = [f"In the name: {sign.sentence}" for sign in signs]
    return result


# Wording alone can make an account suspicious but never fake: at most this much of the remaining doubt.
CONTENT_WEIGHT = 0.6


def add_content_risk(result: dict[str, Any], content_risk: float) -> None:
    """Raise the risk for warning signs in the bio, posts and links. Finding none doesn't lower it:
    a clean bio is easy to write."""
    doubt = (1 - result["risk_score"] / 100) * (1 - CONTENT_WEIGHT * content_risk / 100)
    risk = round(100 * (1 - doubt), 2)
    result.update(risk_score=risk, multimodal_risk_score=risk, classification=classify(risk), confidence=confidence(risk, result["platform"]))
