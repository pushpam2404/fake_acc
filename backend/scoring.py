"""Single entry point for turning account features into a scored result."""
from typing import Any, TypedDict

from models.predict import predict


class AnalyzeResult(TypedDict, total=False):
    platform: str
    risk_score: float
    classification: str
    confidence: float
    reasons: list[str]


class ScoringError(Exception):
    """The model could not score the account (e.g. missing model artifact)."""


def _sanitize(res: dict) -> dict:
    """Convert numpy scalars to plain floats so the result is JSON-encodable."""
    for key in ("risk_score", "confidence"):
        if key in res:
            res[key] = float(res[key])
    return res


def score_account(features: dict[str, Any]) -> AnalyzeResult:
    """Score one account. `features` may carry a "platform" key (default "auto");
    None values are dropped so predict() can derive missing ratios.
    Raises ScoringError when the model reports an error."""
    inputs = {k: v for k, v in features.items() if v is not None}
    platform = inputs.pop("platform", "auto")
    result = predict(inputs, platform=platform)
    if "error" in result:
        raise ScoringError(result["error"])
    return _sanitize(result)  # type: ignore[return-value]
