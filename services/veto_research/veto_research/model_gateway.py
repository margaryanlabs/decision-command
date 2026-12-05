"""ADV-013A: native-first research routing; no provider transport or spend."""
from dataclasses import dataclass
import re
from . import challenge, financial_reasoning as fr, hypothesis_book as hb
from .export_boundary import verify_handoff

VERSION = 'model-gateway-plan-v1'
PROVIDERS = ('OPENAI', 'ANTHROPIC', 'GOOGLE', 'LOCAL')
CORE = ('version', 'mode', 'decision', 'context', 'evidence', 'facts',
        'timeframe_alignment', 'hypothesis', 'market_regime')


@dataclass(frozen=True, slots=True)
class ExportApproval:
    provider: str
    model_id: str
    payload_hash: str
    expires_ms: int
    max_cost_microusd: int
    max_output_tokens: int


def plan(row, symbol, cutoff, objects, *, locale='en', provider='NATIVE', model_id=None,
         approval=None, remaining_microusd=0, verify=None):
    """Trusted index and server policy inputs only. No external calls or fallback.

    An export approval is a declared planning input, not an authenticated grant,
    atomic budget reservation, capability check or authorization to execute.
    """
    base = {'version': VERSION, 'state': 'UNAVAILABLE', 'native': None, 'external_plan': None,
            'llm_calls_attempted': 0, 'decision': 'WAIT', 'grants_execution_authority': False,
            'provider_execution_authorized': False, 'budget_reserved': False}
    try:
        if (symbol not in hb.SYMBOLS or locale not in ('ru', 'en') or provider not in ('NATIVE', *PROVIDERS)
                or not hb.stamp(cutoff) or not hb.stamp(row['observed_ms']) or not hb.stamp(row['available_ms'])
                or not row['observed_ms'] <= row['available_ms'] <= cutoff < row['observed_ms']+2*hb.STEP
                or not all(hb.identity(row[k]) for k in ('evidence_id', 'artifact_id', 'raw_sha256'))):
            return base
        if verify is None:
            from .contextual_agent import verify_observation as verify
        record = verify(row, symbol, cutoff, objects)
        if (not record or record['fresh'] is not True or record['artifact_id'] != row['artifact_id']
                or record['available_ms'] != row['available_ms']):
            return base
        brief = {k: record['brief'][k] for k in CORE if k in record['brief']}
        e = brief['evidence']
        if (brief['context']['instrument'] != symbol or e['id'] != row['evidence_id']
                or e['raw_sha256'] != row['raw_sha256'] or e['observation_time_ms'] != row['observed_ms']
                or not hb.stamp(e['ingestion_time_ms']) or not row['observed_ms'] <= e['ingestion_time_ms'] <= row['available_ms']
                or hb.digest({k:v for k,v in e.items() if k != 'id'}) != e['id']):
            return base
        checked = challenge.evaluate(brief)
        reasoning = fr.synthesize(brief, cutoff)
        # Only fixed-schema derived public fields, not questions, memories,
        # credentials, raw evidence, or supplemental context.
        payload = {'schema': 'public-financial-explanation-v1', 'locale': locale,
                   'symbol': symbol, 'observed_ms': row['observed_ms'], 'as_of_ms': cutoff,
                   'evidence_id': e['id'], 'facts': reasoning['facts'],
                   'contradictions': reasoning['contradictions'], 'conclusion': reasoning['conclusion'],
                   'limitations': reasoning['missing'], 'decision': 'WAIT'}
        sha = hb.digest(payload)
        result = {**base, 'state': 'NATIVE_READY', 'native': {'payload': payload, 'payload_hash': sha,
                  'reason_codes': checked['reason_codes'], 'explanation': fr.explain_uncertainty(reasoning, ru=locale=='ru')}}
        if record.get('candles') is not None:
            result['native']['calculation_evidence'] = fr.close_return_evidence(brief, record['candles'])
        if provider == 'NATIVE':
            return result
        blocked = {**result, 'state': 'NATIVE_ONLY_EXTERNAL_BLOCKED'}
        if (not isinstance(approval, ExportApproval) or approval.provider != provider
                or not isinstance(model_id, str) or not re.fullmatch('[A-Za-z0-9][A-Za-z0-9._:/-]{0,119}', model_id)
                or approval.model_id != model_id or approval.payload_hash != sha
                or not hb.stamp(approval.expires_ms) or not cutoff < approval.expires_ms <= cutoff+300000
                or type(approval.max_cost_microusd) is not int or not 0 < approval.max_cost_microusd <= 100000
                or type(remaining_microusd) is not int or remaining_microusd < approval.max_cost_microusd
                or type(approval.max_output_tokens) is not int or not 1 <= approval.max_output_tokens <= 512):
            return blocked
        external = {'provider': provider, 'model_id': model_id, 'payload_hash': sha,
                    'expires_ms': approval.expires_ms, 'max_cost_microusd': approval.max_cost_microusd,
                    'max_output_tokens': approval.max_output_tokens, 'max_calls': 1,
                    'automatic_fallback': False, 'purpose': 'EXPLANATION_ONLY'}
        handoff = {**result, 'state': 'EXTERNAL_PLAN_ONLY', 'external_plan': external,
                   'plan_hash': hb.digest(external)}
        return handoff if verify_handoff(handoff, cutoff, remaining_microusd) is not None else blocked
    except (ValueError, TypeError, KeyError, AttributeError, ArithmeticError, OSError, RecursionError):
        return base
