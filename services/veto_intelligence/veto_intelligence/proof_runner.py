from __future__ import annotations

import asyncio

from .proof_pipeline import run_proof_pipeline


async def proof_loop(dsn: str, interval_seconds: int = 300) -> None:
    while True:
        try:
            payload = await run_proof_pipeline(
                dsn,
                model_version="admission-v0.1",
                horizon_seconds=300,
            )
            verdict = payload.get("walk_forward", {}).get("verdict", "WATCH")
            print(f"proof-of-edge sample={payload.get('sample_size', 0)} verdict={verdict}")
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            print(f"proof-of-edge error: {exc}")
        await asyncio.sleep(interval_seconds)
