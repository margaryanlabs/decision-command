from __future__ import annotations

import json
import re
from dataclasses import dataclass
from datetime import datetime, timezone

import httpx


_SAFE_FEATURE=re.compile(r"^[A-Za-z0-9_]+$")


@dataclass(frozen=True, slots=True)
class LatestDerivedFeatures:
    observed_at: datetime | None
    values: dict[str, float]
    qualities: dict[str, float]


@dataclass(slots=True)
class ClickHouseIntelligenceReader:
    endpoint: str
    database: str
    username: str
    password: str

    async def latest_features(
        self,
        symbol: str,
        *,
        feature_names: tuple[str, ...],
    ) -> LatestDerivedFeatures:
        if not self.endpoint or not feature_names:
            return LatestDerivedFeatures(None, {}, {})
        if any(not _SAFE_FEATURE.fullmatch(name) for name in feature_names):
            raise ValueError("feature_names contains an unsafe identifier")
        quoted=",".join(f"'{name}'" for name in feature_names)
        query=f"""
          select
            feature_name,
            argMax(feature_value, observed_at) as feature_value,
            argMax(quality, observed_at) as quality,
            max(observed_at) as observed_at
          from versioned_feature_values
          where startsWith(upper(instrument_id), upper({{symbol:String}}))
            and feature_name in ({quoted})
            and feature_value is not null
          group by feature_name
          format JSONEachRow
        """
        async with httpx.AsyncClient(auth=(self.username,self.password),timeout=12.0) as client:
            response=await client.post(
                self.endpoint,
                params={
                    "database":self.database,
                    "query":query,
                    "param_symbol":symbol.upper(),
                },
            )
            response.raise_for_status()
        values:dict[str,float]={}
        qualities:dict[str,float]={}
        latest:datetime|None=None
        for line in response.text.splitlines():
            if not line.strip():
                continue
            row=json.loads(line)
            name=str(row["feature_name"])
            if row.get("feature_value") is None:
                continue
            values[name]=float(row["feature_value"])
            qualities[name]=max(0.0,min(1.0,float(row.get("quality") or 0.0)/100.0))
            ts=datetime.fromisoformat(str(row["observed_at"]).replace(" ","T").replace("Z","+00:00"))
            if ts.tzinfo is None:
                ts=ts.replace(tzinfo=timezone.utc)
            if latest is None or ts>latest:
                latest=ts
        return LatestDerivedFeatures(latest,values,qualities)
