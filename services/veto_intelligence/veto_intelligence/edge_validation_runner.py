from __future__ import annotations

import asyncio
import json
import os
from dataclasses import asdict
from pathlib import Path
from typing import Iterable

from .connection import open_connection
from .edge_validation import ReplayObservation, validate_edge


def load_replay_jsonl(path: str | Path) -> list[ReplayObservation]:
    rows: list[ReplayObservation] = []
    with Path(path).open("r", encoding="utf-8") as handle:
        for line_number, raw in enumerate(handle, start=1):
            line = raw.strip()
            if not line:
                continue
            try:
                payload = json.loads(line)
                rows.append(ReplayObservation(**payload))
            except Exception as exc:
                raise ValueError(f"invalid replay row at line {line_number}: {exc}") from exc
    return rows


def build_edge_report(observations: Iterable[ReplayObservation], *, model_version: str, horizon: str) -> dict:
    report = validate_edge(observations)
    return {
        "model_version": model_version,
        "horizon": horizon,
        "report_type": "proof_of_edge_v1",
        "metrics": asdict(report),
    }


async def persist_edge_report(dsn: str, result: dict) -> None:
    conn = await open_connection(dsn)
    try:
        await conn.execute(
            """
            insert into veto.backtest_runs(model_version,symbol_universe,start_ts,end_ts,metrics,config,status)
            values($1,array[]::text[],now()-interval '30 days',now(),$2::jsonb,$3::jsonb,'completed')
            """,
            result["model_version"],
            json.dumps(result["metrics"]),
            json.dumps({
                "type": result["report_type"],
                "horizon": result["horizon"],
                "directional": True,
                "cost_adjusted": True,
                "execution_enabled": False,
            }),
        )
    finally:
        await conn.close()


async def _main() -> None:
    replay_path = os.environ["VETO_REPLAY_JSONL"]
    model_version = os.getenv("VETO_MODEL_VERSION", "admission-v1")
    horizon = os.getenv("VETO_REPLAY_HORIZON", "5m")
    result = build_edge_report(load_replay_jsonl(replay_path), model_version=model_version, horizon=horizon)
    dsn = os.getenv("VETO_DB_URL")
    if dsn:
        await persist_edge_report(dsn, result)
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    asyncio.run(_main())
