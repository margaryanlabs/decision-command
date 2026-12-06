"""UHI-003B: server-owned model admission snapshot. No execution grant."""
from dataclasses import dataclass
from .unified_intelligence_policy import Mode
from .openrouter_catalog import MODEL_ID, candidates

@dataclass(frozen=True)
class Admission:
    model_id: str
    mode: Mode
    verified_until_ms: int
    streaming: bool
    tools: bool
    structured: bool
    quality_passed: bool

def select_models(catalog, admissions, *, mode, now_ms, input_tokens, output_cap,
                  max_microusd, require_tools=False, require_structured=False):
    """Admissions must originate in a trusted server benchmark registry.
    Catalog and evidence of endpoint capabilities are separate requirements.
    No downgrade across modes, no fallback on stale or absent admission.
    """
    if (not isinstance(mode,Mode) or type(now_ms) is not int or now_ms <= 0
            or type(require_tools) is not bool or type(require_structured) is not bool):
        raise ValueError("INVALID_ADMISSION_REQUEST")
    seen=set()
    duplicates=set()
    eligible=set()
    for item in admissions:
        if not isinstance(item,Admission) or item.mode is not mode:
            continue
        if not isinstance(item.model_id,str) or not MODEL_ID.fullmatch(item.model_id):
            continue
        if item.model_id in seen:
            duplicates.add(item.model_id)
        seen.add(item.model_id)
        if (type(item.verified_until_ms) is not int or item.verified_until_ms <= now_ms
                or item.streaming is not True or item.quality_passed is not True
                or (require_tools and item.tools is not True)
                or (require_structured and item.structured is not True)):
            continue
        eligible.add(item.model_id)
    return candidates(catalog,eligible-duplicates,input_tokens=input_tokens,output_cap=output_cap,
        require_tools=require_tools,require_structured=require_structured,max_microusd=max_microusd)
