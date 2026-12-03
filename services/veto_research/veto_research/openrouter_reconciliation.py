"""UHI-005B: dispatch fingerprint + generation metadata reconciliation.

No live DB adapter or API route. Only a stored generation ID associated with an
authenticated internal request is eligible for lookup, never a browser ID.
"""
from dataclasses import asdict
from decimal import Decimal
import json
from .openrouter_catalog import BASE_URL
from .openrouter_execution import Dispatch, GEN_ID, digest, receipt_for, MAX_BODY

def authorization_digest(d):
    if not isinstance(d,Dispatch):
        raise ValueError("INVALID_DISPATCH")
    fields=asdict(d)
    fields["actor"]=str(d.actor)
    fields["request_id"]=str(d.request_id)
    fields["mode"]=d.mode.value
    fields["scope"]=d.scope.value
    return digest(fields)

def generation_receipt(payload,d,gid,expected_provider_name):
    if not isinstance(gid,str) or not GEN_ID.fullmatch(gid):
        raise ValueError("INVALID_GENERATION")
    row=payload["data"]
    if (row["id"]!=gid or row["model"]!=d.model_id
            or not isinstance(expected_provider_name,str) or not expected_provider_name
            or row["provider_name"]!=expected_provider_name
            or row.get("is_byok") is not False):
        raise ValueError("GENERATION_BINDING_MISMATCH")
    # OpenRouter response token counts match usage.prompt_tokens and
    # completion_tokens; native reasoning/cached counts are optional metadata.
    # They are deliberately not billed a second time.
    return receipt_for({"id":gid,"model":row["model"],"provider":row["provider_name"],
        "usage":{"cost":row["total_cost"],"prompt_tokens":row["tokens_prompt"],
                 "completion_tokens":row["tokens_completion"],
                 "completion_tokens_details":{"reasoning_tokens":row.get("native_tokens_reasoning")},
                 "prompt_tokens_details":{"cached_tokens":row.get("native_tokens_cached")}}},d)

def lookup_generation(*,env,client,dispatch,gid,expected_provider_name,verify_binding):
    """Read-only single metadata lookup; never retry inference or assume zero.
    verify_binding must read the persisted actor/request/authorization/gid link.
    A missing, delayed or malformed receipt leaves the original hold unresolved.
    """
    if env.get("VETO_OPENROUTER_RECONCILIATION_ENABLED")!="true":
        return None
    key=env.get("OPENROUTER_API_KEY","")
    if not isinstance(key,str) or not key.strip():
        return None
    if not isinstance(gid,str) or not GEN_ID.fullmatch(gid):
        return None
    if verify_binding(dispatch,gid,expected_provider_name) is not True:
        return None
    try:
        with client.stream("GET",BASE_URL+"/generation",params={"id":gid},
                headers={"Authorization":"Bearer "+key,"Accept":"application/json"},
                follow_redirects=False,timeout=10.0) as response:
            if response.status_code!=200:
                return None
            body=bytearray()
            for chunk in response.iter_bytes():
                body.extend(chunk)
                if len(body)>MAX_BODY:
                    return None
        return generation_receipt(json.loads(body,parse_float=Decimal),dispatch,gid,expected_provider_name)
    except Exception:
        return None
