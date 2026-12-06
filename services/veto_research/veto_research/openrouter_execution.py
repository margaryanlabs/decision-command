"""UHI-005A: bounded, single-attempt OpenRouter text transport.

Not an HTTP route. Trusted orchestration must supply a persisted, atomic,
single-use dispatch claim and settlement callbacks. No automatic retries,
tool execution, financial evidence, user identity export or raw prompt logging.
"""
from dataclasses import dataclass
from decimal import Decimal, ROUND_CEILING
import hashlib
import json
import re
from uuid import UUID

from .openrouter_catalog import BASE_URL, MODEL_ID
from .commercial_economy import allocated_external_cost, credits_for_cost
from .unified_intelligence_policy import Mode, DataScope

SYSTEM = ("You are VETO AI, a general conversational assistant. Answer naturally "
          "in the user's language. Do not claim live financial data, verified evidence, "
          "tool execution or access to private accounts. If a question requires current "
          "financial research, say that verified research is required.")
GEN_ID = re.compile(r"gen-[A-Za-z0-9_-]{1,180}")
PROVIDER = re.compile(r"[A-Za-z0-9_.-]+(?:/[A-Za-z0-9_.-]+)?")
MAX_BODY = 2 * 1024 * 1024

@dataclass(frozen=True)
class Dispatch:
    actor: UUID
    request_id: UUID
    mode: Mode
    model_id: str
    provider_slug: str
    output_cap: int
    prompt_price_per_million: int
    completion_price_per_million: int
    cap_microusd: int
    reserved_credits: int
    funded_microusd: int
    funding_fee_microusd: int
    expires_ms: int
    scope: DataScope
    export_sha256: str
    purpose: str = "general"

@dataclass(frozen=True)
class Receipt:
    generation_id: str
    model_id: str
    provider: str
    prompt_tokens: int
    completion_tokens: int
    reasoning_tokens: int | None
    cached_tokens: int | None
    inference_microusd: int
    allocated_microusd: int
    charged_credits: int
    sha256: str

@dataclass(frozen=True)
class Result:
    state: str
    answer: str | None = None
    receipt: Receipt | None = None
    generation_id: str | None = None

def canonical(obj):
    return json.dumps(obj,sort_keys=True,separators=(",",":"),ensure_ascii=False,allow_nan=False).encode()

def digest(obj):
    return hashlib.sha256(canonical(obj)).hexdigest()

def body_for(d, text):
    if (not isinstance(d,Dispatch) or not isinstance(d.actor,UUID)
            or not isinstance(d.request_id,UUID) or not isinstance(d.mode,Mode)
            or d.scope is not DataScope.PUBLIC or d.purpose!="general"
            or not isinstance(d.model_id,str) or not MODEL_ID.fullmatch(d.model_id)
            or d.model_id in ("openrouter/auto","openrouter/free")
            or not isinstance(d.provider_slug,str) or not PROVIDER.fullmatch(d.provider_slug)
            or not isinstance(text,str) or not 1<=len(text.strip())<=1600
            or len(text)>1600):
        raise ValueError("INVALID_DISPATCH")
    for value,lo,hi in ((d.output_cap,1,16384),(d.prompt_price_per_million,0,1000000),
        (d.completion_price_per_million,0,1000000),(d.cap_microusd,1,10**12),
        (d.reserved_credits,1,10000000),(d.funded_microusd,1,10**12),
        (d.funding_fee_microusd,0,10**12),(d.expires_ms,1,10**16)):
        if type(value) is not int or not lo<=value<=hi:
            raise ValueError("INVALID_DISPATCH")
    if d.reserved_credits<credits_for_cost(d.cap_microusd):
        raise ValueError("CREDIT_HOLD_TOO_SMALL")
    return {"model":d.model_id,"messages":[{"role":"system","content":SYSTEM},
            {"role":"user","content":text}],"stream":False,
            "max_completion_tokens":d.output_cap,"usage":{"include":True},
            "provider":{"only":[d.provider_slug],"allow_fallbacks":False,
                        "data_collection":"deny","zdr":True,"require_parameters":True,
                        "max_price":{"prompt":d.prompt_price_per_million,
                                     "completion":d.completion_price_per_million}}}

def generation_id(payload):
    value=payload.get("id") if isinstance(payload,dict) else None
    return value if isinstance(value,str) and GEN_ID.fullmatch(value) else None

def token(value, optional=False):
    if value is None and optional:
        return None
    if type(value) is not int or not 0<=value<=100000000:
        raise ValueError("INVALID_USAGE")
    return value

def receipt_for(payload,d):
    gid=generation_id(payload)
    model=payload.get("model")
    provider=payload.get("provider")
    if not gid or model!=d.model_id or not isinstance(provider,str) or not 1<=len(provider)<=180:
        raise ValueError("RECEIPT_IDENTITY")
    u=payload["usage"]
    cost=u["cost"]
    if type(cost) is int:
        cost=Decimal(cost)
    if not isinstance(cost,Decimal) or not cost.is_finite() or not 0<=cost<=1000000:
        raise ValueError("INVALID_COST")
    prompt=token(u["prompt_tokens"])
    completion=token(u["completion_tokens"])
    reasoning=token((u.get("completion_tokens_details") or {}).get("reasoning_tokens"),True)
    cached=token((u.get("prompt_tokens_details") or {}).get("cached_tokens"),True)
    micro=int((cost*1000000).to_integral_value(rounding=ROUND_CEILING))
    allocated=allocated_external_cost(micro,funded_microusd=d.funded_microusd,
                                     fee_microusd=d.funding_fee_microusd)
    credits=credits_for_cost(allocated)
    fields={"generation_id":gid,"model_id":model,"provider":provider,"prompt_tokens":prompt,
        "completion_tokens":completion,"reasoning_tokens":reasoning,"cached_tokens":cached,
        "inference_microusd":micro,"allocated_microusd":allocated,"charged_credits":credits}
    return Receipt(**fields,sha256=digest(fields))

def answer_for(payload):
    choices=payload.get("choices")
    if not isinstance(choices,list) or len(choices)!=1:
        return None
    choice=choices[0]
    if not isinstance(choice,dict) or choice.get("finish_reason")!="stop":
        return None
    message=choice.get("message")
    if not isinstance(message,dict) or message.get("role")!="assistant" or message.get("tool_calls"):
        return None
    value=message.get("content")
    return value if isinstance(value,str) and value.strip() and len(value)<=100000 else None

def execute(*, env, client, dispatch, text, now_ms, claim, record, uncertain, expected_provider_name=None, record_response=None):
    """claim(d, body_hash) must atomically validate exact payload, consent,
    mode/provider admission, actor entitlements, fresh cost cap and both holds;
    consume the dispatch lease exactly once. record(d, receipt) must durably
    settle or freeze over-cap; uncertain(d, generation_id) retains holds.
    expected_provider_name must come from trusted endpoint attestation.
    No callbacks are wired to production in this tranche.
    """
    if env.get("VETO_OPENROUTER_EXECUTION_ENABLED")!="true":
        return Result("DISABLED")
    key=env.get("OPENROUTER_API_KEY","")
    if not isinstance(key,str) or not key.strip():
        return Result("NOT_CONFIGURED")
    body=body_for(dispatch,text)
    body_hash=digest(body)
    if (type(now_ms) is not int or now_ms<=0 or now_ms>=dispatch.expires_ms
            or body_hash!=dispatch.export_sha256
            or not isinstance(expected_provider_name,str)
            or not 1<=len(expected_provider_name)<=180
            or not expected_provider_name.strip()):
        return Result("EXPORT_NOT_APPROVED")
    if claim(dispatch,body_hash) is not True:
        return Result("DISPATCH_DENIED")
    gid=None
    try:
        with client.stream("POST",BASE_URL+"/chat/completions",headers={
                "Authorization":"Bearer "+key,"Content-Type":"application/json",
                "Accept":"application/json"},content=canonical(body),
                follow_redirects=False,timeout=45.0) as response:
            if response.status_code!=200:
                raise ValueError("PROVIDER_HTTP")
            raw=bytearray()
            for chunk in response.iter_bytes():
                raw.extend(chunk)
                if len(raw)>MAX_BODY:
                    raise ValueError("PROVIDER_BODY_TOO_LARGE")
        payload=json.loads(raw,parse_float=Decimal)
        gid=generation_id(payload)
        if not isinstance(payload,dict) or payload.get("provider")!=expected_provider_name:
            raise ValueError("PROVIDER_CONFLICT")
        receipt=receipt_for(payload,dispatch)
    except Exception:
        # No raw upstream errors, prompts, keys or response body returned.
        uncertain(dispatch,gid)
        return Result("RECONCILIATION_REQUIRED",generation_id=gid)
    answer=answer_for(payload)
    try:
        settled=(record_response(dispatch,receipt,answer) if record_response is not None and answer is not None
                 else record(dispatch,receipt))
    except Exception:
        uncertain(dispatch,gid)
        return Result("RECONCILIATION_REQUIRED",generation_id=gid)
    if (settled!="settled_new" or receipt.allocated_microusd>dispatch.cap_microusd
            or receipt.charged_credits>dispatch.reserved_credits):
        return Result("RECONCILIATION_REQUIRED",receipt=receipt,generation_id=gid)
    return Result("GENERAL_RESPONSE" if answer else "INCOMPLETE_RESPONSE",
                  answer,receipt,gid)
