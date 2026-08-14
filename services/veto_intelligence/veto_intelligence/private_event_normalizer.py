from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timezone
from decimal import Decimal
from typing import Any, Iterable, Literal, Mapping

EventKind = Literal["ORDER", "FILL", "POSITION", "ACCOUNT", "HEARTBEAT", "INCIDENT"]
Venue = Literal["binance", "bybit", "okx"]

@dataclass(frozen=True)
class PrivateEvent:
    venue: Venue
    kind: EventKind
    symbol: str | None
    event_id: str
    event_ts: datetime
    payload: Mapping[str, Any]

@dataclass(frozen=True)
class FillEvent:
    venue: Venue
    symbol: str
    fill_id: str
    client_order_id: str | None
    exchange_order_id: str | None
    side: Literal["BUY", "SELL"]
    price: Decimal
    qty: Decimal
    fee: Decimal | None
    fee_asset: str | None
    realized_pnl: Decimal | None
    liquidity_role: str | None
    event_ts: datetime
    raw: Mapping[str, Any]

@dataclass(frozen=True)
class PositionEvent:
    venue: Venue
    symbol: str
    side: Literal["LONG", "SHORT", "FLAT"]
    qty: Decimal
    entry_price: Decimal | None
    mark_price: Decimal | None
    liquidation_price: Decimal | None
    unrealized_pnl: Decimal | None
    leverage: Decimal | None
    event_ts: datetime
    raw: Mapping[str, Any]


def _ts_ms(value: Any) -> datetime:
    try:
        return datetime.fromtimestamp(int(value) / 1000, tz=timezone.utc)
    except Exception:
        return datetime.now(timezone.utc)


def _d(value: Any) -> Decimal | None:
    if value in (None, ""):
        return None
    try:
        return Decimal(str(value))
    except Exception:
        return None


def normalize_bybit(message: Mapping[str, Any]) -> Iterable[PrivateEvent | FillEvent | PositionEvent]:
    topic = str(message.get("topic", ""))
    ts = _ts_ms(message.get("creationTime") or message.get("ts"))
    rows = message.get("data") or []
    if isinstance(rows, Mapping):
        rows = [rows]
    if topic.startswith("execution"):
        for row in rows:
            exec_id = str(row.get("execId") or row.get("execTime") or row.get("orderId"))
            yield FillEvent(
                venue="bybit", symbol=str(row.get("symbol")), fill_id=f"bybit:{exec_id}",
                client_order_id=row.get("orderLinkId") or None, exchange_order_id=row.get("orderId") or None,
                side="BUY" if str(row.get("side")).lower()=="buy" else "SELL",
                price=Decimal(str(row.get("execPrice") or "0")), qty=Decimal(str(row.get("execQty") or "0")),
                fee=_d(row.get("execFee")), fee_asset=row.get("feeCurrency") or None,
                realized_pnl=_d(row.get("execPnl")), liquidity_role=row.get("isMaker") and "MAKER" or "TAKER",
                event_ts=_ts_ms(row.get("execTime") or message.get("creationTime")), raw=row,
            )
    elif topic.startswith("position"):
        for row in rows:
            size=Decimal(str(row.get("size") or "0")); side=str(row.get("side") or "")
            yield PositionEvent(
                venue="bybit", symbol=str(row.get("symbol")), side="FLAT" if size == 0 else ("LONG" if side=="Buy" else "SHORT"),
                qty=size, entry_price=_d(row.get("avgPrice")), mark_price=_d(row.get("markPrice")),
                liquidation_price=_d(row.get("liqPrice")), unrealized_pnl=_d(row.get("unrealisedPnl")),
                leverage=_d(row.get("leverage")), event_ts=ts, raw=row,
            )
    else:
        yield PrivateEvent("bybit", "ORDER" if topic.startswith("order") else "HEARTBEAT", None, f"bybit:{topic}:{message.get('id') or message.get('creationTime')}", ts, message)


def normalize_okx(message: Mapping[str, Any]) -> Iterable[PrivateEvent | FillEvent | PositionEvent]:
    arg = message.get("arg") or {}; channel = str(arg.get("channel", "")); rows = message.get("data") or []
    if channel == "orders":
        for row in rows:
            fill_sz = Decimal(str(row.get("fillSz") or "0"))
            if fill_sz > 0 and row.get("tradeId"):
                yield FillEvent(
                    venue="okx", symbol=str(row.get("instId")), fill_id=f"okx:{row.get('tradeId')}",
                    client_order_id=row.get("clOrdId") or None, exchange_order_id=row.get("ordId") or None,
                    side="BUY" if row.get("side")=="buy" else "SELL", price=Decimal(str(row.get("fillPx") or "0")), qty=fill_sz,
                    fee=_d(row.get("fee")), fee_asset=row.get("feeCcy") or None, realized_pnl=_d(row.get("fillPnl")),
                    liquidity_role=row.get("execType") or None, event_ts=_ts_ms(row.get("fillTime") or row.get("uTime")), raw=row,
                )
            yield PrivateEvent("okx", "ORDER", str(row.get("instId")), f"okx:order:{row.get('ordId')}:{row.get('uTime')}", _ts_ms(row.get("uTime")), row)
    elif channel == "positions":
        for row in rows:
            pos=Decimal(str(row.get("pos") or "0")); pos_side=str(row.get("posSide") or "net")
            side="FLAT" if pos==0 else ("LONG" if pos_side=="long" or (pos_side=="net" and pos>0) else "SHORT")
            yield PositionEvent("okx", str(row.get("instId")), side, abs(pos), _d(row.get("avgPx")), _d(row.get("markPx")), _d(row.get("liqPx")), _d(row.get("upl")), _d(row.get("lever")), _ts_ms(row.get("uTime")), row)
    else:
        yield PrivateEvent("okx", "ACCOUNT" if channel=="account" else "HEARTBEAT", None, f"okx:{channel}:{message.get('id') or datetime.now(timezone.utc).timestamp()}", datetime.now(timezone.utc), message)


def normalize_binance(message: Mapping[str, Any]) -> Iterable[PrivateEvent | FillEvent | PositionEvent]:
    event_type=str(message.get("e") or ""); ts=_ts_ms(message.get("E"))
    if event_type == "ORDER_TRADE_UPDATE":
        o=message.get("o") or {}; last_qty=Decimal(str(o.get("l") or "0"))
        if last_qty > 0:
            trade_id=str(o.get("t") or f"{o.get('i')}:{message.get('E')}")
            yield FillEvent(
                venue="binance", symbol=str(o.get("s")), fill_id=f"binance:{trade_id}", client_order_id=o.get("c") or None,
                exchange_order_id=str(o.get("i")) if o.get("i") is not None else None, side="BUY" if o.get("S")=="BUY" else "SELL",
                price=Decimal(str(o.get("L") or "0")), qty=last_qty, fee=_d(o.get("n")), fee_asset=o.get("N") or None,
                realized_pnl=_d(o.get("rp")), liquidity_role="MAKER" if o.get("m") is True else "TAKER", event_ts=ts, raw=o,
            )
        yield PrivateEvent("binance", "ORDER", str(o.get("s")), f"binance:order:{o.get('i')}:{message.get('E')}", ts, o)
    elif event_type == "ACCOUNT_UPDATE":
        a=message.get("a") or {}
        for row in a.get("P") or []:
            qty=Decimal(str(row.get("pa") or "0")); side="FLAT" if qty==0 else ("LONG" if qty>0 else "SHORT")
            yield PositionEvent("binance", str(row.get("s")), side, abs(qty), _d(row.get("ep")), None, None, _d(row.get("up")), None, ts, row)
        yield PrivateEvent("binance", "ACCOUNT", None, f"binance:account:{message.get('E')}", ts, a)
    else:
        yield PrivateEvent("binance", "HEARTBEAT", None, f"binance:{event_type}:{message.get('E')}", ts, message)
