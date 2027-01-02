"""Read the collector's receipt history. The API container needs no macro keys."""

import json
import re
from collections import defaultdict

from .exchange import number
from .history import connect_history
from .macro import ADAPTERS, MINUTE, DataProviderRegistry, Receipt

# Select the entire latest receipt group so conflicting writes cannot win by row order.
SQL = """
SELECT provider, series, unit, received_ms, period_ms, status, value, reason
FROM quant_macro
WHERE (provider, received_ms) IN
  (SELECT provider, max(received_ms) FROM quant_macro WHERE received_ms <= {cutoff:Int64} GROUP BY provider)
LIMIT 256
FORMAT JSONEachRow
"""


def project_receipts(rows, cutoff):
    registry = DataProviderRegistry()
    versions = defaultdict(set)
    adapters = {a.provider: a for a in ADAPTERS}
    for row in rows:
        adapter = adapters[row["provider"]]
        stamp = int(row["received_ms"])
        if not 0 < stamp <= cutoff or row["series"] != adapter.series or row["unit"] != adapter.unit:
            raise ValueError("invalid receipt")
        if row["status"] in {"LIVE", "DELAYED"}:
            period = int(row["period_ms"])
            if not 0 < period <= stamp or row["reason"]:
                raise ValueError("future or ambiguous observation")
            receipt = Receipt(stamp, period, number(row["value"]))
        elif row["status"] in {"STALE", "UNAVAILABLE"} and row["value"] is None:
            error = row["reason"] or row["status"]
            if not re.fullmatch(r"HTTP_[0-9]{3}|MISSING_KEY|INVALID_RESPONSE|TRANSPORT_ERROR|STALE|UNAVAILABLE|BLS_(?:AUTH|QUOTA|REJECTED|NO_DATA|NON_JSON)", error):
                error = "UNAVAILABLE"
            receipt = Receipt(stamp, error=error)
        else:
            raise ValueError("invalid receipt state")
        versions[adapter.provider].add(receipt)
    for name, items in versions.items():
        registry._history[name].extend(items)
    result = registry.snapshot(cutoff)
    for row in result:
        if row["received_ms"] is not None and cutoff - row["received_ms"] > 20 * MINUTE:
            row.update(status="STALE", value=None, reason="COLLECTOR_LATE")
    return result


async def recorded(cutoff):
    async with connect_history() as store:
        sink = store.sink
        response = await sink.client.post(sink.endpoint, params={
            "database": sink.database, "query": SQL, "param_cutoff": cutoff,
        })
        response.raise_for_status()
        rows = [json.loads(line) for line in response.text.splitlines()]
        if len(rows) >= 256:
            raise ValueError("ambiguous receipt group")
        return project_receipts(rows, cutoff)
