from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Any, Iterable, Protocol

from .canonical import ContractType, MarketType

DERIBIT_PERPETUAL_ASSETS = frozenset({"BTC", "ETH"})
SELF_CONTAINED_BOOK_STREAM_PROVIDERS = frozenset({"binance"})


def _utc_ms(value: int | float | str | None, fallback: datetime) -> datetime:
    try:
        raw = float(value or 0)
    except (TypeError, ValueError):
        return fallback
    if raw <= 0:
        return fallback
    if raw > 10_000_000_000_000:
        raw /= 1_000
    return datetime.fromtimestamp(raw / 1_000, tz=timezone.utc)


@dataclass(slots=True, frozen=True)
class RawProviderEvent:
    provider: str
    venue: str
    provider_symbol: str
    market_type: MarketType
    contract_type: ContractType
    observation_type: str
    provider_timestamp: datetime
    values: dict[str, Any]
    sequence_id: int | str | None
    raw_payload: dict[str, Any]
    quote_currency: str | None = None


class StreamAdapter(Protocol):
    provider_id: str
    websocket_url: str

    def subscriptions(self, symbols: tuple[str, ...]) -> tuple[dict[str, Any], ...]: ...

    def parse(
        self, payload: dict[str, Any], received_at: datetime
    ) -> Iterable[RawProviderEvent]: ...


class BinanceStreamAdapter:
    provider_id = "binance"
    websocket_url = "wss://fstream.binance.com/stream"

    def subscriptions(self, symbols: tuple[str, ...]) -> tuple[dict[str, Any], ...]:
        # Use the self-contained top-20 depth stream instead of the diff-depth
        # stream. The Railway production region cannot rely on Binance Futures
        # REST snapshots for book reconstruction, while depth20@100ms carries a
        # complete top-of-book snapshot on every event. Trades/liquidations are
        # unchanged.
        streams = [
            f"{symbol.lower()}usdt@{channel}"
            for symbol in symbols
            for channel in ("aggTrade", "depth20@100ms", "forceOrder")
        ]
        return ({"method": "SUBSCRIBE", "params": streams, "id": 1},)

    def parse(self, payload: dict[str, Any], received_at: datetime) -> Iterable[RawProviderEvent]:
        row = payload.get("data", payload)
        event = row.get("e")
        symbol = str(row.get("s") or "")
        ts = _utc_ms(row.get("E") or row.get("T"), received_at)
        base = dict(
            provider=self.provider_id,
            venue=self.provider_id,
            provider_symbol=symbol,
            market_type=MarketType.PERPETUAL,
            contract_type=ContractType.LINEAR,
            provider_timestamp=ts,
            raw_payload=payload,
        )
        if event == "aggTrade":
            yield RawProviderEvent(
                **base,
                observation_type="trade",
                values={
                    "price": float(row["p"]),
                    "size": float(row["q"]),
                    "side": "sell" if row.get("m") else "buy",
                    "trade_id": row.get("a"),
                },
                sequence_id=row.get("a"),
            )
        elif event == "depthUpdate":
            stream_name = str(payload.get("stream") or "")
            self_contained = "@depth20" in stream_name
            yield RawProviderEvent(
                **base,
                observation_type=(
                    "order_book_snapshot"
                    if self_contained
                    else "order_book_update"
                ),
                values={
                    "bids": row.get("b", []),
                    "asks": row.get("a", []),
                    "first_update_id": row.get("U"),
                    "previous_sequence": row.get("pu"),
                    "sequence_contiguous": not self_contained,
                    "snapshot_depth_levels": 20 if self_contained else None,
                },
                sequence_id=row.get("u"),
            )
        elif event == "forceOrder":
            order = row.get("o", {})
            yield RawProviderEvent(
                **{**base, "provider_symbol": str(order.get("s") or symbol)},
                observation_type="liquidation",
                values={
                    "price": float(order.get("ap") or order.get("p") or 0),
                    "size": float(order.get("z") or order.get("q") or 0),
                    "liquidated_side": "long" if order.get("S") == "SELL" else "short",
                    "status": order.get("X"),
                },
                sequence_id=None,
            )


class OkxStreamAdapter:
    provider_id = "okx"
    websocket_url = "wss://ws.okx.com:8443/ws/v5/public"

    def subscriptions(self, symbols: tuple[str, ...]) -> tuple[dict[str, Any], ...]:
        args = [
            {"channel": channel, "instId": f"{symbol}-USDT-SWAP"}
            for symbol in symbols
            for channel in ("trades", "books", "funding-rate", "open-interest", "mark-price")
        ]
        return ({"op": "subscribe", "args": args},)

    def parse(self, payload: dict[str, Any], received_at: datetime) -> Iterable[RawProviderEvent]:
        arg = payload.get("arg", {})
        channel = str(arg.get("channel") or "")
        symbol = str(arg.get("instId") or "")
        for row in payload.get("data", []):
            ts = _utc_ms(row.get("ts"), received_at)
            values: dict[str, Any]
            observation_type: str
            sequence: int | str | None = row.get("seqId") or row.get("tradeId") or row.get("ts")
            if channel == "trades":
                observation_type = "trade"
                values = {"price": float(row["px"]), "size": float(row["sz"]), "side": row.get("side"), "trade_id": row.get("tradeId"), "sequence_contiguous": False}
            elif channel == "books":
                is_snapshot = (
                    str(payload.get("action") or "").lower() == "snapshot"
                    or str(row.get("prevSeqId") or "") == "-1"
                )
                observation_type = "order_book_snapshot" if is_snapshot else "order_book_update"
                values = {"bids": row.get("bids", []), "asks": row.get("asks", []), "checksum": row.get("checksum"), "previous_sequence": row.get("prevSeqId")}
            elif channel == "funding-rate":
                observation_type = "funding"
                values = {"funding_rate": float(row.get("fundingRate") or 0), "next_funding_at": row.get("fundingTime")}
                sequence = None
            elif channel == "open-interest":
                observation_type = "open_interest"
                values = {"open_interest_contracts": float(row.get("oi") or 0), "open_interest_usd": float(row.get("oiUsd") or 0)}
                sequence = None
            elif channel == "mark-price":
                observation_type = "mark_price"
                values = {"mark_price": float(row.get("markPx") or 0)}
                sequence = None
            else:
                continue
            yield RawProviderEvent(
                self.provider_id,
                self.provider_id,
                symbol,
                MarketType.PERPETUAL,
                ContractType.LINEAR,
                observation_type,
                ts,
                values,
                sequence,
                payload,
            )


class CoinbaseStreamAdapter:
    provider_id = "coinbase"
    websocket_url = "wss://advanced-trade-ws.coinbase.com"

    def subscriptions(self, symbols: tuple[str, ...]) -> tuple[dict[str, Any], ...]:
        products = [f"{symbol}-USD" for symbol in symbols]
        return tuple(
            {"type": "subscribe", "product_ids": products, "channel": channel}
            for channel in ("market_trades", "level2", "heartbeats")
        )

    def parse(self, payload: dict[str, Any], received_at: datetime) -> Iterable[RawProviderEvent]:
        channel = payload.get("channel")
        sequence = payload.get("sequence_num")
        timestamp = payload.get("timestamp")
        try:
            envelope_ts = datetime.fromisoformat(str(timestamp).replace("Z", "+00:00"))
        except (TypeError, ValueError):
            envelope_ts = received_at
        for event in payload.get("events", []):
            if channel == "market_trades":
                for row in event.get("trades", []):
                    yield RawProviderEvent(
                        self.provider_id,
                        self.provider_id,
                        str(row.get("product_id") or ""),
                        MarketType.SPOT,
                        ContractType.NONE,
                        "trade",
                        envelope_ts,
                        {"price": float(row["price"]), "size": float(row["size"]), "side": str(row.get("side") or "").lower(), "trade_id": row.get("trade_id"), "sequence_contiguous": False},
                        row.get("trade_id") or sequence,
                        payload,
                    )
            elif channel == "l2_data":
                yield RawProviderEvent(
                    self.provider_id,
                    self.provider_id,
                    str(event.get("product_id") or ""),
                    MarketType.SPOT,
                    ContractType.NONE,
                    "order_book_snapshot" if event.get("type") == "snapshot" else "order_book_update",
                    envelope_ts,
                    {"updates": event.get("updates", []), "sequence_contiguous": False},
                    sequence,
                    payload,
                )


class DeribitStreamAdapter:
    provider_id = "deribit"
    websocket_url = "wss://www.deribit.com/ws/api/v2"

    def subscriptions(self, symbols: tuple[str, ...]) -> tuple[dict[str, Any], ...]:
        # Deribit perpetual contracts in this public collector are BTC/ETH only.
        # Subscribing the full VETO universe creates invalid-channel noise and
        # forces pointless snapshot recovery for assets Deribit does not list.
        supported = tuple(symbol for symbol in symbols if symbol in DERIBIT_PERPETUAL_ASSETS)
        channels = [
            f"{prefix}.{symbol}-PERPETUAL.100ms"
            for symbol in supported
            for prefix in ("trades", "book", "ticker")
        ]
        return ({"jsonrpc": "2.0", "id": 1, "method": "public/subscribe", "params": {"channels": channels}},)

    def parse(self, payload: dict[str, Any], received_at: datetime) -> Iterable[RawProviderEvent]:
        params = payload.get("params", {})
        channel = str(params.get("channel") or "")
        data = params.get("data")
        if not channel or data is None:
            return
        prefix = channel.split(".", 1)[0]
        rows = data if prefix == "trades" and isinstance(data, list) else [data]
        for row in rows:
            if not isinstance(row, dict):
                continue
            symbol = str(row.get("instrument_name") or channel.split(".")[1])
            ts = _utc_ms(row.get("timestamp"), received_at)
            if prefix == "trades":
                kind = "trade"
                values = {"price": float(row["price"]), "size": float(row["amount"]), "side": row.get("direction"), "trade_id": row.get("trade_id")}
                sequence = row.get("trade_seq")
            elif prefix == "book":
                kind = (
                    "order_book_snapshot"
                    if str(row.get("type") or "").lower() == "snapshot"
                    else "order_book_update"
                )
                values = {"bids": row.get("bids", []), "asks": row.get("asks", []), "previous_sequence": row.get("prev_change_id")}
                sequence = row.get("change_id")
            elif prefix == "ticker":
                kind = "derivatives_ticker"
                values = {"mark_price": row.get("mark_price"), "index_price": row.get("index_price"), "open_interest": row.get("open_interest"), "funding_8h": row.get("funding_8h"), "current_funding": row.get("current_funding")}
                sequence = None
            else:
                continue
            yield RawProviderEvent(self.provider_id, self.provider_id, symbol, MarketType.PERPETUAL, ContractType.INVERSE, kind, ts, values, sequence, payload)


class HyperliquidStreamAdapter:
    provider_id = "hyperliquid"
    websocket_url = "wss://api.hyperliquid.xyz/ws"

    def subscriptions(self, symbols: tuple[str, ...]) -> tuple[dict[str, Any], ...]:
        return tuple(
            {"method": "subscribe", "subscription": {"type": channel, "coin": symbol}}
            for symbol in symbols
            for channel in ("trades", "l2Book", "activeAssetCtx")
        )

    def parse(self, payload: dict[str, Any], received_at: datetime) -> Iterable[RawProviderEvent]:
        channel = payload.get("channel")
        data = payload.get("data")
        if channel == "trades" and isinstance(data, list):
            for row in data:
                yield RawProviderEvent(self.provider_id, self.provider_id, str(row.get("coin") or ""), MarketType.PERPETUAL, ContractType.LINEAR, "trade", _utc_ms(row.get("time"), received_at), {"price": float(row["px"]), "size": float(row["sz"]), "side": "buy" if row.get("side") == "B" else "sell", "trade_id": row.get("tid"), "sequence_contiguous": False}, row.get("tid"), payload, "USD")
        elif channel == "l2Book" and isinstance(data, dict):
            levels = data.get("levels", [[], []])
            yield RawProviderEvent(self.provider_id, self.provider_id, str(data.get("coin") or ""), MarketType.PERPETUAL, ContractType.LINEAR, "order_book_snapshot", _utc_ms(data.get("time"), received_at), {"bids": levels[0] if levels else [], "asks": levels[1] if len(levels) > 1 else []}, None, payload, "USD")
        elif channel == "activeAssetCtx" and isinstance(data, dict):
            ctx = data.get("ctx", data)
            yield RawProviderEvent(self.provider_id, self.provider_id, str(data.get("coin") or ctx.get("coin") or ""), MarketType.PERPETUAL, ContractType.LINEAR, "derivatives_ticker", received_at, {"mark_price": ctx.get("markPx"), "open_interest": ctx.get("openInterest"), "funding": ctx.get("funding"), "oracle_price": ctx.get("oraclePx")}, None, payload, "USD")


ADAPTERS: dict[str, StreamAdapter] = {
    row.provider_id: row
    for row in (
        BinanceStreamAdapter(),
        OkxStreamAdapter(),
        CoinbaseStreamAdapter(),
        DeribitStreamAdapter(),
        HyperliquidStreamAdapter(),
    )
}
