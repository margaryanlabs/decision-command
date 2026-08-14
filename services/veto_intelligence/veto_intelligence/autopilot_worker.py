from __future__ import annotations

import asyncio
import signal

import asyncpg

from .autopilot_service import AutopilotService, AutopilotServiceConfig
from .config import load_config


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
    try:
        await service.start()
        await stop.wait()
    finally:
        await service.stop()
        await pool.close()


def main() -> None:
    asyncio.run(run())


if __name__=="__main__":
    main()
