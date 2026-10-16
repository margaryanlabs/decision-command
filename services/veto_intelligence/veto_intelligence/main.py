from __future__ import annotations

import asyncio
import os
from datetime import datetime, timezone

import asyncpg

from .admission_edge_forecast import ADMISSION_COHORT_SHADOW_VERSION, ADMISSION_MODEL_VERSION
from .autonomy_dispatch_runner import observed_autonomy_loop
from .autonomy_paper_runner import autonomy_paper_loop
from .calibration_runner import calibration_loop, recompute_calibration
from .capital_regime_runtime import capital_regime_loop
from .champion_runner import champion_loop
from .collector import PublicMarketCollector
from .config import load_config
from .customer_health_runner import customer_health_loop
from .db import VetoStore, _transaction_pool_dsn
from .decision_quality_runner import decision_quality_loop
from .data_asset_reconciler import data_asset_reconciliation_loop
from .clickhouse_bootstrap import ensure_clickhouse_schema
from .decision_trace_runner import decision_trace_loop
from .due_diligence_runner import due_diligence_loop
from .engine import MarketSafetyEngine
from .enterprise_contract_runner import enterprise_contract_loop
from .execution_learning_runner import execution_learning_loop
from .external_context import aggregate_external_context
from .fund_intelligence_runner import fund_intelligence_loop
from .health_server import HealthState, serve_health
from .hypothesis_learning_runner import hypothesis_learning_loop
from .hypothesis_regime_shadow_runner import hypothesis_regime_shadow_loop
from .institutional_feeds import fetch_institutional_context
from .institutional_pilot_runner import institutional_pilot_loop
from .intelligence_assessment_runner import intelligence_assessment_loop
from .intelligence_clickhouse import ClickHouseIntelligenceReader
from .intelligence_learning_runner import intelligence_learning_loop
from .intelligence_mission_runner import intelligence_mission_loop
from .intelligence_outcome_runner import intelligence_outcome_loop
from .locked_comparison import comparison_loop
from .market_storage import build_raw_market_sink
from .massive_market_data import load_massive_runtime_config, massive_market_data_worker
from .auxiliary_collector import AuxiliaryMarketCollector
from .incident_lifecycle import auxiliary_incident_identity, auxiliary_recovery
from .outcome_worker import ClickHousePricePathProvider, outcome_loop
from .metadata_sync import sync_metadata
from .model_passport_runner import model_passport_loop
from .model_specs import CHALLENGERS, CHAMPION
from .paper_closed_loop_runner import paper_closed_loop_loop
from .governed_paper_health import governed_paper_health_loop
from .research_forward_runner import research_forward_loop
from .research_h023_capture import capture_loop as research_h023_capture_loop
from .research_h024_quote_capture import capture_loop as research_h024_quote_capture_loop
from .paper_lifecycle_runner import paper_lifecycle_loop
from .personal_edge_runner import personal_edge_learning_loop
from .pilot_conversion_runner import pilot_conversion_loop
from .pilot_outcome_runner import pilot_outcome_loop
from .proof_runner import proof_loop
from .public_projection_runner import public_projection_worker
from .renewal_intelligence_runner import renewal_intelligence_loop
from .research_champion import load_research_champion
from .research_runner import research_factory_loop
from .review_pack import review_pack_loop
from .runtime_health import PRIMARY_MARKET_SOURCE_MAX_AGE_SECONDS, acquire_worker_lease, fetch_latest_observed_market_ts, mark_stopping, release_worker_lease, runtime_health_loop, worker_id
from .shadow import evaluate_due_signals
from .shadow_enrollment import enforce_shadow_limits, list_enrolled_shadows
from .sla_runner import sla_observability_loop
from .sla_sampler import sla_sampling_loop
from .strategy_shadow_runner import strategy_lab_loop
from .unknown_unknown_runner import unknown_unknown_loop
from .validation_runner import validation_loop, recompute_validation
from .venue_context import fetch_all
from .venue_health_persistence import load_venue_health, persist_venue_health, restore_venue_health, snapshot_venue_health

STATIC_MODELS=(
    CHAMPION.version,
    *(spec.version for spec in CHALLENGERS),
    ADMISSION_COHORT_SHADOW_VERSION,
)

PASSPORT_MODELS=tuple(dict.fromkeys((
    CHAMPION.version,
    ADMISSION_MODEL_VERSION,
)))

def _paper_pool_dsn(dsn:str)->tuple[str,bool]:
    # Keep compatibility with existing PAPER/FIO callers while sharing the
    # canonical Supavisor transaction-mode normalization used by the worker.
    return _transaction_pool_dsn(dsn)

async def context_loop(store:VetoStore,engine:MarketSafetyEngine,symbols:list[str]):
    assert store.background_pool
    while True:
        try:
            snapshots=await asyncio.gather(*(fetch_all(symbol) for symbol in symbols))
            await asyncio.gather(*(engine.update_venue_context(symbol,rows) for symbol,rows in zip(symbols,snapshots)))
            await persist_venue_health(store.background_pool,snapshot_venue_health())
        except asyncio.CancelledError: raise
        except Exception as exc: print(f"venue-context error: {exc}")
        await asyncio.sleep(5)

async def institutional_context_loop(engine:MarketSafetyEngine,interval_seconds:int=60):
    while True:
        try:
            rows=await fetch_institutional_context(); snapshot=aggregate_external_context(rows); engine.update_external_context(snapshot)
            if snapshot.missing_categories:
                print(
                    f"institutional-context coverage {snapshot.evidence_coverage:.0f}% · "
                    f"missing {','.join(snapshot.missing_categories)} · "
                    f"sources={','.join(snapshot.sources)}"
                )
        except asyncio.CancelledError: raise
        except Exception as exc: print(f"institutional-context error: {exc}")
        await asyncio.sleep(interval_seconds)

async def auxiliary_incident_handler(store:VetoStore,provider:str,severity:str,detail:str):
    """Coalesce auxiliary telemetry into explicit, provider-scoped incidents.

    Event-level telemetry remains in the collector/log stream. This table is an
    incident ledger: one active identity follows OPEN -> ACTIVE -> RECOVERING ->
    RESOLVED instead of creating a row for every reconnect, asset or error text.
    """
    assert store.background_pool
    identity=auxiliary_incident_identity(provider,detail)
    async with store.background_pool.acquire() as conn:
        provider_id=await conn.fetchval("select provider_id from veto.providers where provider_id=$1::text",provider)
        recovery=auxiliary_recovery(detail)
        if severity == "INFO" and recovery is not None:
            if provider_id is not None:
                await conn.execute(
                    "update veto.providers set health_status='HEALTHY',last_observed_at=now(),updated_at=now() where provider_id=$1::text",
                    provider_id,
                )
            # A successful connection is evidence only for a connection failure;
            # a snapshot recovery resolves only the matching gap/recovery identity.
            classes=(("CONNECTION",) if recovery.kind == "CONNECTED" else ("SEQUENCE_GAP","SNAPSHOT_RECOVERY"))
            await conn.execute(
                """update veto.data_quality_incidents
                      set lifecycle_state='RECOVERING',
                          recovery_started_at=coalesce(recovery_started_at,now()),
                          last_seen_at=now(),
                          recovery_action=$5::text,
                          metadata=coalesce(metadata,'{}'::jsonb)
                            || jsonb_build_object('last_seen_at',now()::text,'lifecycle_event','RECOVERING')
                    where incident_type='AUXILIARY_FEED'
                      and resolved_at is null
                      and incident_class=any($3::text[])
                      and ($4::text[] is null or incident_segment=any($4::text[]) or incident_segment is null)
                      and (provider_id=$1::text or ($1::text is null and coalesce(metadata->>'source_provider','')=$2::text))""",
                provider_id,provider,list(classes),list(recovery.segments) or None,detail,
            )
            await conn.execute(
                """update veto.data_quality_incidents
                      set lifecycle_state='RESOLVED',resolved_at=now(),quality_after=100,
                          last_seen_at=now(),recovery_action=$5::text,
                          metadata=coalesce(metadata,'{}'::jsonb)
                            || jsonb_build_object('last_seen_at',now()::text,'lifecycle_event','RESOLVED')
                    where incident_type='AUXILIARY_FEED'
                      and lifecycle_state='RECOVERING'
                      and incident_class=any($3::text[])
                      and ($4::text[] is null or incident_segment=any($4::text[]) or incident_segment is null)
                      and (provider_id=$1::text or ($1::text is null and coalesce(metadata->>'source_provider','')=$2::text))""",
                provider_id,provider,list(classes),list(recovery.segments) or None,detail,
            )
            return

        status="DISCONNECTED" if identity.incident_class == "CONNECTION" else "DEGRADED"
        # The partial unique index makes the active incident identity race-safe.
        # detail remains the first observed evidence; mutable event telemetry is
        # held separately as last_detail/last_seen_at.
        await conn.execute(
            """insert into veto.data_quality_incidents(
                 provider_id,incident_type,severity,detected_at,detail,
                 calculation_version,metadata,incident_key,incident_class,
                 incident_segment,lifecycle_state,opened_at,last_seen_at,
                 occurrence_count,recurrence_count
               ) values(
                 $1::text,'AUXILIARY_FEED',$2::text,now(),$3::text,'auxiliary-collector-v3',
                 jsonb_build_object(
                   'source_provider',$4::text,'last_detail',$3::text,
                   'last_seen_at',now()::text,'lifecycle_event','OPEN'
                 ),
                 $5::text,$6::text,$7::text,'OPEN',now(),now(),1,
                 coalesce((
                   select max(recurrence_count)+1
                     from veto.data_quality_incidents
                    where incident_key=$5::text and resolved_at is not null
                 ),0)
               )
               on conflict (incident_key) where (resolved_at is null and incident_key is not null)
               do update set
                 severity=excluded.severity,
                 lifecycle_state='ACTIVE',
                 last_seen_at=now(),
                 occurrence_count=veto.data_quality_incidents.occurrence_count+1,
                 metadata=coalesce(veto.data_quality_incidents.metadata,'{}'::jsonb)
                   || jsonb_build_object(
                     'source_provider',$4::text,'last_detail',$3::text,
                     'last_seen_at',now()::text,'lifecycle_event','ACTIVE'
                   )""",
            provider_id,severity,detail,provider,identity.incident_key,
            identity.incident_class,identity.segment,
        )
        if provider_id is not None:
            await conn.execute(
                "update veto.providers set health_status=$2::text,updated_at=now() where provider_id=$1::text::text",
                provider_id,status,
            )

async def enrollment_registry_loop(store:VetoStore,engine:MarketSafetyEngine):
    assert store.background_pool
    while True:
        try:
            await enforce_shadow_limits(store.background_pool); enrolled=await list_enrolled_shadows(store.background_pool); champion=await load_research_champion(store.background_pool)
            engine.set_enrolled_shadow_specs([row.spec for row in enrolled]); engine.set_research_champion_spec(champion)
        except asyncio.CancelledError: raise
        except Exception as exc: print(f"shadow-registry error: {exc}")
        await asyncio.sleep(30)

async def _research_versions(store:VetoStore)->tuple[str,...]:
    assert store.background_pool
    enrolled=await list_enrolled_shadows(store.background_pool); champion=await load_research_champion(store.background_pool); seen=set(); out=[]
    for version in (*STATIC_MODELS,champion.version,*(row.shadow_version for row in enrolled)):
        if version not in seen: out.append(version); seen.add(version)
    return tuple(out)

# Offline research outcomes are important, but must not occupy the same
# scarce PostgreSQL resources as ingestion checkpoints and current market state.
# A model's evaluation may run for >30s under pressure; a 5-second concurrent
# fan-out over all models caused recurrent I/O contention and 57014 timeouts.
SHADOW_MODEL_QUIET_SECONDS = 20.0
SHADOW_MODEL_FAILURE_QUIET_SECONDS = 45.0


async def _shadow_pause(seconds: float) -> None:
    await asyncio.sleep(seconds)


async def shadow_loop(store: VetoStore):
    """Fair, serial, lossless scheduling of due research shadow outcomes.

    No models are disabled or results forged: each enrolled model is attempted
    once per round. Failures do not starve subsequent models. The quiet gap is
    measured AFTER completion, not from the beginning of a slow query.
    """
    assert store.background_pool
    while True:
        try:
            versions = await _research_versions(store)
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            print(f"shadow-registry-read error: {type(exc).__name__}: {exc}")
            await _shadow_pause(SHADOW_MODEL_FAILURE_QUIET_SECONDS)
            continue

        if not versions:
            await _shadow_pause(SHADOW_MODEL_FAILURE_QUIET_SECONDS)
            continue

        for version in versions:
            delay = SHADOW_MODEL_QUIET_SECONDS
            try:
                await evaluate_due_signals(
                    store.background_pool,
                    model_version=version,
                )
            except asyncio.CancelledError:
                raise
            except Exception as exc:
                delay = SHADOW_MODEL_FAILURE_QUIET_SECONDS
                print(f"shadow-evaluator error [{version}]: {type(exc).__name__}: {exc}")
            await _shadow_pause(delay)

async def enrolled_research_loop(store:VetoStore):
    assert store.background_pool
    while True:
        try:
            versions=await _research_versions(store); dynamic=[v for v in versions if v not in STATIC_MODELS]
            if dynamic:
                await asyncio.gather(*(recompute_calibration(store.background_pool,model_version=v) for v in dynamic)); await asyncio.gather(*(recompute_validation(store.background_pool,model_version=v) for v in dynamic))
        except asyncio.CancelledError: raise
        except Exception as exc: print(f"enrolled-shadow-research error: {exc}")
        await asyncio.sleep(180)

async def wait_for_primary_lease(dsn:str,wid:str,state:HealthState,wait_seconds:int)->bool:
    deadline=asyncio.get_running_loop().time()+wait_seconds
    while True:
        if await acquire_worker_lease(dsn,wid): return True
        state.mark_handoff_pending()
        if asyncio.get_running_loop().time()>=deadline: return False
        await asyncio.sleep(2)

async def readiness_loop(store:VetoStore,state:HealthState,lease_acquired_at:datetime,symbols:list[str],interval_seconds:int=2):
    assert store.pool
    while True:
        try:
            # A saturated DB pool must never keep readiness falsely pending
            # forever. Cancel the read and fail closed until the next cycle.
            async with store.pool.acquire(timeout=5) as conn:
                last_market = await asyncio.wait_for(
                    fetch_latest_observed_market_ts(conn, since=lease_acquired_at, symbols=symbols),
                    timeout=4,
                )
            if last_market is None: state.mark_not_ready("waiting for first post-lease market event")
            else:
                age=max(0.0,(datetime.now(timezone.utc)-last_market).total_seconds()); state.mark_ready(f"fresh market feed · {age:.1f}s") if age<=PRIMARY_MARKET_SOURCE_MAX_AGE_SECONDS else state.mark_not_ready(f"market feed stale · {age:.1f}s")
        except asyncio.CancelledError: raise
        except Exception as exc: state.mark_not_ready(f"readiness check failed: {exc}")
        await asyncio.sleep(interval_seconds)

async def run():
    config=load_config()
    symbols=list(config.symbols)
    wid=worker_id()
    state=HealthState()
    health_task=asyncio.create_task(serve_health(state,config.health_host,config.health_port))
    effective_raw_store_mode=config.raw_store_mode
    if effective_raw_store_mode == "clickhouse":
        state.mark_not_ready("preparing ClickHouse raw-history plane")
        try:
            applied = await ensure_clickhouse_schema(
                config.clickhouse_url,
                config.clickhouse_database,
                config.clickhouse_username,
                config.clickhouse_password,
            )
            print(f"VETO ClickHouse schema ready: {applied} statements")
        except Exception as exc:
            effective_raw_store_mode="none"
            print(
                "VETO ClickHouse raw-history plane DEGRADED; "
                f"continuing canonical decision loop without raw history: {type(exc).__name__}: {exc}"
            )
    massive_config=load_massive_runtime_config(raw_store_mode=effective_raw_store_mode)
    raw_sink=build_raw_market_sink(effective_raw_store_mode,clickhouse_url=config.clickhouse_url,clickhouse_database=config.clickhouse_database,clickhouse_username=config.clickhouse_username,clickhouse_password=config.clickhouse_password)
    store=VetoStore(config.db_url,raw_sink=raw_sink); tasks=[]; lease_acquired=False; engine:MarketSafetyEngine|None=None; paper_pool:asyncpg.Pool|None=None; fio_pool:asyncpg.Pool|None=None; research_pool:asyncpg.Pool|None=None; strategy_pool:asyncpg.Pool|None=None; forward_pool:asyncpg.Pool|None=None; h023_pool:asyncpg.Pool|None=None; h024_pool:asyncpg.Pool|None=None
    try:
        lease_acquired=await wait_for_primary_lease(store.dsn,wid,state,config.lease_wait_seconds)
        if not lease_acquired: state.mark_not_ready("primary lease wait timeout"); raise RuntimeError("Could not acquire VETO primary-worker lease before timeout.")
        lease_acquired_at=datetime.now(timezone.utc)
        # Stop reporting deployment standby after DB lease acquisition.
        # Only post-lease fresh market events can make strict readiness true.
        state.mark_not_ready("waiting for first post-lease market event")
        await store.connect(); assert store.pool; assert store.background_pool
        research_dsn,research_transaction_mode=_transaction_pool_dsn(store.dsn)
        research_pool=await asyncpg.create_pool(
            research_dsn,
            min_size=0,
            max_size=1,
            command_timeout=180,
            statement_cache_size=0 if research_transaction_mode else 100,
            max_inactive_connection_lifetime=30,
            server_settings={
                "application_name": "veto-static-research",
                "statement_timeout": "180000",
                "work_mem": "48MB",
            },
        )
        print(f"VETO static research pool isolated (1 connection, transaction_pooler={'on' if research_transaction_mode else 'off'})")
        async with store.pool.acquire() as metadata_connection: await sync_metadata(metadata_connection)
        restored=restore_venue_health(await load_venue_health(store.pool))
        if restored: print(f"restored {restored} persisted venue-health states")
        engine=MarketSafetyEngine(store); collector=PublicMarketCollector(symbols,engine.handle)
        tasks=[asyncio.create_task(context_loop(store,engine,symbols)),asyncio.create_task(institutional_context_loop(engine,60)),asyncio.create_task(enrollment_registry_loop(store,engine)),asyncio.create_task(shadow_loop(store)),asyncio.create_task(enrolled_research_loop(store)),asyncio.create_task(review_pack_loop(store.background_pool,interval_seconds=180)),asyncio.create_task(comparison_loop(store.background_pool,interval_seconds=60)),asyncio.create_task(champion_loop(store.background_pool,interval_seconds=180)),asyncio.create_task(research_factory_loop(store.background_pool,interval_seconds=900)),asyncio.create_task(proof_loop(store.dsn,interval_seconds=300)),asyncio.create_task(runtime_health_loop(store.dsn,symbols,wid=wid,interval_seconds=15)),asyncio.create_task(readiness_loop(store,state,lease_acquired_at,symbols,2))]
        tasks.append(asyncio.create_task(public_projection_worker(store.dsn, symbols, worker_id=wid)))
        tasks.append(
            asyncio.create_task(
                capital_regime_loop(store, interval_seconds=300),
                name="capital-regime",
            )
        )
        print("VETO Capital Regime runtime enabled; cross-asset regime is evidence-only and has no execution authority")
        if massive_config.enabled:
            tasks.append(asyncio.create_task(massive_market_data_worker(store.background_pool,raw_sink,config=massive_config),name="massive-market-data"))
            print("VETO Massive licensed US equity/index market-data context enabled; no decision or execution authority")
        derived_reader=None; outcome_prices=None
        if effective_raw_store_mode == "clickhouse":
            derived_reader=ClickHouseIntelligenceReader(config.clickhouse_url,config.clickhouse_database,config.clickhouse_username,config.clickhouse_password); outcome_prices=ClickHousePricePathProvider(config.clickhouse_url,config.clickhouse_database,config.clickhouse_username,config.clickhouse_password)
            tasks.append(asyncio.create_task(outcome_loop(store.dsn,outcome_prices,worker_id=wid,interval_seconds=15)))
            tasks.append(
                asyncio.create_task(
                    data_asset_reconciliation_loop(
                        store.background_pool,
                        clickhouse_url=config.clickhouse_url,
                        clickhouse_database=config.clickhouse_database,
                        clickhouse_username=config.clickhouse_username,
                        clickhouse_password=config.clickhouse_password,
                        configured_auxiliary_providers=config.auxiliary_stream_venues,
                        interval_seconds=3600,
                        startup_delay_seconds=300,
                    ),
                    name="data-asset-reconciliation",
                )
            )
        if config.fio_enabled:
            fio_pool_max=int((os.getenv("VETO_FIO_POOL_MAX_SIZE") or "2").strip())
            if not 1 <= fio_pool_max <= 4:
                raise RuntimeError("VETO_FIO_POOL_MAX_SIZE must be within 1..4")
            fio_dsn,fio_transaction_mode=_paper_pool_dsn(store.dsn)
            fio_pool=await asyncpg.create_pool(
                fio_dsn,
                min_size=1,
                max_size=fio_pool_max,
                command_timeout=60,
                statement_cache_size=0 if fio_transaction_mode else 100,
            )
            tasks.extend([asyncio.create_task(intelligence_mission_loop(fio_pool,interval_seconds=10)),asyncio.create_task(intelligence_assessment_loop(fio_pool,derived_reader=derived_reader,interval_seconds=30,minimum_reassessment_seconds=300)),asyncio.create_task(intelligence_learning_loop(fio_pool,interval_seconds=3600,startup_delay_seconds=600)),asyncio.create_task(hypothesis_learning_loop(fio_pool,interval_seconds=3600,startup_delay_seconds=900)),asyncio.create_task(unknown_unknown_loop(fio_pool,config.symbols,interval_seconds=60))])
            if outcome_prices is not None: tasks.append(asyncio.create_task(intelligence_outcome_loop(fio_pool,outcome_prices,interval_seconds=60)))
            else: print("VETO FIO outcome learning disabled: ClickHouse history is unavailable")
            if derived_reader is not None: tasks.append(asyncio.create_task(hypothesis_regime_shadow_loop(fio_pool,derived_reader,interval_seconds=900)))
            else: print("VETO FIO regime shadow research disabled: ClickHouse regimes are unavailable")
            print(f"VETO Financial Intelligence Officer runtime enabled with dedicated DB pool ({fio_pool_max} connections, transaction_pooler={'on' if fio_transaction_mode else 'off'})")
        if config.strategy_lab_enabled:
            strategy_dsn,strategy_transaction_mode=_transaction_pool_dsn(store.dsn)
            strategy_pool=await asyncpg.create_pool(
                strategy_dsn,
                min_size=0,
                max_size=1,
                command_timeout=45,
                statement_cache_size=0 if strategy_transaction_mode else 100,
                max_inactive_connection_lifetime=30,
                server_settings={
                    "application_name": "veto-strategy-lab",
                    "statement_timeout": "45000",
                    "work_mem": "32MB",
                },
            )
            tasks.append(
                asyncio.create_task(
                    strategy_lab_loop(
                        strategy_pool,
                        config.symbols,
                        interval_seconds=60,
                        validation_interval_seconds=3600,
                    ),
                    name="strategy-lab",
                )
            )
            print(
                "VETO Strategy Lab prospective shadow track record enabled "
                f"with isolated DB pool (transaction_pooler={'on' if strategy_transaction_mode else 'off'}); "
                "no execution authority"
            )
        if config.bot_autonomy_enabled:
            paper_pool_max=int((os.getenv("VETO_PAPER_POOL_MAX_SIZE") or "4").strip())
            if not 2 <= paper_pool_max <= 8:
                raise RuntimeError("VETO_PAPER_POOL_MAX_SIZE must be within 2..8")
            paper_dsn,paper_transaction_mode=_paper_pool_dsn(store.dsn)
            paper_pool=await asyncpg.create_pool(
                paper_dsn,
                min_size=1,
                max_size=paper_pool_max,
                command_timeout=20,
                statement_cache_size=0 if paper_transaction_mode else 100,
            )
            tasks.append(asyncio.create_task(observed_autonomy_loop(paper_pool,config.symbols,interval_seconds=5)))
            tasks.append(asyncio.create_task(paper_closed_loop_loop(paper_pool,config.symbols,interval_seconds=5)))
            tasks.append(asyncio.create_task(
                governed_paper_health_loop(paper_pool,state,interval_seconds=20),
                name="governed-paper-health",
            ))
            tasks.append(asyncio.create_task(autonomy_paper_loop(paper_pool,interval_seconds=5)))
            tasks.append(asyncio.create_task(paper_lifecycle_loop(paper_pool,interval_seconds=5)))
            print(f"VETO autonomous pipeline enabled with dedicated PAPER DB pool ({paper_pool_max} connections, transaction_pooler={'on' if paper_transaction_mode else 'off'}): authority-dispatched pretrade/autonomy -> PAPER/SHADOW -> lifecycle/outcome; live order transport remains disabled")
        # Isolated virtual-only research DB pool (one optional connection).
        # Other VETO tasks compete for the background pool; prospective samples
        # must not be silently starved by unrelated research work. Reuses the
        # existing Railway process and Supavisor, no new service or bot authority.
        if os.getenv("VETO_RESEARCH_FORWARD_ENABLED", "0").strip() == "1":
            forward_dsn,forward_transaction_mode=_transaction_pool_dsn(store.dsn)
            forward_pool=await asyncpg.create_pool(
                forward_dsn,
                min_size=0,
                max_size=1,
                command_timeout=20,
                statement_cache_size=0 if forward_transaction_mode else 100,
                max_inactive_connection_lifetime=15,
            )
            tasks.append(asyncio.create_task(
                research_forward_loop(forward_pool, interval_seconds=60),
                name="research-forward-paper",
            ))
            print("VETO Research Forward PAPER enabled (one bounded private DB pool; no live trading authority)")
        # External RESEARCH-ONLY source capture: one isolated optional
        # DB connection, two public unauthenticated exchange reads per hour.
        # It does NOT use the broker execution channel, register H017 or
        # modify canonical financial market collection.
        if os.getenv("VETO_RESEARCH_H023_CAPTURE_ENABLED", "0").strip() == "1":
            h023_dsn,h023_transaction_mode=_transaction_pool_dsn(store.dsn)
            h023_pool=await asyncpg.create_pool(
                h023_dsn,min_size=0,max_size=1,command_timeout=20,
                statement_cache_size=0 if h023_transaction_mode else 100,
                max_inactive_connection_lifetime=15,
            )
            tasks.append(asyncio.create_task(
                research_h023_capture_loop(h023_pool,interval_seconds=60),
                name="research-h023-prospective-source",
            ))
            print("VETO H023 external prospective source capture enabled: public hourly BTC candles only; no orders; no historical catchup")
        if os.getenv("VETO_RESEARCH_H024_QUOTE_ENABLED", "0").strip() == "1":
            # Strictly post-event public book witness, not live trading or a
            # synchronous dependency of admission/safety inference.
            h024_dsn,h024_transaction_mode=_transaction_pool_dsn(store.dsn)
            h024_pool=await asyncpg.create_pool(
                h024_dsn,min_size=0,max_size=1,command_timeout=20,
                statement_cache_size=0 if h024_transaction_mode else 100,
                max_inactive_connection_lifetime=15,
            )
            tasks.append(asyncio.create_task(
                research_h024_quote_capture_loop(h024_pool,interval_seconds=20),
                name="research-h024-post-event-L2-witness",
            ))
            print("VETO H024 PUBLIC L2 quote witness enabled: future H021 only; no historical backfill, no order or fee authority")
        if config.personal_edge_enabled:
            tasks.append(asyncio.create_task(personal_edge_learning_loop(store.background_pool,interval_seconds=900)))
            print("VETO Personal Edge learning enabled; admission enforcement remains explicit and separate")
        if config.fund_intelligence_enabled:
            tasks.append(asyncio.create_task(fund_intelligence_loop(store.background_pool,interval_seconds=60)))
            print("VETO Fund Intelligence enabled; trade preflight enforcement remains explicit and separate")
        if config.execution_learning_enabled:
            tasks.append(asyncio.create_task(execution_learning_loop(store.background_pool,interval_seconds=900)))
            print("VETO Execution Learning enabled; learned venue costs remain shadow-only")
        if config.decision_trace_enabled:
            tasks.append(asyncio.create_task(decision_trace_loop(store.background_pool,interval_seconds=60)))
            print("VETO Decision-to-Execution closed-loop trace enabled")
        if config.decision_quality_enabled:
            tasks.append(asyncio.create_task(decision_quality_loop(research_pool,interval_seconds=3600,startup_delay_seconds=600)))
            print("VETO Institutional Decision Quality scorecard enabled; score remains sample-gated")
        if config.model_passport_enabled:
            for passport_model in PASSPORT_MODELS:
                tasks.append(asyncio.create_task(
                    model_passport_loop(
                        store.background_pool,
                        model_version=passport_model,
                        interval_seconds=1800,
                    )
                ))
            print(
                "VETO Institutional Model Passport enabled for "
                + ",".join(PASSPORT_MODELS)
                + "; passports have no promotion authority"
            )
        if config.due_diligence_enabled:
            tasks.append(asyncio.create_task(due_diligence_loop(store.background_pool,model_version=CHAMPION.version,interval_seconds=1800)))
            print("VETO Institutional Due-Diligence Room enabled; evidence gaps remain explicit")
        if config.institutional_pilot_enabled:
            tasks.append(asyncio.create_task(institutional_pilot_loop(store.background_pool,interval_seconds=30)))
            tasks.append(asyncio.create_task(pilot_outcome_loop(store.background_pool,interval_seconds=900)))
            print("VETO Institutional Pilot enabled; paper-only snapshots and attributed outcome reports active")
        if config.pilot_conversion_enabled:
            if not config.institutional_pilot_enabled:
                print("VETO Pilot Conversion disabled at runtime: institutional pilot must be enabled")
            else:
                tasks.append(asyncio.create_task(pilot_conversion_loop(store.background_pool,interval_seconds=1800)))
                print("VETO Pilot Conversion enabled; recommendations are evidence-gated and require human commercial review")
        if config.enterprise_contract_enabled:
            if not config.pilot_conversion_enabled:
                print("VETO Enterprise Contract disabled at runtime: pilot conversion must be enabled")
            else:
                tasks.append(asyncio.create_task(enterprise_contract_loop(store.background_pool,interval_seconds=1800)))
                print("VETO Enterprise Contract enabled; drafts and entitlements remain signature/security/data-rights gated")
        if config.sla_observability_enabled:
            if not config.enterprise_contract_enabled:
                print("VETO SLA Observability disabled at runtime: enterprise contract layer must be enabled")
            else:
                tasks.append(asyncio.create_task(sla_sampling_loop(store.background_pool,interval_seconds=60)))
                tasks.append(asyncio.create_task(sla_observability_loop(store.background_pool,interval_seconds=300)))
                print("VETO SLA Observability enabled; observed metrics remain separate from contractual targets")
        if config.renewal_intelligence_enabled:
            if not (config.enterprise_contract_enabled and config.sla_observability_enabled):
                print("VETO Renewal Intelligence disabled at runtime: enterprise contract and SLA observability must be enabled")
            else:
                tasks.append(asyncio.create_task(renewal_intelligence_loop(store.background_pool,interval_seconds=3600)))
                print("VETO Renewal Intelligence enabled; recommendations never auto-renew, reprice or expand entitlements")
        if config.customer_health_enabled:
            if not config.renewal_intelligence_enabled:
                print("VETO Customer Health disabled at runtime: renewal intelligence must be enabled")
            else:
                tasks.append(asyncio.create_task(customer_health_loop(store.background_pool,interval_seconds=1800)))
                print("VETO Enterprise Customer Health enabled; health scores are operator-prioritization only")
        if config.auxiliary_stream_venues and effective_raw_store_mode == "clickhouse":
            auxiliary=AuxiliaryMarketCollector(symbols=config.symbols,providers=config.auxiliary_stream_venues,sink=raw_sink,incident_handler=lambda provider,severity,detail: auxiliary_incident_handler(store,provider,severity,detail)); tasks.append(asyncio.create_task(auxiliary.run()))
        elif config.auxiliary_stream_venues:
            print("VETO auxiliary raw streams disabled: ClickHouse raw-history plane is degraded")
        assert research_pool
        for version in STATIC_MODELS:
            tasks.extend([
                asyncio.create_task(
                    calibration_loop(research_pool,model_version=version,interval_seconds=60),
                    name=f"calibration-{version}",
                ),
                asyncio.create_task(
                    validation_loop(research_pool,model_version=version,interval_seconds=180),
                    name=f"validation-{version}",
                ),
            ])
        state.mark_initialized("primary worker initialized; market freshness checked separately"); await collector.run_bybit()
    finally:
        state.mark_stopping("worker stopping")
        for task in tasks: task.cancel()
        if tasks: await asyncio.gather(*tasks,return_exceptions=True)
        if engine is not None:
            try: await engine.close()
            except Exception as exc: print(f"market-score shutdown error: {exc}")
        if store.background_pool:
            try: await persist_venue_health(store.background_pool,snapshot_venue_health())
            except Exception as exc: print(f"venue-health shutdown persistence error: {exc}")
        if h023_pool is not None:
            try: await h023_pool.close()
            except Exception as exc: print(f"H023 source-pool shutdown error: {exc}")
        if h024_pool is not None:
            try: await h024_pool.close()
            except Exception as exc: print(f"H024 source-pool shutdown error: {exc}")
        if forward_pool is not None:
            try: await forward_pool.close()
            except Exception as exc: print(f"forward-research-pool shutdown error: {exc}")
        if paper_pool is not None:
            try: await paper_pool.close()
            except Exception as exc: print(f"paper-pool shutdown error: {exc}")
        if fio_pool is not None:
            try: await fio_pool.close()
            except Exception as exc: print(f"fio-pool shutdown error: {exc}")
        if research_pool is not None:
            try: await research_pool.close()
            except Exception as exc: print(f"research-pool shutdown error: {exc}")
        if strategy_pool is not None:
            try: await strategy_pool.close()
            except Exception as exc: print(f"strategy-pool shutdown error: {exc}")
        if lease_acquired:
            try: await mark_stopping(store.dsn,wid)
            except Exception as exc: print(f"shutdown-heartbeat error: {exc}")
            try: await release_worker_lease(store.dsn,wid)
            except Exception as exc: print(f"lease-release error: {exc}")
        try: await store.close()
        except Exception: pass
        health_task.cancel(); await asyncio.gather(health_task,return_exceptions=True)

def main(): asyncio.run(run())

if __name__=="__main__": main()
