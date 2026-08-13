from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime, timezone
from enum import StrEnum
from typing import Iterable, Protocol


ENTITY_GRAPH_VERSION = "veto-entity-graph-v1"


class EntityType(StrEnum):
    UNKNOWN = "unknown"
    EXCHANGE = "exchange"
    PROTOCOL = "protocol"
    FUND = "fund"
    CUSTODIAN = "custodian"
    TREASURY = "treasury"
    INDIVIDUAL_HYPOTHESIS = "individual_hypothesis"


@dataclass(slots=True, frozen=True)
class EntityLabel:
    address: str
    chain: str
    entity_type: EntityType
    label: str
    source: str
    confidence: float
    last_verified_at: datetime
    method_version: str
    evidence_reference: str

    def validate(self) -> None:
        if not self.address or not self.chain or not self.source or not self.evidence_reference:
            raise ValueError("Entity labels require address, chain, source and evidence")
        if not 0.0 <= self.confidence <= 1.0:
            raise ValueError("Entity confidence must be between zero and one")
        if self.entity_type is not EntityType.UNKNOWN and self.confidence < 0.5:
            raise ValueError("Low-confidence identities must remain unknown hypotheses")


@dataclass(slots=True, frozen=True)
class OnchainActivity:
    activity_id: str
    chain: str
    address: str
    observed_at: datetime
    activity_type: str
    asset: str
    amount: float
    amount_usd: float | None
    counterparty: str | None
    transaction_id: str
    source: str
    quality: float


@dataclass(slots=True, frozen=True)
class MarketConsequence:
    activity_id: str
    instrument_id: str
    horizon: str
    signed_return_bps: float
    observed_at: datetime
    calculation_version: str


@dataclass(slots=True)
class EntityCluster:
    cluster_id: str
    chain: str
    addresses: set[str]
    hypothesis: str
    hypothesis_confidence: float
    source: str
    method_version: str = ENTITY_GRAPH_VERSION


class OnchainProvider(Protocol):
    provider_id: str

    async def activities(
        self, chains: tuple[str, ...], since: datetime
    ) -> Iterable[OnchainActivity]: ...

    async def labels(self, addresses: tuple[str, ...]) -> Iterable[EntityLabel]: ...


@dataclass(slots=True)
class VetoEntityGraph:
    labels: dict[tuple[str, str], list[EntityLabel]] = field(default_factory=dict)
    clusters: dict[str, EntityCluster] = field(default_factory=dict)
    activities: dict[str, OnchainActivity] = field(default_factory=dict)
    consequences: list[MarketConsequence] = field(default_factory=list)
    version: str = ENTITY_GRAPH_VERSION

    def add_label(self, label: EntityLabel) -> None:
        label.validate()
        key = (label.chain.lower(), label.address.lower())
        rows = self.labels.setdefault(key, [])
        if any(
            row.source == label.source
            and row.method_version == label.method_version
            and row.last_verified_at == label.last_verified_at
            for row in rows
        ):
            return
        rows.append(label)

    def best_label(self, chain: str, address: str) -> EntityLabel | None:
        rows = self.labels.get((chain.lower(), address.lower()), [])
        if not rows:
            return None
        return max(rows, key=lambda row: (row.confidence, row.last_verified_at))

    def describe_address(self, chain: str, address: str) -> str:
        label = self.best_label(chain, address)
        if label is None:
            return "unattributed address"
        if label.confidence < 0.75:
            return f"possible {label.label} ({label.confidence:.0%} label confidence)"
        return label.label

    def add_cluster(self, cluster: EntityCluster) -> None:
        if not cluster.addresses:
            raise ValueError("Entity cluster must contain at least one address")
        if not 0.0 <= cluster.hypothesis_confidence <= 1.0:
            raise ValueError("Cluster confidence must be between zero and one")
        self.clusters[cluster.cluster_id] = cluster

    def add_activity(self, activity: OnchainActivity) -> None:
        existing = self.activities.get(activity.activity_id)
        if existing and existing != activity:
            raise ValueError("Conflicting immutable on-chain activity")
        self.activities[activity.activity_id] = activity

    def add_consequence(self, consequence: MarketConsequence) -> None:
        if consequence.activity_id not in self.activities:
            raise ValueError("Market consequence requires an observed activity")
        self.consequences.append(consequence)


def large_transfer_events(
    activities: Iterable[OnchainActivity],
    *,
    minimum_usd: float = 1_000_000.0,
) -> list[dict[str, object]]:
    events: list[dict[str, object]] = []
    for row in activities:
        if row.amount_usd is None or row.amount_usd < minimum_usd:
            continue
        events.append(
            {
                "activity_id": row.activity_id,
                "chain": row.chain,
                "asset": row.asset,
                "amount_usd": row.amount_usd,
                "classification": "LARGE_TRANSFER",
                "entity_classification": "UNATTRIBUTED",
                "observed_at": row.observed_at,
                "source": row.source,
                "quality": row.quality,
            }
        )
    return events


def attach_entity_hypotheses(
    events: list[dict[str, object]], graph: VetoEntityGraph
) -> list[dict[str, object]]:
    for event in events:
        activity = graph.activities.get(str(event["activity_id"]))
        if activity is None:
            continue
        label = graph.best_label(activity.chain, activity.address)
        if label is None:
            continue
        event["entity_classification"] = label.entity_type.value
        event["entity_label"] = label.label
        event["entity_confidence"] = label.confidence
        event["entity_source"] = label.source
    return events


def verified_now() -> datetime:
    return datetime.now(timezone.utc)
