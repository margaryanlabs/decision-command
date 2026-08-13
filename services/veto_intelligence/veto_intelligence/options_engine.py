from __future__ import annotations

import asyncio
from dataclasses import dataclass, replace
from datetime import datetime, timezone
from statistics import median
from typing import Iterable

import httpx


OPTIONS_FEATURE_VERSION = "options-surface-v1"
DERIBIT_API = "https://www.deribit.com/api/v2"


@dataclass(slots=True, frozen=True)
class OptionObservation:
    provider: str
    instrument_name: str
    underlying: str
    expiry: datetime
    strike: float
    option_type: str
    observed_at: datetime
    underlying_price: float
    mark_iv: float | None
    bid_iv: float | None
    ask_iv: float | None
    delta: float | None
    gamma: float | None
    vega: float | None
    theta: float | None
    open_interest: float | None
    volume_24h: float | None
    quality: float
    source_reference: str


@dataclass(slots=True, frozen=True)
class OptionsSurface:
    underlying: str
    observed_at: datetime
    atm_iv: float | None
    atm_iv_change: float | None
    term_structure_slope: float | None
    put_call_skew: float | None
    risk_reversal_25d: float | None
    total_open_interest: float | None
    sample_size: int
    quality: float
    expiry_count: int
    calculation_version: str = OPTIONS_FEATURE_VERSION


def parse_deribit_name(name: str) -> tuple[str, datetime, float, str]:
    parts = name.split("-")
    if len(parts) != 4 or parts[3] not in {"C", "P"}:
        raise ValueError(f"Unsupported Deribit option instrument {name!r}")
    expiry = datetime.strptime(parts[1].upper(), "%d%b%y").replace(
        hour=8, tzinfo=timezone.utc
    )
    return parts[0], expiry, float(parts[2]), "call" if parts[3] == "C" else "put"


def parse_deribit_summary(
    row: dict[str, object], *, observed_at: datetime
) -> OptionObservation | None:
    name = str(row.get("instrument_name") or "")
    try:
        underlying, expiry, strike, option_type = parse_deribit_name(name)
        underlying_price = float(row.get("underlying_price") or 0)
    except (TypeError, ValueError):
        return None
    if underlying_price <= 0:
        return None
    def optional(key: str) -> float | None:
        value = row.get(key)
        try:
            return None if value is None else float(value)
        except (TypeError, ValueError):
            return None
    return OptionObservation(
        "deribit",
        name,
        underlying,
        expiry,
        strike,
        option_type,
        observed_at,
        underlying_price,
        optional("mark_iv"),
        optional("bid_iv"),
        optional("ask_iv"),
        None,
        None,
        None,
        None,
        optional("open_interest"),
        optional("volume"),
        78.0,
        f"deribit:book-summary:{name}",
    )


def enrich_from_ticker(
    observation: OptionObservation, ticker: dict[str, object]
) -> OptionObservation:
    greeks = ticker.get("greeks") if isinstance(ticker.get("greeks"), dict) else {}
    def optional(mapping: dict[str, object], key: str) -> float | None:
        value = mapping.get(key)
        try:
            return None if value is None else float(value)
        except (TypeError, ValueError):
            return None
    return replace(
        observation,
        mark_iv=optional(ticker, "mark_iv") or observation.mark_iv,
        bid_iv=optional(ticker, "bid_iv") or observation.bid_iv,
        ask_iv=optional(ticker, "ask_iv") or observation.ask_iv,
        delta=optional(greeks, "delta"),
        gamma=optional(greeks, "gamma"),
        vega=optional(greeks, "vega"),
        theta=optional(greeks, "theta"),
        quality=90.0,
        source_reference=f"deribit:ticker:{observation.instrument_name}",
    )


class DeribitOptionsAdapter:
    provider_id = "deribit"

    def __init__(self, client: httpx.AsyncClient | None = None) -> None:
        self.client = client

    async def fetch_chain(
        self,
        currency: str,
        *,
        hydrate_near_money: int = 24,
    ) -> list[OptionObservation]:
        currency = currency.upper()
        if not currency.isalnum() or len(currency) > 10:
            raise ValueError("Invalid Deribit currency")
        owned = self.client is None
        client = self.client or httpx.AsyncClient(
            headers={"User-Agent": "VETO-Intelligence/0.2"}, timeout=10.0
        )
        try:
            response = await client.get(
                f"{DERIBIT_API}/public/get_book_summary_by_currency",
                params={"currency": currency, "kind": "option"},
            )
            response.raise_for_status()
            observed_at = datetime.now(timezone.utc)
            rows = [
                parsed
                for row in (response.json().get("result") or [])
                if isinstance(row, dict)
                and (parsed := parse_deribit_summary(row, observed_at=observed_at)) is not None
            ]
            nearest = sorted(
                rows,
                key=lambda row: (
                    row.expiry,
                    abs(row.strike - row.underlying_price) / row.underlying_price,
                ),
            )[: max(0, hydrate_near_money)]
            semaphore = asyncio.Semaphore(8)
            async def hydrate(row: OptionObservation) -> OptionObservation:
                async with semaphore:
                    result = await client.get(
                        f"{DERIBIT_API}/public/ticker",
                        params={"instrument_name": row.instrument_name},
                    )
                    result.raise_for_status()
                    payload = result.json().get("result") or {}
                    return enrich_from_ticker(row, payload) if isinstance(payload, dict) else row
            hydrated = await asyncio.gather(*(hydrate(row) for row in nearest), return_exceptions=True)
            replacements = {
                row.instrument_name: row
                for row in hydrated
                if isinstance(row, OptionObservation)
            }
            return [replacements.get(row.instrument_name, row) for row in rows]
        finally:
            if owned:
                await client.aclose()


def build_options_surface(
    rows: Iterable[OptionObservation],
    *,
    previous_atm_iv: float | None = None,
    minimum_contracts: int = 8,
) -> OptionsSurface:
    chain = [row for row in rows if row.mark_iv is not None and row.underlying_price > 0]
    if not chain:
        return OptionsSurface("UNKNOWN", datetime.now(timezone.utc), None, None, None, None, None, None, 0, 0.0, 0)
    underlying = chain[0].underlying
    observed_at = max(row.observed_at for row in chain)
    expiries = sorted({row.expiry for row in chain})
    by_expiry = {expiry: [row for row in chain if row.expiry == expiry] for expiry in expiries}
    atm_by_expiry: list[tuple[datetime, float]] = []
    for expiry, expiry_rows in by_expiry.items():
        nearest_distance = min(abs(row.strike - row.underlying_price) for row in expiry_rows)
        nearest = [row.mark_iv for row in expiry_rows if abs(row.strike - row.underlying_price) == nearest_distance and row.mark_iv is not None]
        if nearest:
            atm_by_expiry.append((expiry, median(nearest)))
    atm = atm_by_expiry[0][1] if atm_by_expiry else None
    term = None
    if len(atm_by_expiry) >= 2:
        days = (atm_by_expiry[-1][0] - atm_by_expiry[0][0]).total_seconds() / 86_400
        term = None if days <= 0 else (atm_by_expiry[-1][1] - atm_by_expiry[0][1]) / days
    front = by_expiry[expiries[0]]
    puts = [row for row in front if row.option_type == "put" and row.mark_iv is not None]
    calls = [row for row in front if row.option_type == "call" and row.mark_iv is not None]
    put_atm = min(puts, key=lambda row: abs(row.strike-row.underlying_price)).mark_iv if puts else None
    call_atm = min(calls, key=lambda row: abs(row.strike-row.underlying_price)).mark_iv if calls else None
    skew = None if put_atm is None or call_atm is None else put_atm - call_atm
    put25 = min((row for row in puts if row.delta is not None), key=lambda row: abs(abs(row.delta or 0)-0.25), default=None)
    call25 = min((row for row in calls if row.delta is not None), key=lambda row: abs(abs(row.delta or 0)-0.25), default=None)
    rr25 = None if put25 is None or call25 is None else (call25.mark_iv or 0) - (put25.mark_iv or 0)
    oi_values = [row.open_interest for row in chain if row.open_interest is not None]
    quality = sum(row.quality for row in chain) / len(chain)
    if len(chain) < minimum_contracts:
        quality *= len(chain) / minimum_contracts
    return OptionsSurface(
        underlying,
        observed_at,
        atm,
        None if atm is None or previous_atm_iv is None else atm - previous_atm_iv,
        term,
        skew,
        rr25,
        None if not oi_values else sum(oi_values),
        len(chain),
        round(quality, 1),
        len(expiries),
    )
