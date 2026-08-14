from __future__ import annotations

import asyncio
import os
import signal
from decimal import Decimal

import asyncpg

from .autopilot_health import serve_autopilot_health
from .autopilot_service import AutopilotService, AutopilotServiceConfig
from .config import load_config
from .shadow_orchestrator import ShadowOrchestrator
from .venue_shadow_market import VenueShadowMarketProvider


async def run() -> None:
    config=load_config()
    autopilot=AutopilotServiceConfig.from_env()
    if not autopilot.enabled:
        raise RuntimeError("VETO_AUTOPILOT_ENABLED must be true for veto-autopilot worker.")
    pool=await asyncpg.create_pool(config.db_url,min_size=1,max_size=5,command_timeout=15)
    service=AutopilotService(pool,autopilot)
    stop=asyncio.Event()
    loop=asyncio.get_running_loop()
    for sig in (signal.SIGINT,signal.SIGTERM):
        try: loop.add_signal_handler(sig,stop.set)
        except NotImplementedError: pass
    port=int(os.getenv("VETO_AUTOPILOT_HEALTH_PORT","8081"))
    health_task=asyncio.create_task(serve_autopilot_health(pool,worker_key=service.worker_key,port=port))
    shadow_task: asyncio.Task | None = None
    try:
        await service.start()
        if service.config.mode == "SHADOW":
            if service.adapter is None or not service.config.session_id:
                raise RuntimeError("SHADOW worker requires initialized adapter and session.")
            market=VenueShadowMarketProvider(service.adapter)
            fee_bps=Decimal(os.getenv("VETO_SHADOW_TAKER_FEE_BPS","5"))
            funding_bps=Decimal(os.getenv("VETO_SHADOW_FUNDING_BPS","0"))
            orchestrator=ShadowOrchestrator(
                pool,
                session_id=service.config.session_id,
                exchange=service.config.exchange,
                book_provider=market.book,
                price_path_provider=market.price_path,
                taker_fee_bps=fee_bps,
                funding_bps=funding_bps,
                poll_seconds=float(os.getenv("VETO_SHADOW_POLL_SECONDS","1")),
            )
            shadow_task=asyncio.create_task(orchestrator.run(),name="veto-shadow-orchestrator")
        await stop.wait()
    finally:
        if shadow_task is not None:
            shadow_task.cancel()
            await asyncio.gather(shadow_task,return_exceptions=True)
        health_task.cancel()
        await asyncio.gather(health_task,return_exceptions=True)
        await service.stop()
        await pool.close()


def main() -> None:
    asyncio.run(run())


if __name__=="__main__":
    main()
