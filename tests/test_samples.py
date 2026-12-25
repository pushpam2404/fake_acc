import re
from pathlib import Path

from backend.seed_cases import SEED_CASES


def test_frontend_marks_every_seeded_case_as_a_sample():
    source = Path(__file__).parents[1].joinpath("frontend/src/cases/SampleTag.tsx").read_text()
    marked = set(re.findall(r"^  '(.+)',$", source, re.M))
    assert marked == {f"{c['handle']} {c['risk_score']}" for c in SEED_CASES}
