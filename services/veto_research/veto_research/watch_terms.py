"""Defensive semantic admission for active prospective watch terms."""
import math


def validate_active_terms(watch, step, max_timestamp):
    direction = watch.get("direction")
    confirmation, invalidation = watch.get("confirmation"), watch.get("invalidation")
    if (direction not in ("UP", "DOWN")
            or any(type(x) not in (int, float) or not 0 < x <= 1e12
                   or not math.isfinite(x) for x in (confirmation, invalidation))
            or not (invalidation < confirmation if direction == "UP" else confirmation < invalidation)):
        raise ValueError("invalid active watch thresholds")
    prior, created, expiry = (watch.get(k) for k in ("last_observed_ms", "created_ms", "expires_ms"))
    if (any(type(t) is not int or not 10**12 <= t <= max_timestamp for t in (prior, created, expiry))
            or prior % step or expiry % step or prior >= expiry or created >= expiry
            or created >= prior + step or expiry - prior > 24 * step):
        raise ValueError("invalid active watch chronology")
