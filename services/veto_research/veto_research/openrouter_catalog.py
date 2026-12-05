"""OpenRouter read-only model discovery and conservative cost estimation.

Catalog admission is not provider execution approval. No completion requests.
Model quality and endpoint availability/streaming require separate verification.
"""
from dataclasses import dataclass
from decimal import Decimal, InvalidOperation, ROUND_CEILING
import json
import re

BASE_URL = "https://openrouter.ai/api/v1"
MAX_CATALOG_BYTES = 8 * 1024 * 1024
MODEL_ID = re.compile(r"[A-Za-z0-9_.-]+/[A-Za-z0-9_.:-]{1,180}")

@dataclass(frozen=True)
class Model:
    model_id: str
    context_length: int
    max_completion_tokens: int | None
    prompt_usd: Decimal
    completion_usd: Decimal
    request_usd: Decimal
    supported_parameters: frozenset[str]

    @property
    def tools(self):
        return "tools" in self.supported_parameters

    @property
    def structured(self):
        return "structured_outputs" in self.supported_parameters

def price(value):
    if not isinstance(value,str) or len(value)>40:
        raise ValueError("INVALID_MODEL_PRICE")
    try:
        p = Decimal(value)
    except InvalidOperation:
        raise ValueError("INVALID_MODEL_PRICE") from None
    if not p.is_finite() or p < 0 or p > 100:
        raise ValueError("INVALID_MODEL_PRICE")
    return p

def parse_catalog(payload):
    if not isinstance(payload,dict) or not isinstance(payload.get("data"),list):
        raise ValueError("INVALID_MODEL_CATALOG")
    result = {}
    duplicates = set()
    for row in payload["data"]:
        try:
            mid = row["id"]
            if not isinstance(mid,str) or not MODEL_ID.fullmatch(mid):
                continue
            if mid in result or mid in duplicates:
                result.pop(mid,None)
                duplicates.add(mid)
                continue
            architecture = row["architecture"]
            if "text" not in architecture["input_modalities"] or "text" not in architecture["output_modalities"]:
                continue
            context = row["context_length"]
            maximum = (row.get("top_provider") or {}).get("max_completion_tokens")
            if type(context) is not int or not 0 < context <= 100000000:
                continue
            if maximum is not None and (type(maximum) is not int or not 0 < maximum <= context):
                continue
            params = row["supported_parameters"]
            if not isinstance(params,list) or any(not isinstance(p,str) for p in params):
                continue
            pricing = row["pricing"]
            result[mid] = Model(mid,context,maximum,price(pricing["prompt"]),
                price(pricing["completion"]),price(pricing.get("request","0")),frozenset(params))
        except (ValueError,TypeError,KeyError,AttributeError):
            continue
    return result

def fetch_catalog(env, client):
    """Caller supplies dedicated bounded HTTP client; never accepts a URL from user.
    No prompts, user identity or financial context are transmitted.
    """
    if env.get("VETO_OPENROUTER_CATALOG_ENABLED") != "true":
        raise ValueError("CATALOG_DISABLED")
    key = env.get("OPENROUTER_API_KEY","")
    if not isinstance(key,str) or not key.strip():
        raise ValueError("OPENROUTER_NOT_CONFIGURED")
    with client.stream("GET",BASE_URL+"/models",headers={
            "Authorization":"Bearer "+key,"Accept":"application/json"},
            follow_redirects=False,timeout=10.0) as response:
        if response.status_code != 200:
            raise ValueError("CATALOG_UNAVAILABLE")
        body = bytearray()
        for chunk in response.iter_bytes():
            body.extend(chunk)
            if len(body)>MAX_CATALOG_BYTES:
                raise ValueError("CATALOG_TOO_LARGE")
    return parse_catalog(json.loads(body))

def estimate_text_microusd(model, input_tokens, output_cap):
    """Uncached text estimate only; reasoning tokens must be included in output cap.
    No search, tools, images, cache writes, failover or other charges included.
    Not a reservation or authoritative receipt.
    """
    if (type(input_tokens) is not int or type(output_cap) is not int
            or input_tokens < 0 or output_cap <= 0
            or input_tokens+output_cap > model.context_length
            or model.max_completion_tokens is None or output_cap > model.max_completion_tokens):
        raise ValueError("TOKEN_CAP_UNVERIFIED")
    cost = model.prompt_usd*input_tokens + model.completion_usd*output_cap + model.request_usd
    return int((cost*1_000_000).to_integral_value(rounding=ROUND_CEILING))

def candidates(catalog, approved_ids, *, input_tokens, output_cap, require_tools=False,
               require_structured=False, max_microusd):
    """Caller supplies mode-specific quality-approved ids, never auto-select all catalog.
    Streaming, data policy and live endpoint availability remain execution gates.
    """
    if type(max_microusd) is not int or max_microusd < 0:
        raise ValueError("INVALID_BUDGET")
    found=[]
    for mid in set(approved_ids):
        model=catalog.get(mid)
        if model is None or (require_tools and not model.tools) or (require_structured and not model.structured):
            continue
        try:
            cost=estimate_text_microusd(model,input_tokens,output_cap)
        except ValueError:
            continue
        if cost<=max_microusd:
            found.append((cost,mid))
    return sorted(found)
