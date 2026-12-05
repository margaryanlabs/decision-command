"""Explicit evaluation roster; absent responses must remain in the denominator."""
import re


def evaluation_roster(expected, observed, *, max_models=32):
    """Return sorted participant IDs, or reject an inconsistent declared roster."""
    valid = lambda value: isinstance(value, str) and re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9_:-]{0,79}", value) is not None
    if type(max_models) is not int or not 1 <= max_models <= 32:
        raise ValueError("invalid benchmark roster limit")
    if not isinstance(observed, (list, tuple, set, frozenset, dict)) or not all(valid(x) for x in observed):
        raise ValueError("invalid observed benchmark roster")
    actual = set(observed)
    if expected is None:
        if not actual or len(actual) > max_models or not all(valid(x) for x in actual):
            raise ValueError("invalid observed benchmark roster")
        return sorted(actual)
    if (not isinstance(expected, list) or not 1 <= len(expected) <= max_models
            or not all(valid(x) for x in expected) or len(set(expected)) != len(expected)):
        raise ValueError("invalid declared benchmark roster")
    if not actual <= set(expected):
        raise ValueError("response from undeclared benchmark model")
    return sorted(expected)
