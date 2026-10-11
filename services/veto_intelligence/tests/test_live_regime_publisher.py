from veto_intelligence.live_regime_publisher import _dict_row, _json_value


def test_regime_publisher_normalizes_mapping_rows():
    row = _dict_row({"primary_regime": "TREND", "confidence": 83})
    assert row["primary_regime"] == "TREND"
    assert row["confidence"] == 83


def test_regime_publisher_decodes_json_without_fabricating_fallback():
    assert _json_value('{"TREND":72,"RANGE":28}', {}) == {"TREND": 72, "RANGE": 28}
    assert _json_value("not-json", {}) == {}



def test_regime_partial_db_error_propagates_after_other_symbols_attempted(monkeypatch):
    import asyncio
    import pytest
    from veto_intelligence import live_regime_publisher as module

    attempted = []

    async def mocked(conn, symbol):
        attempted.append(symbol)
        if symbol == "BTC":
            raise TimeoutError("DB overloaded")
        return True

    class Context:
        async def __aenter__(self):
            return object()
        async def __aexit__(self, *args):
            return False

    class Pool:
        def acquire(self):
            return Context()

    monkeypatch.setattr(module, "publish_symbol_regime", mocked)
    with pytest.raises(RuntimeError, match="LIVE_REGIME_PARTIAL_FAILURE: 1/2"):
        asyncio.run(module.publish_live_regime_once(Pool(), ("BTC", "ETH")))
    assert attempted == ["BTC", "ETH"]
