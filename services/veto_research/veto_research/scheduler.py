"""Idempotent monthly archival command for an optional Render cron service."""
from datetime import UTC, datetime, timedelta
import os
import subprocess
import sys


def main():
    now = datetime.now(UTC)
    month = (now.replace(day=1)-timedelta(days=1)).strftime("%Y-%m")
    market = os.getenv("VETO_ARCHIVE_MARKET","spot")
    interval = os.getenv("VETO_ARCHIVE_INTERVAL","4h")
    for symbol in ("BTCUSDT","ETHUSDT"):
        command=[sys.executable,"-m","veto_research.ingest","archive","--symbol",symbol,
                 "--market",market,"--interval",interval,"--months",month]
        if market=="usdm":
            command += ["--funding-step-ms",os.environ["VETO_ARCHIVE_FUNDING_STEP_MS"]]
        subprocess.run(command,check=True)


if __name__=="__main__":
    main()
