"""Manual local QA entry point; no HTTP endpoint or scheduler."""
import json
import os
import sys
from time import time

from .sentinel_spot_archive import load_indexed_flow, SYMBOLS, STEP, ArchiveUnavailable

MAX_AGE = 2 * STEP


def main(argv=None):
    args = sys.argv[1:] if argv is None else argv
    if os.getenv("VETO_SENTINEL_SPOT_QA_ENABLED") != "true" or os.getenv("VETO_MARKET_BRIEF_SOURCE_APPROVED") != "true":
        return 2
    try:
        if len(args) != 2 or args[0] not in SYMBOLS or not args[1].isascii() or not args[1].isdigit() or len(args[1]) != 13:
            return 2
        symbol, period = args[0], int(args[1])
        now = int(time() * 1000)
        if period % STEP or not 0 <= now-period <= MAX_AGE:
            return 2
        # Server-owned configuration; never a grant supplied by the request.
        raw_grant = os.environ.get("VETO_SENTINEL_SPOT_QA_GRANT", "")
        if not 0 < len(raw_grant) <= 4096:
            return 2
        grant = json.loads(raw_grant)
        envelope = load_indexed_flow(symbol, period, now, now, MAX_AGE, grant)
        print(json.dumps(envelope, allow_nan=False, separators=(",", ":")))
        return 0
    except ArchiveUnavailable as exc:
        return {"NO_COMPLETED_OBSERVATION": 4, "RIGHTS_NOT_ADMITTED": 5, "SOURCE_APPROVAL_REQUIRED": 5}.get(str(exc), 3)
    except Exception:
        # Do not expose credential, database, object path or raw payload errors.
        return 3


if __name__ == "__main__":
    raise SystemExit(main())
