"""Bounded recognition of explicit pilot symbol tokens, not a full asset resolver."""
import re


def conflicting_pilot_symbols(question, selected_symbol, aliases):
    """Recognize whole registered tokens in ordinary RU/EN questions.

    Unknown symbols, company names and unsupported aliases are not resolved here.
    Dedicated comparison requests must be handled by their existing parser first.
    """
    if not isinstance(question, str) or len(question) > 1600:
        raise ValueError("invalid native scope question")
    names = sorted(aliases, key=lambda name: (-len(name), name))
    pattern = r"(?<!\w)(?ai:" + "|".join(map(re.escape, names)) + r")(?!\w)"
    mentioned = {aliases[m.group().upper()] for m in re.finditer(pattern, question)}
    return tuple(sorted(mentioned - {selected_symbol}))
