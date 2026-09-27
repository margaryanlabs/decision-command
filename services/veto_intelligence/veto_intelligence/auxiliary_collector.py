from __future__ import annotations

import asyncio
import json
from datetime import datetime, timezone
from typing import Awaitable, Callable

import websockets

from .canonical import InstrumentRegistry, NormalizationState, NormalizedObservation
from .market_storage import RawMarketSink
from .stream_adapters import (
    ADAPTERS,
    DERIBIT_PERPETUAL_ASSETS,
    SELF_CONTAINED_BOOK_STREAM_PROVIDERS,
    RawProviderEvent,
    StreamAdapter,
)
from .quality_monitor import DataQualityMonitor
from .snapshot_recovery import PublicSnapshotRecovery


IncidentHandler = Callable[[str, str, str], Awaitable[None]]


async def _noop_incident(provider: str, severity: str, detail: str) -> None:
    print(f"{provider} auxiliary feed {severity.lower()}: {detail}")


class AuxiliaryMarketCollector:
    """Restart-safe public-feed collector for the independent raw data plane.

    It does not alter the V80 primary Bybit decision book. Additional venues
    first accumulate raw + normalized history; promotion into decision features
    remains an explicit, validated model change.
    """

    def __init__(
        self,
        *,
        symbols: tuple[str, ...],
        providers: tuple[str, ...],
        sink: RawMarketSink,
        incident_handler: IncidentHandler = _noop_incident,
    ) -> None:
        unknown = [provider for provider in providers if provider not in ADAPTERS]
        if unknown:
            raise ValueError(f"Unknown auxiliary stream providers: {', '.join(unknown)}")
        self.symbols = symbols
        self.adapters = tuple(ADAPTERS[provider] for provider in providers)
        self.sink = sink
        self.incident_handler = incident_handler
        self.registry = InstrumentRegistry()
        self.normalization = NormalizationState()
        self.quality = DataQualityMonitor()
        self.pending: list[NormalizedObservation] = []
        self.maximum_pending = 50_000
        self.snapshots = PublicSnapshotRecovery()
        self._recovery_tasks: dict[str, asyncio.Task[None]] = {}
        self._recovery_pending: dict[str, set[str]] = {}
        self._recovering_assets: dict[str, set[str]] = {}

    async def run(self) -> None:
        if not self.adapters:
            return
        try:
            await asyncio.gather(
                *(self._run_adapter(adapter) for adapter in self.adapters),
                self._flush_loop(),
            )
        finally:
            tasks = tuple(self._recovery_tasks.values())
            for task in tasks:
                task.cancel()
            if tasks:
                await asyncio.gather(*tasks, return_exceptions=True)
            self._recovery_tasks.clear()
            self._recovery_pending.clear()
            self._recovering_assets.clear()
            await self.snapshots.close()

    def _normalize_event(
        self, event: RawProviderEvent, received_at: datetime
    ) -> NormalizedObservation:
        instrument = self.registry.resolve(
            venue=event.venue,
            provider_symbol=event.provider_symbol,
            market_type=event.market_type,
            contract_type=event.contract_type,
            quote_currency=event.quote_currency,
        )
        return self.normalization.normalize(
            provider=event.provider,
            venue=event.venue,
            instrument=instrument,
            observation_type=event.observation_type,
            provider_timestamp=event.provider_timestamp,
            ingestion_timestamp=received_at,
            values=event.values,
            sequence_id=event.sequence_id,
            raw_payload=event.raw_payload,
        )

    def _normalize_live_event(
        self,
        event: RawProviderEvent,
        received_at: datetime,
    ) -> NormalizedObservation:
        row = self._normalize_event(event, received_at)
        if event.observation_type == "order_book_snapshot":
            # Provider websocket snapshots are authoritative reset points for the
            # incremental sequence that follows them.
            self.normalization.set_sequence_checkpoint(
                provider=event.provider,
                instrument_id=row.instrument.canonical_id,
                observation_type="order_book_update",
                sequence_id=event.sequence_id,
            )
        return row

    async def _recover_snapshots(
        self, adapter: StreamAdapter, assets: tuple[str, ...] | None = None
    ) -> bool:
        if adapter.provider_id in SELF_CONTAINED_BOOK_STREAM_PROVIDERS:
            # The provider stream itself emits a complete order-book snapshot on
            # every book event, so an external REST baseline is unnecessary and
            # would only add a second failure surface.
            return True
        requested = tuple(dict.fromkeys(asset.upper() for asset in (assets or self.symbols)))
        if adapter.provider_id == "deribit":
            requested = tuple(
                asset for asset in requested if asset in DERIBIT_PERPETUAL_ASSETS
            )
        if not requested:
            return True

        # Network snapshot requests are independent. Fetch them concurrently so
        # the websocket is not left unread for N sequential HTTP round-trips at
        # connect/recovery time. Normalize/apply sequence checkpoints afterwards
        # in deterministic asset order to keep NormalizationState single-threaded.
        async def fetch_one(asset: str):
            try:
                event = await self.snapshots.fetch(
                    adapter.provider_id,
                    asset,
                    received_at=datetime.now(timezone.utc),
                )
                return asset, event, None
            except asyncio.CancelledError:
                raise
            except Exception as exc:
                return asset, None, exc

        results = await asyncio.gather(*(fetch_one(asset) for asset in requested))
        recovered = 0
        for asset, event, error in results:
            if error is not None or event is None:
                await self._report(
                    adapter.provider_id,
                    "WARN",
                    f"snapshot recovery failed for {asset}: {type(error).__name__}",
                )
                continue
            received_at = datetime.now(timezone.utc)
            row = self._normalize_event(event, received_at)
            self.pending.append(row)
            self.quality.observe(row)
            self.normalization.set_sequence_checkpoint(
                provider=event.provider,
                instrument_id=row.instrument.canonical_id,
                observation_type="order_book_update",
                sequence_id=event.sequence_id,
            )
            recovered += 1
        return recovered == len(requested)

    async def _cancel_provider_recovery(self, provider: str) -> None:
        task = self._recovery_tasks.pop(provider, None)
        self._recovery_pending.pop(provider, None)
        self._recovering_assets.pop(provider, None)
        if task is None:
            return
        task.cancel()
        await asyncio.gather(task, return_exceptions=True)

    def _schedule_snapshot_recovery(
        self,
        adapter: StreamAdapter,
        assets: tuple[str, ...],
    ) -> None:
        provider = adapter.provider_id
        requested = {
            asset.upper()
            for asset in assets
            if asset and (
                provider != "deribit" or asset.upper() in DERIBIT_PERPETUAL_ASSETS
            )
        }
        if not requested:
            return
        self._recovery_pending.setdefault(provider, set()).update(requested)
        self._recovering_assets.setdefault(provider, set()).update(requested)
        current = self._recovery_tasks.get(provider)
        if current is not None and not current.done():
            return

        async def worker() -> None:
            try:
                while True:
                    pending = self._recovery_pending.get(provider)
                    if not pending:
                        return
                    batch = tuple(sorted(pending))
                    pending.clear()
                    recovered = await self._recover_snapshots(adapter, batch)
                    for asset in batch:
                        self._recovering_assets.get(provider, set()).discard(asset)
                    if recovered:
                        await self._report(
                            provider,
                            "INFO",
                            f"snapshot recovery complete for {','.join(batch)}",
                        )
            except asyncio.CancelledError:
                raise
            finally:
                self._recovery_tasks.pop(provider, None)
                if not self._recovery_pending.get(provider):
                    self._recovery_pending.pop(provider, None)
                if not self._recovering_assets.get(provider):
                    self._recovering_assets.pop(provider, None)

        task = asyncio.create_task(
            worker(),
            name=f"aux-recovery-{provider}",
        )
        self._recovery_tasks[provider] = task

    async def _report(self, provider: str, severity: str, detail: str) -> None:
        try:
            await self.incident_handler(provider, severity, detail)
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            # Observability failure must remain visible, but it must not turn a
            # recoverable provider disconnect into a dead collector task.
            print(
                f"auxiliary incident persistence error: {type(exc).__name__}; "
                f"original={provider}:{severity}:{detail}"
            )

    async def _flush_loop(self) -> None:
        while True:
            await asyncio.sleep(0.25)
            batch, self.pending = self.pending[:5_000], self.pending[5_000:]
            if not batch:
                continue
            try:
                await self.sink.write_observations(batch)
            except asyncio.CancelledError:
                self.pending = batch + self.pending
                raise
            except Exception as exc:
                self.pending = (batch + self.pending)[-self.maximum_pending :]
                await self._report(
                    "raw-store",
                    "WARN",
                    f"auxiliary batch persistence failed: {type(exc).__name__}",
                )

    async def _run_adapter(self, adapter: StreamAdapter) -> None:
        backoff = 1.0
        while True:
            try:
                # Open the socket first, but do not subscribe until the REST
                # snapshot baseline is ready. This avoids both failure modes:
                # no market-data backlog accumulates during HTTP recovery, and
                # the gap between baseline and first subscribed update is kept
                # to only the subscription round trip.
                await self._cancel_provider_recovery(adapter.provider_id)
                async with websockets.connect(
                    adapter.websocket_url,
                    ping_interval=20,
                    ping_timeout=20,
                    max_size=8 * 1024 * 1024,
                ) as socket:
                    snapshots_ready = await self._recover_snapshots(adapter)
                    for subscription in adapter.subscriptions(self.symbols):
                        await socket.send(json.dumps(subscription, separators=(",", ":")))
                    await self._report(
                        adapter.provider_id,
                        "INFO" if snapshots_ready else "WARN",
                        "connected" if snapshots_ready else "connected with incomplete snapshot recovery",
                    )
                    backoff = 1.0
                    async for raw in socket:
                        received_at = datetime.now(timezone.utc)
                        payload = json.loads(raw)
                        normalized: list[NormalizedObservation] = []
                        recover_assets: set[str] = set()
                        recovering = self._recovering_assets.get(adapter.provider_id, set())
                        for event in adapter.parse(payload, received_at):
                            row = self._normalize_live_event(event, received_at)
                            normalized.append(row)
                            state = self.quality.observe(row)
                            has_gap = (
                                "SEQUENCE_GAP" in row.quality_flags
                                and row.observation_type == "order_book_update"
                            )
                            if has_gap:
                                # One recovery per provider/asset is enough. While
                                # it is in flight, keep archiving raw updates but do
                                # not recursively block the websocket on another
                                # REST snapshot or emit duplicate incident storms.
                                if row.instrument.asset not in recovering:
                                    recover_assets.add(row.instrument.asset)
                                    recovering.add(row.instrument.asset)
                                    await self._report(
                                        adapter.provider_id,
                                        "WARN",
                                        f"{row.observation_type} quality flags: {','.join(row.quality_flags)} [asset={row.instrument.asset}]",
                                    )
                            elif (
                                state.status == "DEGRADED"
                                and "NON_CANONICAL_VALUE" in row.quality_flags
                            ):
                                await self._report(
                                    adapter.provider_id,
                                    "WARN",
                                    f"{row.observation_type} quality flags: {','.join(row.quality_flags)} [asset={row.instrument.asset}]",
                                )
                        if normalized:
                            self.pending.extend(normalized)
                            if len(self.pending) > self.maximum_pending:
                                dropped = len(self.pending) - self.maximum_pending
                                self.pending = self.pending[-self.maximum_pending :]
                                await self._report(
                                    adapter.provider_id,
                                    "CRITICAL",
                                    f"raw observation buffer overflow; dropped {dropped} oldest events",
                                )
                        if recover_assets:
                            self._schedule_snapshot_recovery(
                                adapter,
                                tuple(sorted(recover_assets)),
                            )
            except asyncio.CancelledError:
                raise
            except Exception as exc:
                self.quality.disconnected(
                    adapter.provider_id,
                    detail=f"{type(exc).__name__}: {exc}",
                )
                await self._report(
                    adapter.provider_id,
                    "WARN",
                    f"disconnect or parse failure: {type(exc).__name__}",
                )
                await self._cancel_provider_recovery(adapter.provider_id)
                await asyncio.sleep(backoff)
                backoff = min(60.0, backoff * 2.0)
