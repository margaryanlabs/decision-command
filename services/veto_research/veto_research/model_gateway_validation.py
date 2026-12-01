"""ADV-013B: offline response binding and budget reference ledger, never transport."""
from dataclasses import dataclass
from hashlib import sha256
import json
import re
from threading import Lock


def canonical(value):
    return json.dumps(value, sort_keys=True, ensure_ascii=False,
                      separators=(',', ':'), allow_nan=False).encode()


def digest(value):
    return sha256(canonical(value)).hexdigest()


def require(ok):
    if not ok:
        raise ValueError('gateway validation rejected')


def integer(value, low, high):
    return type(value) is int and low <= value <= high


@dataclass(frozen=True, slots=True)
class Binding:
    request_id: str
    payload: bytes
    plan: bytes
    nonce: str


def bind(gateway, nonce, now_ms):
    """Trusted in-process planner output only; hashes are integrity, not authentication."""
    require(gateway['state'] == 'EXTERNAL_PLAN_ONLY' and
            gateway['provider_execution_authorized'] is False and
            gateway['budget_reserved'] is False and gateway['llm_calls_attempted'] == 0)
    p, e = gateway['native']['payload'], gateway['external_plan']
    require(set(e) == {'provider','model_id','payload_hash','expires_ms','max_cost_microusd',
                       'max_output_tokens','max_calls','automatic_fallback','purpose'})
    require(e['provider'] in ('OPENAI','ANTHROPIC','GOOGLE','LOCAL') and
            isinstance(e['model_id'], str) and re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9._:/-]{0,119}', e['model_id']) and
            e['purpose'] == 'EXPLANATION_ONLY' and e['max_calls'] == 1 and e['automatic_fallback'] is False)
    require(set(p) == {'schema','locale','symbol','observed_ms','as_of_ms','evidence_id','facts',
                       'contradictions','conclusion','limitations','decision'} and
            p['schema'] == 'public-financial-explanation-v1' and p['decision'] == 'WAIT')
    require(digest(p) == gateway['native']['payload_hash'] == e['payload_hash'] and
            digest(e) == gateway['plan_hash'])
    require(integer(now_ms, p['as_of_ms'], e['expires_ms']-1) and
            integer(e['expires_ms'], p['as_of_ms']+1, p['as_of_ms']+300000) and
            integer(e['max_cost_microusd'], 1, 100000) and integer(e['max_output_tokens'], 1, 512))
    require(isinstance(nonce, str) and re.fullmatch(r'[a-f0-9]{32}', nonce))
    return Binding(digest({'plan_hash':digest(e),'nonce':nonce}), canonical(p), canonical(e), nonce)


def unpack(binding):
    p, e = json.loads(binding.payload), json.loads(binding.plan)
    require(canonical(p) == binding.payload and canonical(e) == binding.plan and
            digest(p) == e['payload_hash'] and binding.request_id == digest({'plan_hash':digest(e),'nonce':binding.nonce}))
    return p, e


def validate_response(binding, response, now_ms):
    """Only an ordering of existing fact keys; no provider-authored claims or prose."""
    p, e = unpack(binding)
    require(integer(now_ms, p['as_of_ms'], e['expires_ms']-1))
    require(type(response) is dict and set(response) == {'request_id','payload_hash','provider','model_id','fact_order'})
    require(response['request_id'] == binding.request_id and response['payload_hash'] == e['payload_hash'] and
            response['provider'] == e['provider'] and response['model_id'] == e['model_id'])
    order = response['fact_order']
    require(type(order) is list and len(order) == len(p['facts']) and
            all(type(k) is str for k in order) and set(order) == set(p['facts']))
    return {'request_id':binding.request_id,'response_hash':digest(response),
            'facts':[(k,p['facts'][k]) for k in order], 'contradictions':p['contradictions'],
            'limitations':p['limitations'],'conclusion':p['conclusion'],'decision':'WAIT',
            'grants_execution_authority':False}


@dataclass(frozen=True, slots=True)
class RateCard:
    provider: str
    model_id: str
    input_per_million_microusd: int
    output_per_million_microusd: int


class ReferenceLedger:
    """Single-process, synthetic accounting only; not a durable authorization service."""
    def __init__(self, budget_microusd):
        require(integer(budget_microusd, 0, 10**12))
        self._available = budget_microusd
        self._rows = {}
        self._plans = set()
        self._lock = Lock()

    @property
    def available(self):
        with self._lock:
            return self._available

    def reserve(self, binding, now_ms, rate, max_input_tokens):
        p, e = unpack(binding)
        require(integer(now_ms, p['as_of_ms'], e['expires_ms']-1) and
                integer(max_input_tokens, 1, 1000000) and isinstance(rate, RateCard) and
                (rate.provider,rate.model_id) == (e['provider'],e['model_id']) and
                integer(rate.input_per_million_microusd, 0, 10**12) and
                integer(rate.output_per_million_microusd, 0, 10**12))
        ceiling = (max_input_tokens*rate.input_per_million_microusd +
                   e['max_output_tokens']*rate.output_per_million_microusd + 999999)//1000000
        cap = e['max_cost_microusd']
        require(ceiling <= cap)
        with self._lock:
            plan_hash = digest(e)
            require(binding.request_id not in self._rows and plan_hash not in self._plans and cap <= self._available)
            self._plans.add(plan_hash)
            self._available -= cap
            self._rows[binding.request_id] = (cap,rate,max_input_tokens,e['max_output_tokens'],False)
        return cap

    def settle(self, request_id, input_tokens=None, output_tokens=None):
        """Missing/invalid usage retains full cap. Caller must independently verify usage."""
        with self._lock:
            require(request_id in self._rows)
            cap, rate, max_in, max_out, settled = self._rows[request_id]
            require(not settled)
            valid = integer(input_tokens,0,max_in) and integer(output_tokens,0,max_out)
            cost = ((input_tokens*rate.input_per_million_microusd + output_tokens*rate.output_per_million_microusd
                     +999999)//1000000 if valid else cap)
            self._available += cap-cost
            self._rows[request_id] = (cap,rate,max_in,max_out,True)
            return {'charged_microusd':cost,'usage_status':'DECLARED' if valid else 'UNKNOWN_CAP_RETAINED'}
