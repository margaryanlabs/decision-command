"""Verify derived activation claims against a freshly replayed Market Brief."""
from .challenge import evaluate
from .hypothesis_book import build


def verify(stored, rebuilt, *, require_all=False):
    """Legacy archives may lack new fields; never synthesize a past publication."""
    expected = {
        "market_regime": lambda: rebuilt["market_regime"],
        "challenge_assessment": lambda: evaluate(rebuilt),
        "hypothesis_book": lambda: build(rebuilt),
    }
    for field, calculate in expected.items():
        if field not in stored:
            if require_all:
                raise ValueError("missing activation receipt: " + field)
            continue
        if stored[field] != calculate():
            raise ValueError("activation computation mismatch: " + field)
