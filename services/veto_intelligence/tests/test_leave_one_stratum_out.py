from decimal import Decimal

from veto_intelligence.leave_one_stratum_out import StratumEpisode, assess_leave_one_stratum_out


def s(symbol, regime, vol, liq, session):
    return (symbol, regime, vol, liq, session)


def test_robust_policy_passes():
    rows = []
    for key, ret in [
        (s("BTCUSDT", "TREND", "HIGH", "DEEP", "US"), "2.0"),
        (s("ETHUSDT", "TREND", "HIGH", "DEEP", "US"), "1.5"),
        (s("BTCUSDT", "RANGE", "LOW", "DEEP", "EU"), "1.0"),
    ]:
        rows.extend(StratumEpisode(key, Decimal(ret)) for _ in range(40))
    result = assess_leave_one_stratum_out(rows)
    assert result.decision == "PASS"


def test_single_stratum_dependency_blocks():
    rows = []
    rows.extend(StratumEpisode(s("BTCUSDT", "TREND", "HIGH", "DEEP", "US"), Decimal("6")) for _ in range(40))
    rows.extend(StratumEpisode(s("ETHUSDT", "RANGE", "LOW", "DEEP", "EU"), Decimal("-1")) for _ in range(40))
    rows.extend(StratumEpisode(s("SOLUSDT", "RANGE", "LOW", "THIN", "ASIA"), Decimal("-1")) for _ in range(40))
    result = assess_leave_one_stratum_out(rows)
    assert result.decision == "BLOCK"


def test_small_sample_watches():
    rows = [StratumEpisode(s("BTCUSDT", "TREND", "HIGH", "DEEP", "US"), Decimal("2")) for _ in range(20)]
    result = assess_leave_one_stratum_out(rows)
    assert result.decision == "WATCH"
