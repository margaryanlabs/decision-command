from __future__ import annotations

import asyncio
import os

from .proof_pipeline import run_proof_pipeline


async def proof_loop(
    dsn: str,
    *,
    interval_seconds: int = 300,
    horizon_seconds: int = 300,
) -> None:
    """Resolve matured admission outcomes and refresh proof-of-edge evidence.

    This is a research/audit loop only. It cannot enable execution or promote a
    model by itself.
    """

    if interval_seconds < 30:
        raise ValueError("Proof loop interval must be at least 30 seconds.")
    model_version = (os.getenv("VETO_PROOF_MODEL_VERSION") or "admission-v0.2").strip()
    while True:
        try:
            await run_proof_pipeline(
                dsn,
                model_version=model_version,
                horizon_seconds=horizon_seconds,
            )
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            print(f"proof-pipeline error: {exc}")
        await asyncio.sleep(interval_seconds)
