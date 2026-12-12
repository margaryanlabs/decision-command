"""Keep failed benchmark attempts in the denominator; never report raw errors."""


def safe_attempt(planner, *args, **kwargs):
    try:
        result = planner(*args, **kwargs)
        if not isinstance(result, dict):
            return {}, "INVALID_RESULT"
        native = result.get("native")
        if native is not None and not isinstance(native, dict):
            return {}, "INVALID_RESULT"
        if isinstance(native, dict):
            payload = native.get("payload")
            if payload is not None and not isinstance(payload, dict):
                return {}, "INVALID_RESULT"
        return result, None
    except Exception:
        return {}, "PLANNER_ERROR"
