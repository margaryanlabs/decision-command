"""ADV013D: server-owned offline integration; no network or real billing."""
from dataclasses import dataclass
from secrets import token_hex
from .model_gateway import plan, ExportApproval
from .model_gateway_validation import bind, unpack, validate_response, RateCard, Binding
from .model_admission import strict_json, require, integer


@dataclass(frozen=True, slots=True)
class Limits:
    cap_microusd: int
    max_input_tokens: int
    max_output_tokens: int
    rate: RateCard


class OfflineGateway:
    """All constructor dependencies and row/object inputs are trusted internal services.

    Not an HTTP handler. Identity resolver must authenticate the context; policy
    must enforce entitlement and export permission. No external execution.
    """
    def __init__(self, ledger, *, resolve_actor, clock, policy, planner=plan):
        self.ledger, self.resolve_actor, self.clock = ledger, resolve_actor, clock
        self.policy, self.planner = policy, planner

    def prepare(self, context, row, symbol, objects, *, provider, model_id, locale='en'):
        actor = self.resolve_actor(context)
        require(isinstance(actor, str) and bool(actor))
        now = self.clock()
        native = self.planner(row, symbol, now, objects, locale=locale)
        require(native['state'] == 'NATIVE_READY')
        payload_hash = native['native']['payload_hash']
        limit = self.policy(actor, provider, model_id, payload_hash)
        require(isinstance(limit, Limits) and isinstance(limit.rate, RateCard))
        rate = limit.rate
        require((rate.provider, rate.model_id) == (provider, model_id) and
                integer(limit.cap_microusd, 1, 100000) and
                integer(limit.max_input_tokens, 1, 1000000) and
                integer(limit.max_output_tokens, 1, 512) and
                integer(rate.input_per_million_microusd, 0, 10**12) and
                integer(rate.output_per_million_microusd, 0, 10**12))
        ceiling = (limit.max_input_tokens*rate.input_per_million_microusd +
                   limit.max_output_tokens*rate.output_per_million_microusd + 999999)//1000000
        require(ceiling <= limit.cap_microusd)
        approval = ExportApproval(provider, model_id, payload_hash, now+60000,
                                  limit.cap_microusd, limit.max_output_tokens)
        planned = self.planner(row, symbol, now, objects, locale=locale, provider=provider,
                               model_id=model_id, approval=approval,
                               remaining_microusd=self.ledger.remaining(actor))
        require(planned['state'] == 'EXTERNAL_PLAN_ONLY' and
                planned['native']['payload_hash'] == payload_hash)
        binding = bind(planned, token_hex(16), self.clock())
        _, actual = unpack(binding)
        require((actual['provider'],actual['model_id'],actual['expires_ms'],
                 actual['max_cost_microusd'],actual['max_output_tokens']) ==
                (provider,model_id,approval.expires_ms,limit.cap_microusd,limit.max_output_tokens))
        require(len(binding.payload) <= 16384 and len(binding.plan) <= 4096)
        # Bytes are an offline size limit, not a verified provider token count.
        require(len(binding.payload) <= limit.max_input_tokens)
        signed = self.ledger.sign(actor, binding, self.clock())
        reservation = self.ledger.reserve(actor, binding, signed, self.clock(), clock=self.clock)
        return binding, reservation

    def complete(self, context, request_id, raw_response):
        """Always reload the authenticated server-owned snapshot by actor and ID."""
        actor = self.resolve_actor(context)
        require(isinstance(actor, str) and bool(actor))
        # Backwards compatibility: a legacy Binding supplies only its ID.
        if isinstance(request_id, Binding):
            request_id = request_id.request_id
        binding = self.ledger.load_held(actor, request_id, self.clock())
        result = validate_response(binding, strict_json(raw_response), self.clock())
        # Actor-scoped atomic transition. No usage refunds or provider authority.
        self.ledger.retain_cap(actor, binding.request_id, clock=self.clock)
        return {**result, 'provider_execution_authorized': False,
                'usage_status': 'UNVERIFIED_CAP_RETAINED'}
