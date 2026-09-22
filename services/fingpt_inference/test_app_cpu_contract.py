from pathlib import Path


def _source() -> str:
    return (
        Path(__file__).resolve().parent
        / "app_cpu.py"
    ).read_text(encoding="utf-8")


def test_llama_runtime_supports_requested_logprobs():
    source = _source()
    assert "logits_all=True" in source
    assert "logprobs=5" in source
    assert "logits_all=False" not in source


def test_infer_failures_are_observable_and_sentiment_aliases_are_bounded():
    source = _source()
    assert "fingpt-infer-error" in source
    assert '"bearish"' in source
    assert '"bullish"' in source
    assert '"mixed"' in source


def test_inference_grammar_allows_only_canonical_sentiment_labels():
    source = _source()
    assert "LlamaGrammar" in source
    assert 'root ::= "negative" | "neutral" | "positive"' in source
    assert "grammar=grammar" in source
