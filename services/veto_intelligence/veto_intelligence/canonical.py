from __future__ import annotations

import hashlib
import json
from collections import deque
from dataclasses import dataclass, field
from datetime import datetime, timezone
from enum import StrEnum
from typing import Any, Iterable


SCHEMA_VERSION = "market-observation-v1"


class AssetClass(StrEnum):
    CRYPTO = "crypto"
    EQUITY = "equity"
    INDEX = "index"
    FX = "fx"
    RATE = "rate"
    COMMODITY = "commodity"
    MACRO = "macro"


class MarketType(StrEnum):
    SPOT = "spot"
    PERPETUAL = "perpetual"
    FUTURE = "future"
    OPTION = "option"
    DEX_POOL = "dex_pool"
    LENDING = "lending"
    INDEX = "index"
    MACRO_SERIES = "macro_series"


class ContractType(StrEnum):
    NONE = "none"
    LINEAR = "linear"
    INVERSE = "inverse"
    EUROPEAN_CALL = "european_call"
    EUROPEAN_PUT = "european_put"


@dataclass(slots=True, frozen=True)
class CanonicalInstrument:
    canonical_id: str
    asset: str
    quote_currency: str
    asset_class: AssetClass
    market_type: MarketType
    venue: str
    provider_symbol: str
    contract_type: ContractType = ContractType.NONE
    expiry: datetime | None = None
    tick_size: float | None = None
    contract_multiplier: float = 1.0
    chain: str | None = None
    base_address: str | None = None
    quote_address: str | None = None
    metadata_version: str = "instrument-v1"


@dataclass(slots=True, frozen=True)
class NormalizedObservation:
    provider: str
    venue: str
    instrument: CanonicalInstrument
    observation_type: str
    provider_timestamp: datetime
    ingestion_timestamp: datetime
    values: dict[str, Any]
    raw_payload: dict[str, Any] | None = None
    sequence_id: int | str | None = None
    raw_reference: str | None = None
    schema_version: str = SCHEMA_VERSION
    quality_flags: tuple[str, ...] = ()
    fingerprint: str = ""

    @property
    def latency_ms(self) -> float:
        return max(0.0, (self.ingestion_timestamp - self.provider_timestamp).total_seconds() * 1_000)


def _utc(value: datetime) -> datetime:
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc)


def _clean_symbol(value: str) -> str:
    return "".join(ch for ch in value.upper() if ch.isalnum())


class InstrumentRegistry:
    """Versioned provider-symbol mapping with conservative inference.

    Inference is intentionally limited to well-known quote suffixes. Unknown
    instruments remain explicit instead of being silently assigned to an asset.
    """

    QUOTES = ("USDT", "USDC", "USD", "BTC", "ETH", "EUR")
    GOLD_ALIASES = {"XAUUSD", "GC", "GOLD"}

    def __init__(self) -> None:
        self._rows: dict[tuple[str, str, MarketType], CanonicalInstrument] = {}

    def register(self, instrument: CanonicalInstrument) -> CanonicalInstrument:
        key = (instrument.venue.lower(), instrument.provider_symbol.upper(), instrument.market_type)
        existing = self._rows.get(key)
        if existing and existing != instrument:
            raise ValueError(f"Instrument mapping conflict for {key}")
        self._rows[key] = instrument
        return instrument

    def resolve(
        self,
        *,
        venue: str,
        provider_symbol: str,
        market_type: MarketType,
        contract_type: ContractType | None = None,
        quote_currency: str | None = None,
    ) -> CanonicalInstrument:
        key = (venue.lower(), provider_symbol.upper(), market_type)
        if key in self._rows:
            return self._rows[key]
        return self.register(
            self._infer(
                venue=venue,
                provider_symbol=provider_symbol,
                market_type=market_type,
                contract_type=contract_type,
                quote_currency=quote_currency,
            )
        )

    def _infer(
        self,
        *,
        venue: str,
        provider_symbol: str,
        market_type: MarketType,
        contract_type: ContractType | None,
        quote_currency: str | None,
    ) -> CanonicalInstrument:
        raw = provider_symbol.upper()
        clean = _clean_symbol(raw.replace("PERPETUAL", ""))
        if clean in self.GOLD_ALIASES or clean.startswith("GC"):
            asset, quote, asset_class = "XAU", quote_currency or "USD", AssetClass.COMMODITY
        else:
            quote = (quote_currency or "").upper()
            asset = ""
            if quote and clean.endswith(quote):
                asset = clean[: -len(quote)]
            elif quote and raw == clean and clean.isalnum():
                # A base-only provider symbol (for example Hyperliquid `BTC`)
                # is safe only when the adapter supplies the quote explicitly.
                asset = clean
            if not asset:
                for candidate in self.QUOTES:
                    if clean.endswith(candidate) and len(clean) > len(candidate):
                        asset, quote = clean[: -len(candidate)], candidate
                        break
            if not asset:
                parts = [part for part in raw.replace("_", "-").split("-") if part]
                if len(parts) >= 2 and parts[0] not in {"PERP", "SWAP"}:
                    asset = parts[0]
                    quote = quote or next((part for part in parts[1:] if part in self.QUOTES), "USD")
            if not asset:
                raise ValueError(f"Cannot safely infer canonical instrument from {provider_symbol!r}")
            asset_class = AssetClass.CRYPTO

        contract = contract_type or (
            ContractType.LINEAR
            if market_type in {MarketType.PERPETUAL, MarketType.FUTURE}
            else ContractType.NONE
        )
        canonical_id = f"{asset}-{quote}:{market_type.value}"
        return CanonicalInstrument(
            canonical_id=canonical_id,
            asset=asset,
            quote_currency=quote,
            asset_class=asset_class,
            market_type=market_type,
            venue=venue.lower(),
            provider_symbol=provider_symbol,
            contract_type=contract,
        )

    def all(self) -> tuple[CanonicalInstrument, ...]:
        return tuple(self._rows.values())


@dataclass(slots=True)
class NormalizationState:
    stale_after_seconds: float = 10.0
    max_clock_skew_seconds: float = 1.5
    duplicate_window: int = 20_000
    _last_sequence: dict[tuple[str, str, str], int] = field(default_factory=dict)
    _last_timestamp: dict[tuple[str, str, str], datetime] = field(default_factory=dict)
    _fingerprints: deque[str] = field(default_factory=deque)
    _fingerprint_set: set[str] = field(default_factory=set)

    def _remember(self, fingerprint: str) -> bool:
        duplicate = fingerprint in self._fingerprint_set
        if duplicate:
            return True
        self._fingerprints.append(fingerprint)
        self._fingerprint_set.add(fingerprint)
        while len(self._fingerprints) > self.duplicate_window:
            expired = self._fingerprints.popleft()
            self._fingerprint_set.discard(expired)
        return False

    def set_sequence_checkpoint(
        self,
        *,
        provider: str,
        instrument_id: str,
        observation_type: str,
        sequence_id: int | str | None,
    ) -> None:
        if isinstance(sequence_id, int):
            value = sequence_id
        elif isinstance(sequence_id, str) and sequence_id.isdigit():
            value = int(sequence_id)
        else:
            return
        self._last_sequence[(provider.lower(), instrument_id, observation_type)] = value

    def normalize(
        self,
        *,
        provider: str,
        venue: str,
        instrument: CanonicalInstrument,
        observation_type: str,
        provider_timestamp: datetime,
        values: dict[str, Any],
        ingestion_timestamp: datetime | None = None,
        sequence_id: int | str | None = None,
        raw_reference: str | None = None,
        raw_payload: dict[str, Any] | None = None,
        extra_quality_flags: Iterable[str] = (),
    ) -> NormalizedObservation:
        observed = _utc(provider_timestamp)
        ingested = _utc(ingestion_timestamp or datetime.now(timezone.utc))
        key = (provider.lower(), instrument.canonical_id, observation_type)
        fingerprint_payload = {
            "provider": provider,
            "instrument": instrument.canonical_id,
            "type": observation_type,
            "observed": observed.isoformat(),
            "sequence": sequence_id,
            "values": values,
        }
        fingerprint = hashlib.sha256(
            json.dumps(fingerprint_payload, sort_keys=True, separators=(",", ":"), default=str).encode()
        ).hexdigest()
        flags = set(extra_quality_flags)
        if self._remember(fingerprint):
            flags.add("DUPLICATE_EVENT")
        age = (ingested - observed).total_seconds()
        if age > self.stale_after_seconds:
            flags.add("STALE_EVENT")
        if age < -self.max_clock_skew_seconds:
            flags.add("FUTURE_TIMESTAMP")
        previous_ts = self._last_timestamp.get(key)
        if previous_ts is not None and observed < previous_ts:
            flags.add("OUT_OF_ORDER")
        self._last_timestamp[key] = max(previous_ts or observed, observed)
        sequence_number = (
            int(sequence_id)
            if isinstance(sequence_id, int)
            or (isinstance(sequence_id, str) and sequence_id.isdigit())
            else None
        )
        if sequence_number is not None:
            previous = self._last_sequence.get(key)
            if previous is not None:
                first_update = values.get("first_update_id")
                previous_sequence = values.get("previous_sequence")
                if isinstance(previous_sequence, str) and previous_sequence.lstrip("-").isdigit():
                    previous_sequence = int(previous_sequence)
                if isinstance(first_update, str) and first_update.isdigit():
                    first_update = int(first_update)
                sequence_contiguous = values.get("sequence_contiguous", True) is True
                gap = (
                    isinstance(previous_sequence, int)
                    and previous_sequence >= 0
                    and previous_sequence != previous
                ) or (
                    isinstance(first_update, int) and first_update > previous + 1
                ) or (
                    sequence_contiguous
                    and previous_sequence is None
                    and first_update is None
                    and sequence_number > previous + 1
                )
                if gap:
                    flags.add("SEQUENCE_GAP")
                elif sequence_number <= previous:
                    flags.add("SEQUENCE_REWIND")
            self._last_sequence[key] = max(previous or sequence_number, sequence_number)
        if any(not isinstance(value, (int, float, str, bool, type(None), list, dict)) for value in values.values()):
            flags.add("NON_CANONICAL_VALUE")
        return NormalizedObservation(
            provider=provider.lower(),
            venue=venue.lower(),
            instrument=instrument,
            observation_type=observation_type,
            provider_timestamp=observed,
            ingestion_timestamp=ingested,
            values=values,
            raw_payload=raw_payload,
            sequence_id=sequence_id,
            raw_reference=raw_reference,
            quality_flags=tuple(sorted(flags)),
            fingerprint=fingerprint,
        )
