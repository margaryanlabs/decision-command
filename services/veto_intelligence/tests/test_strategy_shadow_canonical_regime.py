from __future__ import annotations

import inspect

from veto_intelligence.strategy_shadow_runner import emit_strategy_shadow_signals


def test_strategy_shadow_signal_lookup_resolves_canonical_instrument_ids() -> None:
    source = inspect.getsource(emit_strategy_shadow_signals)

    assert "select canonical_id from veto.instruments" in source
    assert "upper(canonical_asset)=upper($1)" in source
