# V191 Multimodel Financial Intelligence

V191 adds specialized external-model evidence around VETO without replacing VETO's decision authority.

## Providers

- `KRONOS`: market-sequence / OHLCV foundation-model evidence.
- `FINGPT`: financial narrative/event evidence.
- `FINRL_POLICY`: research-only shadow policy candidates.
- `TRADING_AGENTS`: adversarial council research runtime.
- `VETO_CORE`: existing regime/admission/portfolio evidence represented inside the multimodel comparison layer.

## Authority boundary

External providers are sensors. They cannot:

- override the canonical VETO regime;
- mutate Admission factor weights;
- change Capital Governor or Portfolio Brain state;
- alter Bot Control;
- promote themselves to production;
- submit/cancel exchange orders.

Every new Python and database contract hard-codes those authority flags to false.

## Runtime configuration

Providers are optional and disabled by default:

- `VETO_KRONOS_ENABLED`
- `VETO_KRONOS_MODEL_ID` (default `NeoQuasar/Kronos-small`)
- `VETO_KRONOS_ENDPOINT`
- `VETO_FINGPT_ENABLED`
- `VETO_FINGPT_MODEL_ID`
- `VETO_FINGPT_ENDPOINT`
- `VETO_FINRL_ENABLED`
- `VETO_FINRL_POLICY_ID`
- `VETO_FINRL_ENDPOINT`
- `VETO_TRADING_AGENTS_ENABLED`
- `VETO_TRADING_AGENTS_MODEL_ID`
- `VETO_TRADING_AGENTS_ENDPOINT`

Keeping inference behind endpoints/adapters avoids forcing GPU/large-model dependencies into the VETO core runtime.

## Pipeline

1. VETO Core emits its existing canonical evidence.
2. Optional providers emit normalized `ModelEvidence`.
3. `assess_multimodel_disagreement()` computes consensus and disagreement.
4. Optional Bull/Bear/Risk/Regime/Execution/Contrarian opinions are aggregated by the adversarial council.
5. `evaluate_multimodel_pipeline()` emits an advisory `review_required` artifact.
6. Existing VETO Decision Engine remains responsible for decision semantics.
7. Existing portfolio/risk/execution gates remain downstream and independent.
8. Provider evidence and assessments are persisted with immutable lineage for closed-loop evaluation.
9. Kronos/FinRL combinations are evaluated only through `shadow_model_lab` until sufficient OOS evidence exists and a separately governed promotion process approves any change.

## Integration policy

Do not import third-party model frameworks into VETO core execution paths. Run heavyweight models as isolated inference services and normalize their outputs through the provider contracts in this package. This makes failures fail-open for signal availability while VETO's own risk/execution system continues to fail closed.
