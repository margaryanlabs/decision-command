from __future__ import annotations

import os
from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Any
from urllib.parse import urlparse

import httpx

from .defi_intelligence import (
    DexPoolObservation,
    DexSwapObservation,
    LendingMarketObservation,
    StablecoinObservation,
)
from .gold_engine import GoldInputs
from .onchain import EntityLabel, EntityType, OnchainActivity


DEFI_GATEWAY_SCHEMA = "veto-defi-gateway-v1"
ONCHAIN_GATEWAY_SCHEMA = "veto-onchain-gateway-v1"
GOLD_GATEWAY_SCHEMA = "veto-gold-gateway-v1"


def _datetime(value: object) -> datetime:
    parsed = datetime.fromisoformat(str(value).replace("Z", "+00:00"))
    return parsed.replace(tzinfo=timezone.utc) if parsed.tzinfo is None else parsed.astimezone(timezone.utc)


def _optional_float(value: object) -> float | None:
    try:
        return None if value is None else float(value)
    except (TypeError, ValueError):
        return None


@dataclass(slots=True, frozen=True)
class GatewayLicenseEnvelope:
    license_id: str
    commercial_use: str
    storage_rights: str
    redistribution_rights: str
    attribution: str
    verified_at: datetime

    @property
    def raw_storage_allowed(self) -> bool:
        return self.storage_rights.lower() in {"allowed", "raw_allowed", "unrestricted"}

    @property
    def redistribution_allowed(self) -> bool:
        return self.redistribution_rights.lower() in {"allowed", "unrestricted"}


@dataclass(slots=True, frozen=True)
class GatewayPayload:
    schema_version: str
    source: str
    observed_at: datetime
    license: GatewayLicenseEnvelope
    data: dict[str, Any]


class GatewayClient:
    def __init__(
        self,
        endpoint: str,
        *,
        token: str | None = None,
        client: httpx.AsyncClient | None = None,
    ) -> None:
        parsed = urlparse(endpoint)
        if parsed.scheme != "https" and parsed.hostname not in {"localhost", "127.0.0.1"}:
            raise ValueError("Provider gateways require HTTPS outside local development")
        self.endpoint = endpoint.rstrip("/")
        self.token = token
        self.client = client

    async def fetch(self, path: str, *, expected_schema: str) -> GatewayPayload:
        owned = self.client is None
        headers = {"User-Agent": "VETO-Intelligence/0.2", "Accept": "application/json"}
        if self.token:
            headers["Authorization"] = f"Bearer {self.token}"
        client = self.client or httpx.AsyncClient(headers=headers, timeout=15.0)
        try:
            response = await client.get(f"{self.endpoint}/{path.lstrip('/')}", headers=headers)
            response.raise_for_status()
            payload = response.json()
        finally:
            if owned:
                await client.aclose()
        if not isinstance(payload, dict) or payload.get("schema_version") != expected_schema:
            raise ValueError(f"Gateway payload must use {expected_schema}")
        license_data = payload.get("license")
        if not isinstance(license_data, dict) or not license_data.get("license_id"):
            raise ValueError("Gateway payload is missing data-rights metadata")
        rights = GatewayLicenseEnvelope(
            str(license_data["license_id"]),
            str(license_data.get("commercial_use") or "unknown"),
            str(license_data.get("storage_rights") or "unknown"),
            str(license_data.get("redistribution_rights") or "restricted"),
            str(license_data.get("attribution") or "required"),
            _datetime(license_data["verified_at"]),
        )
        data = payload.get("data")
        if not isinstance(data, dict):
            raise ValueError("Gateway data must be an object")
        return GatewayPayload(
            expected_schema,
            str(payload.get("source") or "operator-gateway"),
            _datetime(payload["observed_at"]),
            rights,
            data,
        )


class DexGatewayAdapter:
    provider_id = "defi_gateway"

    def __init__(self, client: GatewayClient) -> None:
        self.client = client

    @classmethod
    def from_environment(cls) -> "DexGatewayAdapter | None":
        endpoint = (os.getenv("VETO_DEFI_GATEWAY_URL") or "").strip()
        if not endpoint:
            return None
        return cls(GatewayClient(endpoint, token=os.getenv("VETO_DEFI_GATEWAY_TOKEN")))

    async def snapshot(self) -> tuple[
        list[DexPoolObservation],
        list[DexSwapObservation],
        list[LendingMarketObservation],
        list[StablecoinObservation],
        GatewayLicenseEnvelope,
    ]:
        payload = await self.client.fetch("snapshot", expected_schema=DEFI_GATEWAY_SCHEMA)
        pools: list[DexPoolObservation] = []
        for row in payload.data.get("pools", []):
            if not isinstance(row, dict):
                continue
            pools.append(DexPoolObservation(
                payload.source,str(row["protocol"]),str(row["chain"]),str(row["pool_id"]),
                str(row["base_asset"]),str(row["quote_asset"]),_datetime(row.get("observed_at") or payload.observed_at),
                float(row["price"]),float(row.get("total_value_locked_usd") or 0),
                float(row.get("active_liquidity_usd") or 0),float(row.get("volume_24h_usd") or 0),
                float(row.get("buy_volume_window_usd") or 0),float(row.get("sell_volume_window_usd") or 0),
                _optional_float(row.get("estimated_buy_impact_bps")),_optional_float(row.get("estimated_sell_impact_bps")),
                float(row.get("quality") or 0),str(row["source_reference"]),
            ))
        swaps: list[DexSwapObservation] = []
        for row in payload.data.get("swaps", []):
            if not isinstance(row, dict):
                continue
            swaps.append(DexSwapObservation(
                payload.source,str(row["protocol"]),str(row["chain"]),str(row["transaction_id"]),
                str(row["asset"]),_datetime(row.get("observed_at") or payload.observed_at),
                float(row["signed_notional_usd"]),_optional_float(row.get("price_impact_bps")),
                str(row["source_reference"]),float(row.get("quality") or 0),
            ))
        lending: list[LendingMarketObservation] = []
        for row in payload.data.get("lending_markets", []):
            if not isinstance(row, dict):
                continue
            lending.append(LendingMarketObservation(
                payload.source,str(row["protocol"]),str(row["chain"]),str(row["market_id"]),str(row["asset"]),
                _datetime(row.get("observed_at") or payload.observed_at),float(row.get("supplied_usd") or 0),
                float(row.get("borrowed_usd") or 0),_optional_float(row.get("variable_borrow_apr")),
                _optional_float(row.get("supply_apr")),_optional_float(row.get("collateral_near_liquidation_usd")),
                _optional_float(row.get("liquidation_notional_window_usd")),float(row.get("quality") or 0),
                str(row["source_reference"]),
            ))
        stablecoins: list[StablecoinObservation] = []
        for row in payload.data.get("stablecoins", []):
            if not isinstance(row, dict):
                continue
            stablecoins.append(StablecoinObservation(
                payload.source,str(row["stablecoin"]),str(row["chain"]),
                _datetime(row.get("observed_at") or payload.observed_at),float(row.get("supply_usd") or 0),
                _optional_float(row.get("supply_change_24h_usd")),_optional_float(row.get("exchange_netflow_24h_usd")),
                _optional_float(row.get("dex_liquidity_usd")),_optional_float(row.get("lending_borrowed_usd")),
                _optional_float(row.get("bridge_netflow_24h_usd")),float(row.get("quality") or 0),
                str(row["source_reference"]),
            ))
        return pools, swaps, lending, stablecoins, payload.license


class CreditGatewayAdapter(DexGatewayAdapter):
    pass


class OnchainGatewayAdapter:
    provider_id = "onchain_gateway"

    def __init__(self, client: GatewayClient) -> None:
        self.client = client

    @classmethod
    def from_environment(cls) -> "OnchainGatewayAdapter | None":
        endpoint = (os.getenv("VETO_ONCHAIN_GATEWAY_URL") or "").strip()
        if not endpoint:
            return None
        return cls(GatewayClient(endpoint, token=os.getenv("VETO_ONCHAIN_GATEWAY_TOKEN")))

    async def snapshot(self) -> tuple[list[OnchainActivity], list[EntityLabel], GatewayLicenseEnvelope]:
        payload = await self.client.fetch("snapshot", expected_schema=ONCHAIN_GATEWAY_SCHEMA)
        activities = [
            OnchainActivity(
                str(row["activity_id"]),str(row["chain"]),str(row["address"]),
                _datetime(row.get("observed_at") or payload.observed_at),str(row["activity_type"]),
                str(row["asset"]),float(row["amount"]),_optional_float(row.get("amount_usd")),
                None if row.get("counterparty") is None else str(row["counterparty"]),
                str(row["transaction_id"]),payload.source,float(row.get("quality") or 0),
            )
            for row in payload.data.get("activities", []) if isinstance(row, dict)
        ]
        labels: list[EntityLabel] = []
        for row in payload.data.get("labels", []):
            if not isinstance(row, dict):
                continue
            label = EntityLabel(
                str(row["address"]),str(row["chain"]),EntityType(str(row.get("entity_type") or "unknown")),
                str(row["label"]),str(row.get("source") or payload.source),float(row.get("confidence") or 0),
                _datetime(row["last_verified_at"]),str(row["method_version"]),str(row["evidence_reference"]),
            )
            label.validate()
            labels.append(label)
        return activities, labels, payload.license


class GoldGatewayAdapter:
    provider_id = "gold_gateway"

    def __init__(self, client: GatewayClient) -> None:
        self.client = client

    @classmethod
    def from_environment(cls) -> "GoldGatewayAdapter | None":
        endpoint = (os.getenv("VETO_GOLD_CONTEXT_URL") or "").strip()
        if not endpoint:
            return None
        return cls(GatewayClient(endpoint, token=os.getenv("VETO_GOLD_CONTEXT_TOKEN")))

    async def snapshot(self) -> tuple[GoldInputs, datetime, GatewayLicenseEnvelope]:
        payload = await self.client.fetch("snapshot", expected_schema=GOLD_GATEWAY_SCHEMA)
        row = payload.data
        inputs = GoldInputs(
            **{
                name: _optional_float(row.get(name))
                for name in GoldInputs.__dataclass_fields__
                if name != "source_quality"
            },
            source_quality={str(key): float(value) for key, value in (row.get("source_quality") or {}).items()},
        )
        return inputs, payload.observed_at, payload.license


class LicensedProviderAdapter(GatewayClient):
    """Vendor-neutral gateway; decision engines consume canonical payloads only."""

    async def canonical_snapshot(self, path: str, schema_version: str) -> GatewayPayload:
        return await self.fetch(path, expected_schema=schema_version)
