# Offline research experiments after V201

The Qlib boundary validates point-in-time datasets and builds frames. The new
`research_experiment.run_research_experiment` additionally fits and evaluates a
deterministic ridge baseline, a training-mean baseline and a flat baseline.
This is an offline NumPy experiment runner, not Qlib training integration or a
production trading model. No worker, database, admission rule or execution
permission is changed.

```python
import json
from veto_intelligence.qlib_bridge import prepare_research_dataset
from veto_intelligence.research_factory import CostModel
from veto_intelligence.research_experiment import ExperimentConfig, run_research_experiment

# rows must contain real ResearchRow records with feature/label availability,
# universe membership timestamps, methodology versions and source lineage.
dataset = prepare_research_dataset(
    rows, feature_names=selected_features, as_of=cutoff,
    cost_model=CostModel(taker_fee_bps=5.5, slippage_bps=1.5, adverse_selection_bps=1),
)
report = run_research_experiment(dataset, ExperimentConfig(
    train=240, test=60, purge=10, embargo=10,
    ridge_alpha=1.0, signal_threshold_bps=15,
))
print(json.dumps(report, sort_keys=True, allow_nan=False))
```

Window sizes count distinct timestamps, not rows; assets observed at the same
time stay together. Each fold uses a fresh model and training-only centering
and scaling. Training labels must have ended and been available strictly before
the first test timestamp. At least two usable folds and 30 training rows per
fold are required by default; these are engineering minimums, not evidence of
statistical significance. Invalid, private, insufficient or numerically unstable
inputs raise an error without producing a completed report.

Experiment identity includes dataset lineage fingerprint, configuration,
algorithm version and NumPy version. The result has its own content fingerprint.
Raw source references and instrument IDs are not copied into prediction rows.
Reports still contain research features in the manifest, timestamps and measured
labels: treat them as internal research artifacts, not an approved public API.

Predictions are gross label returns in bps. A fixed threshold selects a hypothetical
long, short or no-trade observation. Each active observation pays one round-trip
cost; a no-trade observation pays none. Metrics are observation-weighted mean
errors and returns, both overall and per fold. They are not portfolio returns:
labels may overlap, instruments can have unequal coverage, and capital is not
allocated. No Sharpe, profit probability, annualized return or promotion score is
reported. Funding, borrow, capacity, latency and queue effects are not modeled.

Choose features, windows, alpha and threshold before reading OOS results. Repeated
experimentation is not protected from multiple-testing bias by walk-forward
splits alone. Separate untouched holdouts, research review, the existing shadow
process and governance are still required before any production consideration.

Validation uses synthetic fixtures only. No claim of trained market edge, live
data coverage or production deployment follows from these tests.

```sh
PYTHONPATH=services/veto_intelligence python -m pytest \
  services/veto_intelligence/tests/test_research_experiment.py \
  services/veto_intelligence/tests/test_v200_research.py \
  services/veto_intelligence/tests/test_research_factory.py -q
```
