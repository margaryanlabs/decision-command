"""ADV013E: synthetic capability and receipt contract; no transport or billing."""
from dataclasses import dataclass
import hashlib
import hmac
import json
import re

PROVIDERS = ('OPENAI', 'ANTHROPIC', 'GOOGLE', 'LOCAL')


def require(ok):
    if not ok:
        raise ValueError('provider contract rejected')


def integer(value, low, high):
    return type(value) is int and low <= value <= high


def canonical(value):
    return json.dumps(value, sort_keys=True, separators=(',', ':'),
                      ensure_ascii=False, allow_nan=False).encode()


def identity(value):
    return type(value) is str and re.fullmatch(r'[a-f0-9]{64}', value) is not None


@dataclass(frozen=True, slots=True)
class Capability:
    provider: str
    model_id: str
    max_payload_bytes: int
    max_output_tokens: int


class FixtureRegistry:
    """Explicit synthetic model IDs only; no claims about real provider features."""
    def __init__(self, entries):
        self._entries = {}
        for c in entries:
            require(type(c) is Capability and c.provider in PROVIDERS and
                    c.model_id == 'fixture-' + c.provider.lower() and
                    integer(c.max_payload_bytes, 1, 16384) and
                    integer(c.max_output_tokens, 1, 512))
            key = (c.provider, c.model_id)
            require(key not in self._entries)
            self._entries[key] = c

    def select(self, provider, model_id, payload_bytes, output_tokens):
        c = self._entries.get((provider, model_id))
        require(c is not None and integer(payload_bytes, 1, c.max_payload_bytes) and
                integer(output_tokens, 1, c.max_output_tokens))
        return c


@dataclass(frozen=True, slots=True)
class Receipt:
    body: bytes
    mac: str


def fixture_receipt(secret, request_id, response_hash, cap, input_tokens, output_tokens):
    """Test-only issuer; a MAC proves fixture origin, not provider billing."""
    require(type(secret) is bytes and len(secret) >= 32 and identity(request_id) and
            identity(response_hash) and integer(cap, 1, 100000) and
            integer(input_tokens, 0, 1000000) and integer(output_tokens, 0, 512))
    body = canonical({'kind':'SYNTHETIC_USAGE_V1','request_id':request_id,
                      'response_hash':response_hash,'cap':cap,'input_tokens':input_tokens,
                      'output_tokens':output_tokens})
    return Receipt(body, hmac.new(secret, body, hashlib.sha256).hexdigest())


def reconcile_fixture(secret, receipt, *, request_id, response_hash, cap,
                      max_input_tokens, max_output_tokens):
    """Never release funds or report real cost. Unknown/invalid receipts retain cap."""
    require(type(secret) is bytes and len(secret) >= 32 and identity(request_id) and
            identity(response_hash) and integer(cap, 1, 100000) and
            integer(max_input_tokens, 1, 1000000) and integer(max_output_tokens, 1, 512))
    status = 'INVALID_OR_UNKNOWN'
    if (type(receipt) is Receipt and type(receipt.body) is bytes and len(receipt.body) <= 2048 and
            identity(receipt.mac) and hmac.compare_digest(receipt.mac, hmac.new(secret, receipt.body, hashlib.sha256).hexdigest())):
        try:
            body = json.loads(receipt.body)
            if (type(body) is dict and set(body) == {'kind','request_id','response_hash','cap','input_tokens','output_tokens'} and
                    canonical(body) == receipt.body and body['kind'] == 'SYNTHETIC_USAGE_V1' and
                    body['request_id'] == request_id and body['response_hash'] == response_hash and
                    type(body['cap']) is int and body['cap'] == cap and
                    integer(body['input_tokens'], 0, max_input_tokens) and
                    integer(body['output_tokens'], 0, max_output_tokens)):
                status = 'SYNTHETIC_VERIFIED'
        except (ValueError, TypeError, UnicodeError, RecursionError):
            pass
    return {'status':status,'retained_microusd':cap,'refund_microusd':0,
            'actual_cost_microusd':None,'provider_execution_authorized':False}
