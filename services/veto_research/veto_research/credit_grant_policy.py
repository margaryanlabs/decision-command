"""UHI-004B: deterministic issuance candidates. No wallet mutation or payment grant.

All inputs are trusted server projections, never browser claims. Current paid
period must come from a verified individual order, not aggregate membership.
"""
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from uuid import UUID

@dataclass(frozen=True)
class Grant:
    source: str
    kind: str
    credits: int
    expires_at: datetime

def utc(value):
    if not isinstance(value,datetime) or value.tzinfo is None or value.utcoffset() is None:
        raise ValueError("INVALID_TIME")
    return value.astimezone(timezone.utc)

def welcome(economy, *, actor, confirmed_at, now, eligibility_approved, already_issued,
            paid_active, available_welcome_budget_microusd):
    if not isinstance(actor,UUID) or any(type(x) is not bool for x in
            (eligibility_approved,already_issued,paid_active)):
        raise ValueError("INVALID_ELIGIBILITY")
    now=utc(now)
    confirmed=utc(confirmed_at)
    end=confirmed+timedelta(days=economy.welcome_days)
    if (not eligibility_approved or already_issued or paid_active or not confirmed<=now<end
            or type(available_welcome_budget_microusd) is not int
            or available_welcome_budget_microusd<economy.welcome_budget_microusd
            or economy.welcome_credits<=0 or economy.welcome_budget_microusd<=0):
        return None
    return Grant("welcome:v1","welcome",economy.welcome_credits,end)

def paid_month(economy, *, actor, order, now):
    """Only a current, verified monthly PLUS/PRO receipt. Annual, Stars,
    legacy, Research and refund reconciliation need separate admission.
    """
    if not isinstance(actor,UUID) or not isinstance(order,dict):
        raise ValueError("INVALID_ORDER")
    if (order.get("user_id")!=str(actor) or order.get("status")!="finished"
            or order.get("provider")!="NOWPAYMENTS" or order.get("billing_cycle")!="monthly"
            or order.get("plan_code") not in ("PLUS","PRO")
            or order.get("verified") is not True):
        return None
    order_id=order.get("order_id")
    if not isinstance(order_id,str) or len(order_id)>160 or not order_id:
        raise ValueError("INVALID_ORDER_ID")
    start,end,now=utc(order.get("paid_period_from")),utc(order.get("paid_period_until")),utc(now)
    if not start<=now<end or not timedelta(0)<end-start<=timedelta(days=32):
        return None
    plan=economy.plans[order["plan_code"]]
    if plan.monthly_credits<=0:
        return None
    return Grant("paid:"+order_id,"monthly",plan.monthly_credits,end)

def free_month(economy, *, now, verified_free, trial_finished, approved):
    """Provisional UTC calendar window, no stacking with welcome/paid."""
    if any(type(x) is not bool for x in (verified_free,trial_finished,approved)):
        raise ValueError("INVALID_ELIGIBILITY")
    if not (verified_free and trial_finished and approved) or economy.plans["FREE"].monthly_credits<=0:
        return None
    now=utc(now)
    start=now.replace(day=1,hour=0,minute=0,second=0,microsecond=0)
    end=(start+timedelta(days=32)).replace(day=1)
    return Grant("free:"+start.strftime("%Y-%m"),"monthly",economy.plans["FREE"].monthly_credits,end)
