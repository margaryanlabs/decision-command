from __future__ import annotations

import asyncio
import os

from .admission_edge_forecast import ADMISSION_MODEL_VERSION
from .proof_pipeline import run_proof_pipeline


PROOF_STARTUP_DELAY_SECONDS = 45


async def proof_loop(
    dsn: str,
    *,
    interval_seconds: int = 300,
    horizon_seconds: int = 300,
    startup_delay_seconds: int = PROOF_STARTUP_DELAY_SECONDS,
) -> None:
    """Resolve matured admission outcomes and refresh proof-of-edge evidence.

    This is a research/audit loop only. It cannot enable execution or promote a
    model by itself. Startup is staggered so a rolling deployment can release the
    previous container's database sessions before research opens a new one.
    """

    if interval_seconds < 30:
        raise ValueError("Proof loop interval must be at least 30 seconds.")
    if startup_delay_seconds < 0:
        raise ValueError("startup_delay_seconds must be non-negative")
    model_version = (os.getenv("VETO_PROOF_MODEL_VERSION") or ADMISSION_MODEL_VERSION).strip()
    if startup_delay_seconds:
        await asyncio.sleep(startup_delay_seconds)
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
