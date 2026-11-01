"""VETO ZERO: offline OHLCV risk model and guarded prospective forecast writer.

Research only. This is a NEW E2A-style model fit on supplied historical candles,
NOT the original E2A fitted coefficients or an independently replicated result.
Never opens network connections, accesses wallets, or sends orders.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import math
import statistics
import sys
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from pathlib import Path

HOUR_MS = 3_600_000
SYMBOLS = ("BTC", "ETH", "SOL")
MODEL_VERSION = "VETO_ZERO_E2A_STYLE_V1"
EVENT_RULE = "abs(log(C_next/C_now)) > 1.5 * RMS(previous_24_hourly_log_returns)"
MIN_BARS_TRAIN = 300
MAX_BARS = 20_000
FEATURES = 4
EPOCHS = 550


def _iso(t: datetime) -> str:
    return t.astimezone(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")


def _utc(value: str) -> datetime:
    try:
        dt = datetime.fromisoformat(value.replace("Z", "+00:00"))
    except (ValueError, TypeError, AttributeError) as exc:
        raise ValueError("INVALID_TIMESTAMP") from exc
    if dt.tzinfo is None or dt.utcoffset() is None:
        raise ValueError("UTC_OFFSET_REQUIRED")
    return dt.astimezone(timezone.utc)


def _clip(x: float, low: float, high: float) -> float:
    return max(low, min(high, x))


def _sigmoid(x: float) -> float:
    return 1 / (1 + math.exp(-x)) if x >= 0 else math.exp(x) / (1 + math.exp(x))


def _json(obj: dict) -> str:
    return json.dumps(obj, sort_keys=True, separators=(",", ":"), allow_nan=False)


@dataclass(frozen=True)
class Candle:
    open_ms: int
    opening: float
    high: float
    low: float
    close: float
    quote_volume: float

    @property
    def closed_ms(self) -> int:
        return self.open_ms + HOUR_MS


def read_candles(path: str | Path) -> tuple[list[Candle], str]:
    raw = Path(path).read_bytes()
    if len(raw) > 20_000_000:
        raise ValueError("CANDLE_FILE_TOO_LARGE")
    fingerprint = hashlib.sha256(raw).hexdigest()
    try:
        values = json.loads(raw)
    except (ValueError, UnicodeError) as exc:
        raise ValueError("INVALID_CANDLE_JSON") from exc
    if not isinstance(values, list) or not 26 <= len(values) <= MAX_BARS:
        raise ValueError("INSUFFICIENT_OR_EXCESS_CANDLES")
    bars: list[Candle] = []
    for entry in values:
        if not isinstance(entry, list) or len(entry) < 8:
            raise ValueError("EXPECTED_BINANCE_1H_KLINES")
        timestamp = entry[0]
        if type(timestamp) is not int or timestamp < 0 or timestamp % HOUR_MS:
            raise ValueError("INVALID_CANDLE_OPEN_UTC")
        if type(entry[6]) is not int or entry[6] != timestamp + HOUR_MS - 1:
            raise ValueError("INVALID_CANDLE_CLOSE_UTC")
        try:
            opening, high, low, close, volume = [float(entry[i]) for i in (1, 2, 3, 4, 7)]
        except (ValueError, TypeError, OverflowError) as exc:
            raise ValueError("INVALID_CANDLE_OHLCV") from exc
        if not all(math.isfinite(x) for x in (opening, high, low, close, volume)) or min(opening, high, low, close) <= 0 or volume <= 0:
            raise ValueError("INVALID_CANDLE_OHLCV")
        if low > min(opening, close) or high < max(opening, close) or high < low:
            raise ValueError("INCONSISTENT_OHLC")
        if bars and timestamp - bars[-1].open_ms != HOUR_MS:
            raise ValueError("DUPLICATE_GAPPED_OR_UNSORTED_CANDLES")
        bars.append(Candle(timestamp, opening, high, low, close, volume))
    return bars, fingerprint


def features(bars: list[Candle], index: int) -> tuple[list[float], float]:
    if not 24 <= index < len(bars):
        raise ValueError("NEED_24_PRECEDING_CANDLES")
    returns = [math.log(bars[j].close / bars[j - 1].close) for j in range(index - 23, index + 1)]
    sigma = math.sqrt(sum(r * r for r in returns) / 24)
    if sigma <= 1e-12:
        raise ValueError("ZERO_TRAILING_VOLATILITY")
    log_volume = [math.log1p(bars[j].quote_volume) for j in range(index - 24, index)]
    av = statistics.fmean(log_volume)
    deviation = statistics.pstdev(log_volume)
    current = bars[index]
    result = [
        _clip(abs(returns[-1]) / sigma, 0, 10),
        _clip(math.log(current.high / current.low) / sigma, 0, 12),
        _clip(sigma * 1000, 0, 100),
        _clip((math.log1p(current.quote_volume) - av) / (deviation + 0.1), -6, 6),
    ]
    return result, sigma


def _labeled(bars: list[Candle]) -> list[tuple[list[float], int]]:
    result = []
    for i in range(24, len(bars) - 1):
        x, sigma = features(bars, i)
        outcome = int(abs(math.log(bars[i + 1].close / bars[i].close)) > 1.5 * sigma)
        result.append((x, outcome))
    return result


def fit_model(input_dir: str | Path, *, cutoff: datetime, now: datetime | None = None) -> dict:
    wall = (now or datetime.now(timezone.utc)).astimezone(timezone.utc)
    if cutoff.tzinfo is None or cutoff.utcoffset() is None or cutoff > wall:
        raise ValueError("TRAIN_CUTOFF_MUST_BE_KNOWN_NOW")
    samples: list[tuple[list[float], int]] = []
    archives = {}
    bounds = {}
    for symbol in SYMBOLS:
        bars, source_hash = read_candles(Path(input_dir) / (symbol + "USDT.json"))
        if any(bar.closed_ms > int(wall.timestamp() * 1000) for bar in bars):
            raise ValueError("FUTURE_OR_UNCLOSED_TRAINING_CANDLE")
        eligible = [bar for bar in bars if bar.closed_ms <= int(cutoff.timestamp() * 1000)]
        if len(eligible) < MIN_BARS_TRAIN:
            raise ValueError("NOT_ENOUGH_TRAINING_HISTORY_" + symbol)
        batch = _labeled(eligible)
        samples.extend(batch)
        archives[symbol] = source_hash
        bounds[symbol] = {"first_closed_utc": _iso(datetime.fromtimestamp(eligible[0].closed_ms / 1000, timezone.utc)),
                          "last_closed_utc": _iso(datetime.fromtimestamp(eligible[-1].closed_ms / 1000, timezone.utc)),
                          "labels": len(batch)}
    if not samples:
        raise ValueError("NO_TRAINING_SAMPLES")
    ybar = sum(y for _, y in samples) / len(samples)
    if not 0.001 < ybar < 0.999:
        raise ValueError("TRAINING_LABEL_COLLAPSE")
    center = [statistics.fmean(x[k] for x, _ in samples) for k in range(FEATURES)]
    scale = [max(1e-4, statistics.pstdev(x[k] for x, _ in samples)) for k in range(FEATURES)]
    xtrain = [[1.0] + [_clip((x[k] - center[k]) / scale[k], -6, 6) for k in range(FEATURES)] for x, _ in samples]
    weights = [math.log(ybar / (1 - ybar))] + [0.0] * FEATURES
    for _ in range(EPOCHS):
        gradient = [0.0] * (FEATURES + 1)
        for x, (_, label) in zip(xtrain, samples):
            difference = _sigmoid(sum(a * b for a, b in zip(weights, x))) - label
            for k in range(FEATURES + 1):
                gradient[k] += difference * x[k]
        for k in range(FEATURES + 1):
            weights[k] -= .12 * (gradient[k] / len(samples) + (.02 * weights[k] if k else 0))
    model = {"version": MODEL_VERSION, "protocol": "OFFLINE_RESEARCH_ONLY",
             "trained_utc": _iso(wall), "training_cutoff_utc": _iso(cutoff),
             "source": "LOCALLY_SUPPLIED_BINANCE_SHAPED_1H_KLINES_UNATTESTED",
             "training_input_sha256": archives, "training_bounds": bounds,
             "training_examples": len(samples), "training_event_rate": ybar,
             "feature_center": center, "feature_scale": scale, "weights": weights,
             "event_definition": EVENT_RULE,
             "scientifically_validated": False, "trading_enabled": False}
    model["model_sha256"] = hashlib.sha256(_json(model).encode()).hexdigest()
    return model


def validate_model(model: dict) -> None:
    if not isinstance(model, dict) or model.get("version") != MODEL_VERSION or model.get("event_definition") != EVENT_RULE or model.get("protocol") != "OFFLINE_RESEARCH_ONLY":
        raise ValueError("UNKNOWN_MODEL_PROTOCOL")
    cloned = {k: v for k, v in model.items() if k != "model_sha256"}
    if not isinstance(model.get("model_sha256"), str) or hashlib.sha256(_json(cloned).encode()).hexdigest() != model["model_sha256"]:
        raise ValueError("MODEL_HASH_MISMATCH")
    for key, count in (("feature_center", FEATURES), ("feature_scale", FEATURES), ("weights", FEATURES + 1)):
        values = model.get(key)
        if not isinstance(values, list) or len(values) != count or any(type(x) not in (int, float) or not math.isfinite(x) for x in values):
            raise ValueError("INVALID_MODEL_VECTOR")
    if any(x <= 0 for x in model["feature_scale"]) or any(x < 0 or x > 1 for x in (model.get("training_event_rate"),)):
        raise ValueError("INVALID_MODEL_SCALE_OR_RATE")
    if model.get("scientifically_validated") is not False or model.get("trading_enabled") is not False:
        raise ValueError("FORBIDDEN_MODEL_AUTHORITY")
    _utc(model["training_cutoff_utc"])


def forecast(model: dict, bars: list[Candle], *, now: datetime) -> dict:
    validate_model(model)
    if now.tzinfo is None or now.utcoffset() is None:
        raise ValueError("NOW_MUST_BE_TIMEZONE_AWARE")
    if len(bars) < 26:
        raise ValueError("INSUFFICIENT_FORECAST_CONTEXT")
    moment_ms = int(now.astimezone(timezone.utc).timestamp() * 1000)
    last = bars[-1]
    if last.closed_ms > moment_ms:
        raise ValueError("UNCLOSED_OR_FUTURE_INPUT_CANDLE")
    if not last.closed_ms <= moment_ms < last.closed_ms + HOUR_MS:
        raise ValueError("STALE_MARKET_INPUT")
    asof = datetime.fromtimestamp(last.closed_ms / 1000, timezone.utc)
    if _utc(model["training_cutoff_utc"]) > asof or _utc(model["trained_utc"]) > now.astimezone(timezone.utc):
        raise ValueError("MODEL_TRAINED_IN_FUTURE")
    x, sigma = features(bars, len(bars) - 1)
    scaled = [1.0] + [_clip((x[k] - model["feature_center"][k]) / model["feature_scale"][k], -6, 6) for k in range(FEATURES)]
    probability = _sigmoid(sum(a * b for a, b in zip(model["weights"], scaled)))
    return {"asof": _iso(asof), "target": _iso(asof + timedelta(hours=1)),
            "probability": probability, "baseline": float(model["training_event_rate"]),
            "features": x, "sigma": sigma, "event_definition": EVENT_RULE,
            "model": MODEL_VERSION, "model_sha256": model["model_sha256"],
            "warning": "EXPLORATORY_LOCAL_RISK_RESEARCH_NO_TRADE_AUTHORITY"}


def record_prediction(dbpath: str | Path, *, model: dict, candles_path: str | Path,
                      forecast_id: str, symbol: str, now: datetime | None = None) -> dict:
    if symbol not in SYMBOLS:
        raise ValueError("UNSUPPORTED_SYMBOL")
    # A local file name is not exchange attestation, but this prevents a BTC
    # forecast receipt from accidentally pointing at an ETH/SOL candle file.
    if Path(candles_path).name != symbol + "USDT.json":
        raise ValueError("FORECAST_SYMBOL_ARCHIVE_MISMATCH")
    if Path(dbpath).resolve() == Path(candles_path).resolve():
        raise ValueError("DATABASE_MUST_DIFFER_FROM_MARKET_ARCHIVE")
    clock = now or datetime.now(timezone.utc)
    bars, source_hash = read_candles(candles_path)
    prediction = forecast(model, bars, now=clock)
    from veto_intelligence.offline_evidence_ledger import open_ledger, record_forecast
    db = open_ledger(dbpath)
    try:
        receipt = record_forecast(db, forecast_id=forecast_id, symbol=symbol,
            asof=prediction["asof"], target=prediction["target"],
            probability=prediction["probability"], baseline=prediction["baseline"],
            model=MODEL_VERSION, source="offline 1h Binance-shaped candles; model:" + model["model_sha256"][:16],
            event_definition=EVENT_RULE, source_sha256=source_hash, now=clock)
    finally:
        db.close()
    return {**receipt, "prediction": prediction, "input_sha256": source_hash,
            "market_source_attested": False, "independent_time_attested": False}


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="VETO ZERO offline 1h risk forecaster — RESEARCH ONLY")
    commands = parser.add_subparsers(dest="command", required=True)
    train = commands.add_parser("train")
    train.add_argument("--input-dir", required=True, help="Directory with BTCUSDT.json / ETHUSDT.json / SOLUSDT.json")
    train.add_argument("--cutoff", required=True, help="Known completed training cutoff UTC ISO")
    train.add_argument("--model-out", required=True, help="New model JSON path; will not overwrite")
    predict = commands.add_parser("predict")
    predict.add_argument("--model", required=True)
    predict.add_argument("--candles", required=True, help="BTC/ETH/SOL closed 1h candle snapshot, no current partial bar")
    predict.add_argument("--symbol", choices=SYMBOLS, required=True)
    predict.add_argument("--db", required=True, help="Previously initialized VETO ZERO SQLite ledger")
    predict.add_argument("--id", required=True)
    args = parser.parse_args(argv)
    try:
        if args.command == "train":
            model = fit_model(args.input_dir, cutoff=_utc(args.cutoff))
            output = Path(args.model_out)
            output.parent.mkdir(parents=True, exist_ok=True)
            with output.open("x", encoding="utf8") as file:
                file.write(_json(model) + "\n")
            result = {"model_path": str(output), "model_sha256": model["model_sha256"],
                      "training_examples": model["training_examples"], "training_cutoff": model["training_cutoff_utc"],
                      "trading_enabled": False}
        else:
            model = json.loads(Path(args.model).read_text("utf8"))
            result = record_prediction(args.db, model=model, candles_path=args.candles,
                                       forecast_id=args.id, symbol=args.symbol)
        print(json.dumps(result, indent=2, sort_keys=True))
        return 0
    except (ValueError, OSError, json.JSONDecodeError) as exc:
        print("VETO ZERO fail-closed: " + str(exc), file=sys.stderr)
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
