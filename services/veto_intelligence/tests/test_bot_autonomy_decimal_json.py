from __future__ import annotations

import json
from decimal import Decimal

from veto_intelligence.bot_autonomy_runner import _jsonable


def test_jsonable_converts_nested_decimals() -> None:
    result = _jsonable(
        {
            "score": Decimal("12.34"),
            "nested": [Decimal("0.5"), {"confidence": Decimal("0.875")}],
        }
    )

    assert result == {
        "score": 12.34,
        "nested": [0.5, {"confidence": 0.875}],
    }
    json.dumps(result)
