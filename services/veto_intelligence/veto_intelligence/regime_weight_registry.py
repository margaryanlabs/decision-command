from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal

from .model_weight_versions import ModelWeightVersion, verify_weight_version
from .regime_model_governance import MarketRegime


@dataclass(frozen=True)
class RegimeWeightBinding:
    regime: MarketRegime
    weight_version: ModelWeightVersion


class RegimeWeightRegistry:
    def __init__(self, bindings: tuple[RegimeWeightBinding, ...] = ()) -> None:
        self._bindings: dict[MarketRegime, ModelWeightVersion] = {}
        for binding in bindings:
            self.bind(binding.regime, binding.weight_version)
        self.assert_isolated_versions()

    def bind(self, regime: MarketRegime, version: ModelWeightVersion) -> None:
        if not verify_weight_version(version):
            raise ValueError("weight version integrity verification failed")
        for other_regime, current in self._bindings.items():
            if other_regime is not regime and current.version_id == version.version_id:
                raise ValueError("one production weight version cannot be shared across multiple regimes")
        self._bindings[regime] = version

    def get(self, regime: MarketRegime) -> ModelWeightVersion:
        try:
            return self._bindings[regime]
        except KeyError as exc:
            raise KeyError(f"no production weight version bound for regime {regime.value}") from exc

    def resolve_weights(self, regime: MarketRegime) -> dict[str, Decimal]:
        return dict(self.get(regime).weights)

    def assert_isolated_versions(self) -> None:
        versions = [row.version_id for row in self._bindings.values()]
        if len(versions) != len(set(versions)):
            raise ValueError("one production weight version cannot be shared across multiple regimes")

    def regimes(self) -> tuple[MarketRegime, ...]:
        return tuple(sorted(self._bindings, key=lambda row: row.value))
