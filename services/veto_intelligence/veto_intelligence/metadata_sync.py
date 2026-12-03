from __future__ import annotations

import json

import asyncpg

from .asset_modules import ASSET_MODULE_REGISTRY_VERSION
from .capital_regime import CAPITAL_REGIME_VERSION
from .feature_store import FeatureRegistry
from .gold_engine import GOLD_MODEL_VERSION
from .outcome_core import EXECUTION_PATH_CALCULATION_VERSION, OUTCOME_CALCULATION_VERSION
from .pretrade_engine import PRETRADE_ENGINE_VERSION
from .provider_registry import ProviderRegistry
from .regime import REGIME_MODEL_VERSION


async def sync_metadata(connection: asyncpg.Connection) -> None:
    """Idempotently synchronize code-owned contracts into the control plane."""
    providers = ProviderRegistry().all()
    await connection.executemany(
        """insert into veto.providers(
          provider_id,display_name,layer,integration_state,capabilities,transports,
          asset_classes,quality_tier,adapter_name,required_environment,metadata
        ) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::jsonb)
        on conflict(provider_id) do update set
          display_name=excluded.display_name,layer=excluded.layer,
          integration_state=excluded.integration_state,capabilities=excluded.capabilities,
          transports=excluded.transports,asset_classes=excluded.asset_classes,
          quality_tier=excluded.quality_tier,adapter_name=excluded.adapter_name,
          required_environment=excluded.required_environment,metadata=excluded.metadata,
          updated_at=now()""",
        [
            (
                row.provider_id,
                row.name,
                row.layer,
                row.state.value.upper(),
                list(row.capabilities),
                list(row.transport),
                list(row.asset_classes),
                row.quality_tier,
                row.adapter,
                list(row.required_env),
                json.dumps({"notes": row.notes}),
            )
            for row in providers
        ],
    )
    await connection.executemany(
        """insert into veto.provider_licenses(
          provider_id,license_version,commercial_use,storage_rights,
          redistribution_rights,attribution_requirements,usage_rights,
          verified_at,terms_url,notes
        ) values($1,'CODE-REGISTRY-V1',$2,$3,$4,$5,'NO_RIGHTS_ASSUMED',
          $6::timestamptz,$7,$8)
        on conflict(provider_id,license_version) do update set
          commercial_use=excluded.commercial_use,storage_rights=excluded.storage_rights,
          redistribution_rights=excluded.redistribution_rights,
          attribution_requirements=excluded.attribution_requirements,
          verified_at=excluded.verified_at,terms_url=excluded.terms_url,notes=excluded.notes""",
        [
            (
                row.provider_id,
                row.license.commercial_use,
                row.license.storage,
                row.license.redistribution,
                row.license.attribution,
                row.license.verified_at,
                row.license.terms_url,
                "Current terms must be operator-verified before activation.",
            )
            for row in providers
        ],
    )
    definitions = FeatureRegistry().all()
    await connection.executemany(
        """insert into veto.feature_definitions(
          feature_name,calculation_version,family,unit,description,default_lookback,
          required_inputs,asset_modules,source_code_reference,status
        ) values($1,$2,$3,$4,$5,$6,$7,$8,$9,'RESEARCH')
        on conflict(feature_name,calculation_version) do update set
          family=excluded.family,unit=excluded.unit,description=excluded.description,
          default_lookback=excluded.default_lookback,required_inputs=excluded.required_inputs,
          asset_modules=excluded.asset_modules,source_code_reference=excluded.source_code_reference""",
        [
            (
                row.name,
                row.version,
                row.family,
                row.unit,
                row.description,
                row.default_lookback,
                list(row.required_inputs),
                list(row.asset_modules),
                "services/veto_intelligence/veto_intelligence/feature_store.py",
            )
            for row in definitions
        ],
    )
    models = (
        ("regime", REGIME_MODEL_VERSION, "services/veto_intelligence/veto_intelligence/regime.py"),
        ("capital_regime", CAPITAL_REGIME_VERSION, "services/veto_intelligence/veto_intelligence/capital_regime.py"),
        ("pretrade", PRETRADE_ENGINE_VERSION, "services/veto_intelligence/veto_intelligence/pretrade_engine.py"),
        ("gold", GOLD_MODEL_VERSION, "services/veto_intelligence/veto_intelligence/gold_engine.py"),
        ("outcome", OUTCOME_CALCULATION_VERSION, "services/veto_intelligence/veto_intelligence/outcome_core.py"),
        ("outcome", EXECUTION_PATH_CALCULATION_VERSION, "services/veto_intelligence/veto_intelligence/outcome_core.py"),
        ("asset_modules", ASSET_MODULE_REGISTRY_VERSION, "services/veto_intelligence/veto_intelligence/asset_modules.py"),
    )
    await connection.executemany(
        """insert into veto.model_versions(
          engine,version,status,created_by,source_code_reference,limitations,methodology
        ) values($1,$2,'RESEARCH','code-registry',$3,$4,$5::jsonb)
        on conflict(engine,version) do update set
          source_code_reference=excluded.source_code_reference,
          limitations=excluded.limitations,methodology=excluded.methodology""",
        [
            (
                engine,
                version,
                source,
                ["Requires out-of-sample validation before any claim of alpha."],
                json.dumps({"deterministic_or_statistical": True}),
            )
            for engine, version, source in models
        ],
    )
