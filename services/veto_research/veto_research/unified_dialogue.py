"""UHI-002: explicit turn scope and no-symbol dialogue admission.

A selected chart symbol is not a conversation intent. This module never infers
a financial identity, authorizes export, or invents an answer for missing engines.
"""
from dataclasses import dataclass
from enum import Enum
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

@dataclass(frozen=True)
class TurnPlan:
    target: Target
    coverage: Coverage
    symbol: str | None = None

def plan_turn(question, intent, symbol, *, pilot_symbols):
    """No automatic export, previous-turn inference, or default BTC.
    pilot_symbols must be supplied by the trusted native registry.
    """
    if (not isinstance(question, str) or not 1 <= len(question.strip()) <= 1600
            or len(question) > 1600 or not isinstance(intent, Intent)
            or (symbol is not None and (not isinstance(symbol, str)
                or not 1 <= len(symbol) <= 80 or symbol != symbol.strip()))):
        raise ValueError("INVALID_TURN")
    if intent is Intent.AUTO:
        return TurnPlan(Target.NEEDS_INTENT, Coverage.GAP)
    if intent is Intent.GENERAL:
        return TurnPlan(Target.GENERAL_ENGINE_REQUIRED, Coverage.GAP)
    if symbol is None:
        return TurnPlan(Target.NEEDS_INSTRUMENT, Coverage.GAP)
    if symbol not in pilot_symbols:
        return TurnPlan(Target.FINANCIAL_ENGINE_REQUIRED, Coverage.GAP, symbol)
    # This is adapter availability, not verified current market evidence.
    return TurnPlan(Target.NATIVE_PILOT, Coverage.PARTIAL, symbol)

def dispatch_turn(question, intent, symbol, *, pilot_symbols, native, validate_native):
    turn = plan_turn(question, intent, symbol, pilot_symbols=pilot_symbols)
    result = {"version": "unified-turn-v1", "target": turn.target.value,
              "symbol": turn.symbol, "answer": None, "state": "BLOCKED",
              "reason": turn.target.value.upper(), "external_calls": 0,
              "grants_execution_authority": False}
    if turn.target is not Target.NATIVE_PILOT:
        return result
    if len(question.strip()) < 3:
        raise ValueError("INVALID_NATIVE_QUESTION")
    reply = validate_native(native(turn.symbol, question.strip()))
    return {**result, "state": "NATIVE_RESPONSE", "reason": None, "answer": reply}
