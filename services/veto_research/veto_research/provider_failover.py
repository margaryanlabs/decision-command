"""Same-mode failover admission: only a new, independently approved attempt."""
from dataclasses import dataclass
from .openrouter_execution import Dispatch

@dataclass(frozen=True)
class PreviousAttempt:
    dispatch: Dispatch
    state: str
    actual_microusd: int
    result_delivered: bool
    receipt_confirmed: bool

def failover_allowed(previous,new,*,original_total_cap,explicit_approval,mode_quality_passed):
    if (not isinstance(previous,PreviousAttempt) or not isinstance(new,Dispatch)
            or not isinstance(previous.dispatch,Dispatch)
            or type(original_total_cap) is not int or original_total_cap<=0
            or type(previous.actual_microusd) is not int or previous.actual_microusd<0
            or previous.state!="settled_incomplete" or previous.result_delivered is not False
            or previous.receipt_confirmed is not True or explicit_approval is not True
            or mode_quality_passed is not True):
        return False
    old=previous.dispatch
    return (new.actor==old.actor and new.request_id!=old.request_id
        and new.mode is old.mode and new.scope is old.scope and new.purpose==old.purpose
        and (new.model_id,new.provider_slug)!=(old.model_id,old.provider_slug)
        and type(new.cap_microusd) is int and new.cap_microusd>0
        and previous.actual_microusd+new.cap_microusd<=original_total_cap)
