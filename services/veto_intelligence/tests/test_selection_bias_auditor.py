from veto_intelligence.selection_bias_auditor import ExperimentOutcomeObservation, audit_selection_bias


def obs(arm, state="COMPLETE", regime="TREND"):
    return ExperimentOutcomeObservation(arm, state, "BTCUSDT", regime, "HIGH", "DEEP", "US")


def test_symmetric_completion_clears():
    rows = [obs("INCUMBENT") for _ in range(50)] + [obs("CHALLENGER") for _ in range(50)]
    result = audit_selection_bias(rows)
    assert result.decision == "CLEAR"


def test_challenger_missing_outcomes_blocks_promotion():
    rows = [obs("INCUMBENT") for _ in range(50)]
    rows += [obs("CHALLENGER") for _ in range(35)] + [obs("CHALLENGER", "TIMEOUT") for _ in range(15)]
    result = audit_selection_bias(rows)
    assert result.decision == "BLOCK_PROMOTION"
    assert result.challenger_missing_rate > result.incumbent_missing_rate


def test_reason_asymmetry_creates_watch_before_hard_block():
    rows = [obs("INCUMBENT") for _ in range(46)] + [obs("INCUMBENT", "TIMEOUT") for _ in range(4)]
    rows += [obs("CHALLENGER") for _ in range(42)] + [obs("CHALLENGER", "BOOK_MISSING") for _ in range(8)]
    result = audit_selection_bias(rows, block_missing_gap=__import__('decimal').Decimal('0.20'), block_absolute_missing_rate=__import__('decimal').Decimal('0.25'))
    assert result.decision == "WATCH"
    assert "BOOK_MISSING" in result.asymmetric_failure_reasons


def test_small_sample_never_clears_for_promotion():
    rows = [obs("INCUMBENT") for _ in range(10)] + [obs("CHALLENGER") for _ in range(10)]
    assert audit_selection_bias(rows).decision == "WATCH"
