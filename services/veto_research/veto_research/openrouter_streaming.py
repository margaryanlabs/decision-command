"""UHI-005C: bounded SSE transport and provisional user-visible text events.

Internal only. The trusted caller owns atomic claim, durable generation binding,
settlement, cancellation and authenticated event delivery. Never auto-retry POST.
"""
import codecs
import json
import time
from decimal import Decimal
from .openrouter_catalog import BASE_URL
from .openrouter_execution import (body_for, canonical, digest, generation_id,
                                   receipt_for, Result, MAX_BODY)

MAX_EVENT = 262144
MAX_TEXT = 100000

def stream_body_for(d, text):
    body=body_for(d,text)
    body["stream"]=True
    return body

def sse_events(chunks):
    """Decode UTF-8 incrementally, including CRLF split between byte chunks."""
    decoder=codecs.getincrementaldecoder("utf-8")("strict")
    buf=""
    data=[]
    size=0
    event_size=0
    for chunk in chunks:
        size+=len(chunk)
        if size>MAX_BODY:
            raise ValueError("STREAM_TOO_LARGE")
        buf+=decoder.decode(chunk)
        while "\n" in buf:
            line,buf=buf.split("\n",1)
            line=line.removesuffix("\r")
            if len(line)>MAX_EVENT:
                raise ValueError("EVENT_TOO_LARGE")
            if not line:
                if data:
                    yield "\n".join(data)
                data=[]
                event_size=0
            elif line.startswith("data:"):
                part=line[5:].removeprefix(" ")
                event_size+=len(part)+1
                if event_size>MAX_EVENT:
                    raise ValueError("EVENT_TOO_LARGE")
                data.append(part)
        if len(buf)>MAX_EVENT:
            raise ValueError("EVENT_TOO_LARGE")
    buf+=decoder.decode(b"",final=True)
    if buf or data:
        raise ValueError("TRUNCATED_EVENT")

def execute_stream(*,env,client,dispatch,text,now_ms,claim,bind_generation,
                   record,uncertain,emit,cancelled,expected_provider_name,
                   monotonic=time.monotonic, record_response=None):
    """emit accepts server-defined events, not upstream reasoning or raw errors.
    Deltas are provisional until a durable settlement. Delivery errors after
    claim retain funds; final delivery must not trigger a second inference.
    """
    if env.get("VETO_OPENROUTER_EXECUTION_ENABLED")!="true" or env.get("VETO_OPENROUTER_STREAM_ENABLED")!="true":
        return Result("DISABLED")
    key=env.get("OPENROUTER_API_KEY","")
    if not isinstance(key,str) or not key.strip():
        return Result("NOT_CONFIGURED")
    body=stream_body_for(dispatch,text)
    body_hash=digest(body)
    if (type(now_ms) is not int or not 0<now_ms<dispatch.expires_ms
            or body_hash!=dispatch.export_sha256
            or not isinstance(expected_provider_name,str) or not expected_provider_name):
        return Result("EXPORT_NOT_APPROVED")
    if cancelled():
        return Result("CANCELLED_BEFORE_CLAIM")
    if claim(dispatch,body_hash) is not True:
        return Result("DISPATCH_DENIED")
    gid=None
    provider=None
    model_verified=False
    usage=None
    finish=None
    fragments=[]
    length=0
    done=False
    deadline=monotonic()+90
    try:
        emit({"type":"stage","stage":"provider_request"})
        if cancelled():
            raise ValueError("CANCELLED_AFTER_CLAIM")
        with client.stream("POST",BASE_URL+"/chat/completions",headers={
                "Authorization":"Bearer "+key,"Content-Type":"application/json",
                "Accept":"text/event-stream"},content=canonical(body),
                follow_redirects=False,timeout=15.0) as response:
            if response.status_code!=200:
                raise ValueError("PROVIDER_HTTP")
            def bounded_chunks():
                for chunk in response.iter_bytes():
                    if cancelled() or monotonic()>deadline:
                        raise ValueError("STREAM_STOPPED")
                    yield chunk
            for event in sse_events(bounded_chunks()):
                if cancelled() or monotonic()>deadline:
                    raise ValueError("STREAM_STOPPED")
                if event=="[DONE]":
                    done=True
                    break
                payload=json.loads(event,parse_float=Decimal)
                if not isinstance(payload,dict):
                    raise ValueError("INVALID_CHUNK")
                new_id=generation_id(payload)
                if new_id:
                    if gid and gid!=new_id:
                        raise ValueError("GENERATION_CONFLICT")
                    if gid is None:
                        gid=new_id  # retain observed ID for reconciliation even if binding fails
                        if bind_generation(dispatch,new_id) is not True:
                            raise ValueError("GENERATION_BINDING_FAILED")
                if payload.get("error") is not None:
                    raise ValueError("PROVIDER_STREAM_ERROR")
                if payload.get("model") not in (None,dispatch.model_id):
                    raise ValueError("MODEL_CONFLICT")
                if payload.get("model")==dispatch.model_id:
                    model_verified=True
                if payload.get("provider") is not None:
                    if payload["provider"]!=expected_provider_name:
                        raise ValueError("PROVIDER_CONFLICT")
                    provider=payload["provider"]
                if payload.get("usage") is not None:
                    if usage is not None and usage!=payload["usage"]:
                        raise ValueError("USAGE_CONFLICT")
                    usage=payload["usage"]
                choices=payload.get("choices",[])
                if not isinstance(choices,list) or len(choices)>1:
                    raise ValueError("INVALID_CHOICES")
                if not choices:
                    continue
                choice=choices[0]
                if choice.get("index")!=0:
                    raise ValueError("CHOICE_INDEX")
                delta=choice.get("delta") or {}
                if delta.get("tool_calls") or delta.get("function_call"):
                    raise ValueError("UNEXPECTED_TOOL")
                content=delta.get("content")
                if content is not None:
                    if not isinstance(content,str) or finish is not None or not gid:
                        raise ValueError("INVALID_DELTA")
                    if content and (not model_verified or provider is None):
                        raise ValueError("STREAM_IDENTITY_UNVERIFIED")
                    length+=len(content)
                    if length>MAX_TEXT:
                        raise ValueError("TEXT_TOO_LARGE")
                    fragments.append(content)
                    if content:
                        emit({"type":"delta","text":content,"provisional":True})
                reason=choice.get("finish_reason")
                if reason is not None:
                    if finish is not None and finish!=reason:
                        raise ValueError("FINISH_CONFLICT")
                    finish=reason
        if not done or not gid or not model_verified or provider is None or usage is None or finish is None:
            raise ValueError("INCOMPLETE_STREAM")
        receipt=receipt_for({"id":gid,"model":dispatch.model_id,
                             "provider":provider,"usage":usage},dispatch)
        emit({"type":"stage","stage":"settling"})
        answer="".join(fragments)
        settled=(record_response(dispatch,receipt,answer) if record_response is not None and finish=="stop" and answer.strip()
                 else record(dispatch,receipt))
    except Exception:
        uncertain(dispatch,gid)
        return Result("RECONCILIATION_REQUIRED",generation_id=gid)
    if (settled!="settled_new" or receipt.allocated_microusd>dispatch.cap_microusd
            or receipt.charged_credits>dispatch.reserved_credits):
        return Result("RECONCILIATION_REQUIRED",receipt=receipt,generation_id=gid)
    if finish!="stop" or not answer.strip():
        return Result("INCOMPLETE_RESPONSE",receipt=receipt,generation_id=gid)
    return Result("GENERAL_RESPONSE",answer,receipt,gid)
