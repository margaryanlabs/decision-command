"""UHI-002B: conservative local intent and actor-scoped context planning.

Exact local patterns are a narrow capability, not a universal NLU model.
Never export text or use a chart selection as proof of intent.
"""
from dataclasses import dataclass
from enum import Enum
import re
from .unified_intelligence_policy import Coverage

class Intent(str, Enum):
    AUTO = "auto"
    GENERAL = "general"
    FINANCIAL = "financial"

class Target(str, Enum):
    NEEDS_INTENT = "needs_intent"
    GENERAL_ENGINE_REQUIRED = "general_engine_required"
    NEEDS_INSTRUMENT = "needs_instrument"
    FINANCIAL_ENGINE_REQUIRED = "financial_engine_required"
    NATIVE_PILOT = "native_pilot"
    SCOPE_CONFLICT = "scope_conflict"
    CONTEXT_REQUIRED = "context_required"

GENERAL = re.compile(r"(?:hi|hello|hey|good morning|good evening|thank you|thanks|how are you|привет|здравствуй(?:те)?|доброе утро|добрый вечер|спасибо|как дела)[.!?]*", re.I)
FOLLOWUP = re.compile(r"(?:why|explain|what next|tell me more|почему|объясни|что дальше|подробнее)[.!?]*", re.I)
CONCEPT = re.compile(r"(?:what is (?:inflation|deflation|compound interest|diversification|a bond|an etf)|что такое (?:инфляция|дефляция|сложный процент|диверсификация|облигация|etf))[.!?]*", re.I)
MARKET = re.compile(r"(?:analyze|price of|market overview of|trend of|risk of|анализ|проанализируй|цена|обзор|тренд|риск) ([A-Za-z0-9]{1,20})[.!?]*", re.I)
# Reject user-supplied history delimiters at this new boundary.
LABELS = ("Previous question / Предыдущий вопрос:", "Current question / Текущий вопрос:")

@dataclass(frozen=True)
class PriorTurn:
    symbol: str
    question: str

@dataclass(frozen=True)
class TurnPlan:
    target: Target
    coverage: Coverage
    symbol: str | None = None
    use_previous: bool = False

def clean_question(question):
    if (not isinstance(question, str) or not 1 <= len(question.strip()) <= 1600
            or len(question) > 1600 or any(label.casefold() in question.casefold() for label in LABELS)):
        raise ValueError("INVALID_TURN")
    return question.strip()

def is_followup(question):
    return FOLLOWUP.fullmatch(clean_question(question)) is not None

def prior_topic_candidate(question):
    """A prior topic must be a substantive turn, not a greeting/concept/follow-up."""
    try:
        text = clean_question(question)
    except ValueError:
        return False
    return not any(pattern.fullmatch(text) for pattern in (GENERAL, CONCEPT, FOLLOWUP))

def prior_from_history(rows, *, locale, pilot_symbols, validate_native):
    # Reconstruct only an uninterrupted, explicitly linked, completed chain.
    if not rows or len(rows) > 20:
        return None
    latest = rows[-1]
    if not isinstance(latest, dict) or latest.get("symbol") not in pilot_symbols:
        return None
    symbol = latest["symbol"]
    chain = []
    for row in reversed(rows):
        if (not isinstance(row, dict) or row.get("state") != "complete"
                or row.get("locale") != locale or row.get("symbol") != symbol
                or "reply" not in row):
            return None
        try:
            question = clean_question(row.get("question"))
        except ValueError:
            return None
        chain.append(row)
        if prior_topic_candidate(question):
            for member in reversed(chain):
                validate_native(member["reply"])
            return PriorTurn(symbol, question)
        if not is_followup(question) or row.get("include_previous") is not True:
            return None
    return None

def plan_turn(question, intent, symbol, *, pilot_symbols, prior=None):
    current = clean_question(question)
    if (not isinstance(intent, Intent)
            or (symbol is not None and (not isinstance(symbol, str)
                or not 1 <= len(symbol) <= 80 or symbol != symbol.strip()))):
        raise ValueError("INVALID_TURN")
    if intent is Intent.GENERAL or (intent is Intent.AUTO and GENERAL.fullmatch(current)):
        return TurnPlan(Target.GENERAL_ENGINE_REQUIRED, Coverage.GAP)
    if is_followup(current):
        if prior is None:
            return TurnPlan(Target.CONTEXT_REQUIRED, Coverage.GAP)
        if (not isinstance(prior, PriorTurn) or prior.symbol not in pilot_symbols
                or (symbol is not None and symbol != prior.symbol)):
            return TurnPlan(Target.SCOPE_CONFLICT, Coverage.GAP)
        if not prior_topic_candidate(prior.question):
            return TurnPlan(Target.CONTEXT_REQUIRED, Coverage.GAP)
        return TurnPlan(Target.NATIVE_PILOT, Coverage.PARTIAL, prior.symbol, True)
    if CONCEPT.fullmatch(current):
        # Conceptual finance is not a market snapshot; never inherit chart scope.
        return TurnPlan(Target.FINANCIAL_ENGINE_REQUIRED, Coverage.GAP)
    # Share the dedicated Native comparison parser instead of rejecting a
    # legitimate peer as a conflicting single-instrument request.
    from .cross_market import comparison_request, explicit_comparison, SYMBOLS
    if explicit_comparison(current):
        if symbol is None:
            return TurnPlan(Target.NEEDS_INSTRUMENT, Coverage.GAP)
        if symbol not in pilot_symbols or symbol not in SYMBOLS:
            return TurnPlan(Target.FINANCIAL_ENGINE_REQUIRED, Coverage.GAP, symbol)
        comparison = comparison_request(current, symbol)
        if comparison.reason == "ANCHOR_MISMATCH":
            return TurnPlan(Target.SCOPE_CONFLICT, Coverage.GAP)
        if comparison.reason is not None or comparison.peer not in pilot_symbols:
            return TurnPlan(Target.FINANCIAL_ENGINE_REQUIRED, Coverage.GAP, symbol)
        return TurnPlan(Target.NATIVE_PILOT, Coverage.PARTIAL, symbol)
    match = MARKET.fullmatch(current)
    # Auto accepts only a narrow full-match command with exact registry identity.
    # Unknown tokens are not silently resolved to another instrument.
    if intent is Intent.AUTO and not match:
        return TurnPlan(Target.NEEDS_INTENT, Coverage.GAP)
    if match:
        mentioned = match.group(1).upper()
        if symbol is not None and symbol != mentioned:
            return TurnPlan(Target.SCOPE_CONFLICT, Coverage.GAP)
        if mentioned in pilot_symbols:
            symbol = mentioned
        elif intent is Intent.AUTO:
            return TurnPlan(Target.FINANCIAL_ENGINE_REQUIRED, Coverage.GAP)
    # Explicit financial mode may use a selected exact instrument, but a different
    # literal pilot symbol in the current question is a conflict.
    if symbol is not None:
        mentioned_pilots = {p for p in pilot_symbols if re.search(
            r"(?<!\w)" + re.escape(p) + r"(?!\w)", current, re.I)}
        if mentioned_pilots - {symbol}:
            return TurnPlan(Target.SCOPE_CONFLICT, Coverage.GAP)
    if symbol is None:
        return TurnPlan(Target.NEEDS_INSTRUMENT, Coverage.GAP)
    if symbol not in pilot_symbols:
        return TurnPlan(Target.FINANCIAL_ENGINE_REQUIRED, Coverage.GAP, symbol)
    return TurnPlan(Target.NATIVE_PILOT, Coverage.PARTIAL, symbol)

def native_coverage(reply):
    """Classify a validated Native reply; history is usable but not live coverage."""
    evidence = reply.get("evidence", [])
    visible = any(isinstance(item, dict) and isinstance(item.get("payload"), dict)
                  and item["payload"].get("state") in ("OBSERVED", "HISTORICAL_STALE")
                  for item in evidence)
    return Coverage.PARTIAL if visible else Coverage.UNAVAILABLE


def dispatch_turn(question, intent, symbol, *, pilot_symbols, native, validate_native,
                  prior=None, combine=None):
    turn = plan_turn(question, intent, symbol, pilot_symbols=pilot_symbols, prior=prior)
    result = {"version": "unified-turn-v1", "target": turn.target.value,
              "symbol": turn.symbol, "answer": None, "state": "BLOCKED",
              "reason": turn.target.value.upper(), "coverage": turn.coverage.value,
              "context_used": turn.use_previous, "external_calls": 0,
              "grants_execution_authority": False}
    if turn.target is not Target.NATIVE_PILOT:
        return result
    current = clean_question(question)
    if len(current) < 3:
        raise ValueError("INVALID_NATIVE_QUESTION")
    if turn.use_previous:
        if combine is None:
            raise ValueError("CONTEXT_COMBINER_REQUIRED")
        current = combine(current, prior.question)
    reply = validate_native(native(turn.symbol, current))
    coverage = native_coverage(reply)
    return {**result, "state": "NATIVE_RESPONSE", "reason": None, "answer": reply,
            "coverage": coverage.value}
