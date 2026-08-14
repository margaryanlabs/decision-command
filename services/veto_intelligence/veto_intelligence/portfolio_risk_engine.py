from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from math import sqrt
from typing import Literal, Mapping, Sequence

PortfolioAction = Literal["ALLOW", "REDUCE", "NO_TRADE"]


@dataclass(frozen=True)
class PositionRisk:
    symbol: str
    side: Literal["LONG", "SHORT"]
    notional_usd: Decimal
    risk_usd: Decimal
    factor: str = "CRYPTO_BETA"

    @property
    def signed_notional(self) -> Decimal:
        return self.notional_usd if self.side == "LONG" else -self.notional_usd


@dataclass(frozen=True)
class PortfolioLimits:
    max_gross_exposure_multiple: Decimal = Decimal("2.0")
    max_net_exposure_multiple: Decimal = Decimal("1.25")
    max_single_symbol_fraction: Decimal = Decimal("0.40")
    max_factor_fraction: Decimal = Decimal("0.65")
    max_pair_correlation: Decimal = Decimal("0.85")
    max_portfolio_risk_fraction: Decimal = Decimal("0.025")
    max_expected_shortfall_fraction: Decimal = Decimal("0.035")


@dataclass(frozen=True)
class PortfolioAssessment:
    action: PortfolioAction
    size_multiplier: Decimal
    gross_exposure_multiple: Decimal
    net_exposure_multiple: Decimal
    portfolio_risk_fraction: Decimal
    expected_shortfall_fraction: Decimal
    max_symbol_fraction: Decimal
    max_factor_fraction: Decimal
    max_correlated_overlap: Decimal
    reasons: tuple[str, ...]

    def assert_new_risk_allowed(self) -> None:
        if self.action == "NO_TRADE":
            raise PermissionError("; ".join(self.reasons) or "Portfolio risk gate rejected new risk.")


def _corr(a: str, b: str, correlations: Mapping[tuple[str, str], Decimal]) -> Decimal:
    if a == b:
        return Decimal("1")
    return correlations.get((a, b), correlations.get((b, a), Decimal("0")))


def assess_portfolio(
    *,
    equity_usd: Decimal,
    existing: Sequence[PositionRisk],
    proposed: PositionRisk,
    correlations: Mapping[tuple[str, str], Decimal],
    limits: PortfolioLimits = PortfolioLimits(),
    shock_fraction: Decimal = Decimal("0.03"),
) -> PortfolioAssessment:
    """Fail-closed portfolio admission using concentration, correlation and ES proxies.

    Concentration is measured against account equity, not against the sum of current
    gross exposure. Using gross exposure as the denominator falsely labels a small,
    genuinely diversified portfolio as concentrated simply because it contains only
    two positions. Gross/net leverage are governed separately.
    """
    if equity_usd <= 0:
        return PortfolioAssessment("NO_TRADE", Decimal("0"), *(Decimal("0"),) * 7, ("account equity must be positive",))
    if proposed.notional_usd <= 0 or proposed.risk_usd <= 0:
        return PortfolioAssessment("NO_TRADE", Decimal("0"), *(Decimal("0"),) * 7, ("proposed notional/risk must be positive",))

    positions = list(existing) + [proposed]
    gross = sum((abs(p.notional_usd) for p in positions), Decimal("0"))
    net = abs(sum((p.signed_notional for p in positions), Decimal("0")))
    total_risk = sum((abs(p.risk_usd) for p in positions), Decimal("0"))
    gross_mult = gross / equity_usd
    net_mult = net / equity_usd
    risk_fraction = total_risk / equity_usd

    symbol_totals: dict[str, Decimal] = {}
    factor_totals: dict[str, Decimal] = {}
    for p in positions:
        symbol_totals[p.symbol] = symbol_totals.get(p.symbol, Decimal("0")) + abs(p.notional_usd)
        factor_totals[p.factor] = factor_totals.get(p.factor, Decimal("0")) + abs(p.notional_usd)

    # Concentration limits express capital-at-risk relative to account equity. This
    # remains meaningful when the portfolio is lightly invested, while gross and net
    # exposure multiples independently constrain total leverage.
    max_symbol_fraction = max(symbol_totals.values(), default=Decimal("0")) / equity_usd
    max_factor_fraction = max(factor_totals.values(), default=Decimal("0")) / equity_usd

    # Correlation-aware shock aggregation. Opposite directions offset only when the
    # empirical correlation is positive; same-direction highly correlated positions
    # increase effective loss under a common shock.
    variancelike = Decimal("0")
    for i, p in enumerate(positions):
        wi = p.signed_notional / equity_usd
        variancelike += wi * wi
        for q in positions[i + 1 :]:
            wj = q.signed_notional / equity_usd
            variancelike += Decimal("2") * wi * wj * _corr(p.symbol, q.symbol, correlations)
    sigma_proxy = Decimal(str(sqrt(float(max(Decimal("0"), variancelike)))))
    expected_shortfall_fraction = sigma_proxy * shock_fraction * Decimal("1.25")

    correlated_overlap = Decimal("0")
    for p in existing:
        if p.side == proposed.side:
            correlated_overlap = max(correlated_overlap, _corr(p.symbol, proposed.symbol, correlations))

    reasons: list[str] = []
    hard = False
    reduce = False
    if gross_mult > limits.max_gross_exposure_multiple:
        hard = True; reasons.append("gross exposure limit exceeded")
    if net_mult > limits.max_net_exposure_multiple:
        hard = True; reasons.append("net directional exposure limit exceeded")
    if risk_fraction > limits.max_portfolio_risk_fraction:
        hard = True; reasons.append("aggregate stop-risk limit exceeded")
    if expected_shortfall_fraction > limits.max_expected_shortfall_fraction:
        hard = True; reasons.append("correlation-aware expected shortfall limit exceeded")
    if max_symbol_fraction > limits.max_single_symbol_fraction:
        reduce = True; reasons.append("single-symbol concentration is high")
    if max_factor_fraction > limits.max_factor_fraction:
        reduce = True; reasons.append("factor concentration is high")
    if correlated_overlap > limits.max_pair_correlation:
        reduce = True; reasons.append("proposed trade duplicates highly correlated same-direction exposure")

    if hard:
        return PortfolioAssessment("NO_TRADE", Decimal("0"), gross_mult, net_mult, risk_fraction,
                                   expected_shortfall_fraction, max_symbol_fraction, max_factor_fraction,
                                   correlated_overlap, tuple(reasons))
    if reduce:
        multiplier = Decimal("0.50") if len(reasons) == 1 else Decimal("0.25")
        return PortfolioAssessment("REDUCE", multiplier, gross_mult, net_mult, risk_fraction,
                                   expected_shortfall_fraction, max_symbol_fraction, max_factor_fraction,
                                   correlated_overlap, tuple(reasons))
    return PortfolioAssessment("ALLOW", Decimal("1"), gross_mult, net_mult, risk_fraction,
                               expected_shortfall_fraction, max_symbol_fraction, max_factor_fraction,
                               correlated_overlap, ())
