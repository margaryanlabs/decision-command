from __future__ import annotations

import asyncio
import json
from collections import defaultdict, deque
from datetime import datetime, timedelta, timezone

from .admission import AdmissionContext, AdmissionPolicy, evaluate_trade_admission
from .admission_edge_forecast import (
    ADMISSION_COHORT_SHADOW_VERSION,
    ADMISSION_MODEL_VERSION,
    AdmissionEdgeForecaster,
)
from .admission_replay import classify_regime as classify_replay_regime
from .data_quality import assess_data_quality
from .db import VetoStore
from .external_context import ExternalContextSnapshot
from .features import RollingFeatureState, book_metrics, build_features
from .market_state import MarketDecisionState
from .model_specs import CHALLENGERS, CHAMPION, TacticalSpec
from .models import BookTop, LiquidationEvent, TradeEvent
from .regime import classify_regime, classify_regimes
from .feature_store import version_legacy_features
from .safety import score_market, tactical_action
from .tactical import build_tactical_signal
from .venue_context import VenueContext, consensus_metrics, integrity_filter
from .market_decision import MarketDirectionalDecision, persist_market_directional_decisions


# Keep live scoring concurrent, but reserve enough of the 12-connection
# critical PostgreSQL pool for ingestion checkpoints and current-state writes.
# Eight concurrent score tasks plus a 10-asset order-book checkpoint fan-out
# could starve the ingestion ACK path under database pressure. Four preserves
# parallel scoring while guaranteeing headroom for fresh market persistence.
MAX_CONCURRENT_SCORE_TASKS = 4
# If a scoring coroutine stops completing, its per-symbol worker can occupy
# a global scoring slot indefinitely while fresh orderbooks continue to ACK.
# A bounded attempt permits retries on the next observed book without
# inventing scores, relaxing freshness gates or restarting the market stream.
SCORE_OPERATION_TIMEOUT_SECONDS = 30.0
# Report an occupied per-symbol scoring task with no completed attempt.
# Reporting is deliberately non-invasive: a monitoring probe must not cancel
# market ingestion, force a fresh trading decision, or weaken evidence gates.
SCORE_STALL_REPORT_SECONDS = 90.0
SCORE_STALL_REPEAT_SECONDS = 60.0


class MarketSafetyEngine:
    def __init__(self, store: VetoStore):
        self.store = store
        self.trades: dict[str, deque[TradeEvent]] = defaultdict(lambda: deque(maxlen=5000))
        self.liquidations: dict[str, deque[LiquidationEvent]] = defaultdict(lambda: deque(maxlen=2000))
        self.books: dict[str, BookTop] = {}
        self.venue_context: dict[str, list[VenueContext]] = {}
        self.states: dict[str, RollingFeatureState] = defaultdict(RollingFeatureState.create)
        self.market_states: dict[str, MarketDecisionState] = defaultdict(MarketDecisionState)
        self.last_mid: dict[str, float] = {}
        self.last_oi: dict[str, float] = {}
        self.last_book_depth: dict[str, float] = {}
        self.quote_churn: dict[str, float] = {}
        self.last_emit: dict[str, datetime] = {}
        self._score_locks: dict[str, asyncio.Lock] = defaultdict(asyncio.Lock)
        self._score_slots = asyncio.Semaphore(MAX_CONCURRENT_SCORE_TASKS)
        self._score_tasks: dict[str, asyncio.Task[None]] = {}
        self._score_pending: set[str] = set()
        self._score_progress_at: dict[str, float] = {}
        self._score_phase: dict[str, str] = {}
        self._score_stall_last_report: dict[str, float] = {}
        self._closing = False
        self.last_signal_emit: dict[str, datetime] = {}
        self.last_persisted_market_state: dict[str, str] = {}
        self.last_market_decision_fingerprint: dict[tuple[str, str], str] = {}
        self.last_cohort_shadow_emit: dict[tuple[str, str], datetime] = {}
        self.last_cohort_shadow_fingerprint: dict[tuple[str, str], str] = {}
        self.enrolled_shadow_specs: tuple[TacticalSpec, ...] = ()
        self.research_champion_spec: TacticalSpec = CHAMPION
        self.external_context = ExternalContextSnapshot()
        self.admission_edge_forecaster = AdmissionEdgeForecaster()

    def set_research_champion_spec(self, spec:TacticalSpec):
        self.research_champion_spec=spec

    def set_enrolled_shadow_specs(self, specs: list[TacticalSpec] | tuple[TacticalSpec, ...]):
        clean=[]
        for spec in specs:
            if not spec.version.startswith("shadow-"):
                raise ValueError(f"Dynamic model {spec.version} is not an enrolled shadow version.")
            clean.append(spec)
        self.enrolled_shadow_specs=tuple(clean)

    async def update_venue_context(self, symbol: str, rows: list[VenueContext]):
        if rows: self.venue_context[symbol] = rows

    def update_external_context(self, snapshot: ExternalContextSnapshot):
        self.external_context = snapshot

    async def close(self) -> None:
        """Cancel bounded scoring work before the store is closed."""
        self._closing = True
        self._score_pending.clear()
        tasks = tuple(self._score_tasks.values())
        for task in tasks:
            task.cancel()
        if tasks:
            await asyncio.gather(*tasks, return_exceptions=True)
        self._score_tasks.clear()
        self._score_progress_at.clear()
        self._score_phase.clear()
        self._score_stall_last_report.clear()
        await self.admission_edge_forecaster.close()

    def _schedule_score(self, symbol: str) -> None:
        if self._closing:
            return
        self._score_pending.add(symbol)
        task = self._score_tasks.get(symbol)
        loop_clock = asyncio.get_running_loop().time()
        if task is not None and not task.done():
            last_progress = self._score_progress_at.get(symbol, loop_clock)
            stalled_for = max(0.0, loop_clock - last_progress)
            last_report = self._score_stall_last_report.get(symbol, float("-inf"))
            if (stalled_for >= SCORE_STALL_REPORT_SECONDS
                    and loop_clock - last_report >= SCORE_STALL_REPEAT_SECONDS):
                self._score_stall_last_report[symbol] = loop_clock
                phase = self._score_phase.get(symbol, "UNKNOWN")
                # Source book reception may be healthy even when this task has
                # not completed scoring. Timestamp/phase are purely diagnostic.
                print(
                    f"market-score stalled [{symbol}]: phase={phase} "
                    f"without_progress_seconds={stalled_for:.1f} "
                    f"fresh_book_pending={symbol in self._score_pending}"
                )
            return
        self._score_progress_at[symbol] = loop_clock
        self._score_phase[symbol] = "WAITING_SLOT"
        self._score_stall_last_report.pop(symbol, None)
        self._score_tasks[symbol] = asyncio.create_task(
            self._score_worker(symbol),
            name=f"veto-score-{symbol}",
        )

    async def _score_worker(self, symbol: str) -> None:
        try:
            while not self._closing:
                self._score_pending.discard(symbol)
                self._score_phase[symbol] = "WAITING_SLOT"
                try:
                    async with self._score_slots:
                        self._score_phase[symbol] = "SCORING"
                        # Timeout only active scoring; queueing is observable
                        # but does not lose its FIFO place under DB pressure.
                        async with asyncio.timeout(SCORE_OPERATION_TIMEOUT_SECONDS):
                            await self._maybe_score(symbol)
                except asyncio.CancelledError:
                    raise
                except Exception as exc:
                    print(f"market-score error [{symbol}]: {type(exc).__name__}: {exc}")
                finally:
                    self._score_phase[symbol] = "IDLE"
                    self._score_progress_at[symbol] = asyncio.get_running_loop().time()
                if symbol not in self._score_pending:
                    return
        finally:
            current = asyncio.current_task()
            if self._score_tasks.get(symbol) is current:
                self._score_tasks.pop(symbol, None)
                self._score_progress_at.pop(symbol, None)
                self._score_phase.pop(symbol, None)
                self._score_stall_last_report.pop(symbol, None)
            # Close the narrow race where a fresh book arrives after the worker's
            # final pending check but before the task unregisters itself.
            if not self._closing and symbol in self._score_pending:
                self._schedule_score(symbol)

    async def handle(self, kind: str, payload: object):
        if kind == "trade" and isinstance(payload, TradeEvent):
            self.trades[payload.symbol].append(payload); await self.store.write_trade(payload)
        elif kind == "trades" and isinstance(payload, list):
            events=[event for event in payload if isinstance(event,TradeEvent)]
            for event in events: self.trades[event.symbol].append(event)
            await self.store.write_trades(events)
        elif kind == "liquidation" and isinstance(payload, LiquidationEvent):
            self.liquidations[payload.symbol].append(payload); await self.store.write_liquidation(payload)
        elif kind == "liquidations" and isinstance(payload, list):
            events=[event for event in payload if isinstance(event,LiquidationEvent)]
            for event in events: self.liquidations[event.symbol].append(event)
            await self.store.write_liquidations(events)
        elif kind == "book" and isinstance(payload, BookTop):
            metrics=book_metrics(payload); depth=metrics["bid_depth_usd_10bps"]+metrics["ask_depth_usd_10bps"]
            prior_depth=self.last_book_depth.get(payload.symbol,depth); self.quote_churn[payload.symbol]=0.0 if prior_depth<=0 else abs(depth-prior_depth)/prior_depth
            self.last_book_depth[payload.symbol]=depth; self.books[payload.symbol]=payload
            # Raw persistence/checkpoint is the ingestion ACK boundary. Scoring is
            # deliberately downstream so a slow research/projection query cannot make
            # an already accepted order-book snapshot look like an ingestion failure.
            await self.store.write_book(payload,metrics)
            self._schedule_score(payload.symbol)
        elif kind == "books" and isinstance(payload, list):
            prepared: list[tuple[BookTop, dict[str, float]]] = []
            for book in payload:
                if not isinstance(book, BookTop):
                    continue
                metrics=book_metrics(book); depth=metrics["bid_depth_usd_10bps"]+metrics["ask_depth_usd_10bps"]
                prior_depth=self.last_book_depth.get(book.symbol,depth); self.quote_churn[book.symbol]=0.0 if prior_depth<=0 else abs(depth-prior_depth)/prior_depth
                self.last_book_depth[book.symbol]=depth; self.books[book.symbol]=book
                prepared.append((book,metrics))
            if not prepared:
                return
            # Preserve the same durability-before-scoring contract, but acknowledge
            # the coalesced universe snapshot with one ClickHouse request.
            await self.store.write_books(prepared)
            for book, _ in prepared:
                self._schedule_score(book.symbol)

    async def _maybe_score(self, symbol: str):
        async with self._score_locks[symbol]:
            await self._score_locked(symbol)

    async def _score_locked(self, symbol: str):
        score_clock=asyncio.get_running_loop()
        score_started=score_clock.time()
        projection_elapsed=0.0
        safety_elapsed=0.0
        signal_elapsed=0.0
        now=datetime.now(timezone.utc)
        if (now-self.last_emit.get(symbol,datetime.min.replace(tzinfo=timezone.utc))).total_seconds()<1: return
        book=self.books.get(symbol)
        if not book or not book.mid: return
        cutoff=now-timedelta(seconds=30); recent_trades=[x for x in self.trades[symbol] if x.ts>=cutoff]; recent_liq=[x for x in self.liquidations[symbol] if x.ts>=cutoff]
        context_rows=self.venue_context.get(symbol,[]); healthy_rows,rejected_rows=integrity_filter(context_rows); consensus=consensus_metrics(context_rows); oi_total=consensus["oi_total_usd"]; prior_oi=self.last_oi.get(symbol,oi_total)
        oi_change_pct=0.0 if prior_oi<=0 else (oi_total-prior_oi)/prior_oi*100; prior=self.last_mid.get(symbol,book.mid); return_bps=0.0 if prior<=0 else (book.mid-prior)/prior*10_000
        features=build_features(book,recent_trades,recent_liq,state=self.states[symbol],return_bps=return_bps,oi_change_pct=oi_change_pct,funding_rate=consensus["funding_mean"],venue_dislocation_bps=consensus["venue_dislocation_bps"],quote_churn=self.quote_churn.get(symbol,0.0))
        features["venue_count"]=consensus["venue_count"]; features["raw_venue_count"]=consensus["raw_venue_count"]; features["excluded_venue_count"]=consensus["excluded_venue_count"]; features["feed_integrity_score"]=consensus["feed_integrity_score"]; features["venue_health_score"]=consensus.get("venue_health_score",100.0); features["consensus_mid"]=consensus["consensus_mid"]; features["oi_total_usd"]=oi_total
        features["funding_dispersion_bps"]=consensus.get("funding_dispersion_bps",0.0)
        features["spot_perp_divergence_bps"]=consensus.get("spot_perp_divergence_bps",0.0)
        features["spot_venue_count"]=consensus.get("spot_venue_count",0.0)
        features["derivative_venue_count"]=consensus.get("derivative_venue_count",consensus["venue_count"])

        data_quality=assess_data_quality(book,recent_trades,context_rows,now=now)
        features["data_quality_score"]=data_quality.score
        features["data_quality_status"]=data_quality.status
        features["data_quality_freshness"]=data_quality.freshness_score
        features["time_integrity_score"]=data_quality.time_integrity_score
        features["data_quality_book_sanity"]=data_quality.book_sanity_score
        features["data_quality_depth"]=data_quality.depth_score
        features["data_quality_venue_coverage"]=data_quality.venue_coverage_score
        features["data_quality_consensus"]=data_quality.consensus_score
        features["data_quality_trade_order"]=data_quality.trade_order_score

        ext=self.external_context
        features["macro_impulse_z"]=ext.macro_impulse_z
        features["dollar_impulse_z"]=ext.dollar_impulse_z
        features["real_yield_impulse_z"]=ext.real_yield_impulse_z
        features["financial_conditions_z"]=ext.financial_conditions_z
        features["institutional_positioning_z"]=ext.institutional_positioning_z
        features["flow_impulse_z"]=ext.flow_impulse_z
        features["scheduled_event_risk"]=ext.scheduled_event_risk
        features["geopolitical_event_risk"]=ext.geopolitical_event_risk
        features["event_confidence"]=ext.event_confidence
        features["external_context_coverage"]=ext.evidence_coverage
        features["external_context_sources"]=ext.source_count

        regime=classify_regime(features)
        regime_snapshot=classify_regimes(features,observed_at=now)
        features["regime_primary"]=regime_snapshot.primary
        features["regime_probabilities"]=regime_snapshot.probabilities
        features["regime_confidence"]=regime_snapshot.confidence
        features["regime_model_version"]=regime_snapshot.model_version
        safety=score_market(features)
        if rejected_rows:
            safety.reasons.insert(0,"One or more venue feeds were excluded from robust consensus due to integrity checks.")
            safety.reevaluate_when.insert(0,"Wait for excluded venues to rejoin price/spread consensus before restoring full infrastructure confidence.")
        if data_quality.time_integrity_score < 75:
            safety.reasons.insert(0,f"Time integrity is degraded ({data_quality.time_integrity_score:.0f}/100); exchange clock or transport latency reduces trust.")
            safety.reevaluate_when.insert(0,"Wait for exchange timestamps and transport latency to return to the trusted operating range.")
        if consensus.get("venue_health_score",100.0) < 75:
            safety.reasons.insert(0,f"Venue health memory is degraded ({consensus.get('venue_health_score',0.0):.0f}/100); one or more feeds remain in recovery or quarantine.")
            safety.reevaluate_when.insert(0,"Wait for quarantined or recovering venues to complete their healthy-observation recovery streak.")
        if data_quality.status == "INVALID":
            safety.safety_score=min(safety.safety_score,20.0); safety.verdict="VETO"
            safety.reasons.insert(0,"Market-data quality is INVALID; VETO refuses to treat the microstructure signal as reliable.")
            safety.reevaluate_when.insert(0,"Wait for fresh, sane, multi-venue market data before re-evaluating execution conditions.")
        elif data_quality.status == "DEGRADED":
            safety.safety_score=min(safety.safety_score,54.0)
            if safety.verdict=="CLEAN": safety.verdict="CAUTION"
            safety.reasons.insert(0,"Market-data quality is DEGRADED; confidence is reduced.")
            safety.reevaluate_when.insert(0,"Wait for Data Quality to return to GOOD before relying on tactical directionality.")

        safety_action,safety_confidence=tactical_action(safety,directional_alignment=features.get("order_flow_imbalance",0.0))
        safety_confidence=min(safety_confidence,.95 if data_quality.status=="GOOD" else .49 if data_quality.status=="DEGRADED" else .20)
        specs=[]; seen=set()
        for spec in (self.research_champion_spec,*CHALLENGERS,*self.enrolled_shadow_specs):
            if spec.version not in seen: specs.append(spec); seen.add(spec.version)
        tactical_signals=[build_tactical_signal(features,safety,spec) for spec in specs]
        champion_signal=next((x for x in tactical_signals if x.model_version==self.research_champion_spec.version),tactical_signals[0] if tactical_signals else None)
        market_state=self.market_states[symbol].update(data_status=data_quality.status,safety_verdict=safety.verdict,confidence=champion_signal.confidence if champion_signal else safety_confidence,tactical_action=champion_signal.action if champion_signal else safety_action)
        features["market_decision_state"]=market_state
        source_venues=[row.venue for row in healthy_rows] or [row.venue for row in context_rows] or ["bybit"]
        rejected_venues=[row.venue for row in rejected_rows]
        versioned=version_legacy_features(
            f"{symbol}-USDT:perpetual",
            features,
            observed_at=now,
            source_inputs=tuple(source_venues),
            quality=data_quality.score,
            version="legacy-runtime-v80",
        )
        # Feature/regime history and the Market Safety projection are derived
        # from the same immutable in-memory snapshot and do not depend on one
        # another. Persist them concurrently, but keep the existing fail-closed
        # publication boundary: no trade-admission signal is emitted until all
        # three durable writes have completed successfully.
        projection_started=score_clock.time()
        safety_started=projection_started

        async def persist_projection() -> None:
            await asyncio.gather(
                self.store.write_feature_snapshot(symbol,features,source_venues,"1s"),
                self.store.write_versioned_intelligence(
                    features=versioned,
                    regime=regime_snapshot,
                    source_feature_snapshot=f"{symbol}:{now.isoformat()}",
                ),
            )

        projection_task=asyncio.create_task(
            persist_projection(),
            name=f"veto-projection-{symbol}",
        )
        safety_task=asyncio.create_task(
            self.store.write_safety(symbol,safety,model_version="safety-v0.2"),
            name=f"veto-safety-{symbol}",
        )
        try:
            await asyncio.gather(projection_task,safety_task)
        except BaseException:
            for task in (projection_task,safety_task):
                if not task.done():
                    task.cancel()
            await asyncio.gather(projection_task,safety_task,return_exceptions=True)
            raise
        durable_elapsed=score_clock.time()-projection_started
        projection_elapsed=durable_elapsed
        safety_elapsed=durable_elapsed
        signal_last=self.last_signal_emit.get(symbol,datetime.min.replace(tzinfo=timezone.utc))
        persist_signals=(now-signal_last).total_seconds()>=10 or self.last_persisted_market_state.get(symbol)!=market_state
        if self.store.pool and persist_signals:
            signal_started=score_clock.time()
            self.admission_edge_forecaster.schedule_refresh(self.store.admission_edge_pool or self.store.background_pool)
            trust={"data_quality_score":data_quality.score,"data_quality_status":data_quality.status,"time_integrity_score":data_quality.time_integrity_score,"feed_integrity_score":consensus["feed_integrity_score"],"venue_health_score":consensus.get("venue_health_score",100.0),"excluded_venues":rejected_venues}
            persisted_at=datetime.now(timezone.utc)
            signal_rows: list[tuple[object, ...]] = [
                (
                    symbol,
                    "market_safety",
                    "neutral",
                    safety.safety_score,
                    safety_action,
                    safety_confidence,
                    json.dumps({
                        "verdict":safety.verdict,
                        "market_state":market_state,
                        "reasons":safety.reasons,
                        "reevaluate_when":safety.reevaluate_when,
                        "venues":source_venues,
                        "trust":trust,
                        "regime":regime,
                        "data_quality":{
                            "score":data_quality.score,
                            "status":data_quality.status,
                            "reasons":data_quality.reasons,
                            "execution_gate":data_quality.execution_gate,
                        },
                        "external_context":{
                            "coverage":ext.evidence_coverage,
                            "sources":ext.sources,
                            "missing":ext.missing_categories,
                            "stale":ext.stale_categories,
                        },
                    }),
                    persisted_at+timedelta(seconds=15),
                    "safety-v0.2",
                )
            ]
            for tactical in tactical_signals:
                direction="long" if tactical.bias=="LONG_LEAN" else "short" if tactical.bias=="SHORT_LEAN" else "neutral"
                signal_rows.append((
                    symbol,
                    "tactical_shadow",
                    direction,
                    tactical.setup_quality,
                    tactical.action,
                    tactical.confidence,
                    json.dumps({
                        "environment":tactical.environment,
                        "market_state":market_state,
                        "regime":regime,
                        "bias":tactical.bias,
                        "evidence":tactical.evidence,
                        "invalidation":tactical.invalidation,
                        "features":{
                            "order_flow_imbalance":features.get("order_flow_imbalance"),
                            "microprice_edge_bps":features.get("microprice_edge_bps"),
                            "depth_imbalance":features.get("depth_imbalance"),
                            "cvd_price_divergence":features.get("cvd_price_divergence"),
                            "venue_dislocation_bps":features.get("venue_dislocation_bps"),
                            "funding_z":features.get("funding_z"),
                            "oi_shock_z":features.get("oi_shock_z"),
                            "liquidity_vacuum_z":features.get("liquidity_vacuum_z"),
                            "quote_churn_z":features.get("quote_churn_z"),
                            "volatility_shock_z":features.get("volatility_shock_z"),
                            "data_quality_score":features.get("data_quality_score"),
                            "time_integrity_score":features.get("time_integrity_score"),
                            "feed_integrity_score":features.get("feed_integrity_score"),
                            "venue_health_score":features.get("venue_health_score"),
                        },
                        "trust":trust,
                        "venues":source_venues,
                        "research_champion":tactical.model_version==self.research_champion_spec.version,
                    }),
                    persisted_at+timedelta(minutes=30),
                    tactical.model_version,
                ))

            # Evaluate both sides in memory before acquiring a scarce critical DB
            # connection. Every WAIT/VETO retains fresh evidence and a review reason.
            # Canonical public decisions are semantic state changes, not a new
            # record for every score tick. They keep the actual reference price
            # but deliberately have no invented stop, target, size or execution
            # authority.
            canonical_candidates: list[MarketDirectionalDecision] = []
            directional_hypotheses: list[tuple[MarketDirectionalDecision, dict[str, object]]] = []
            public_admission_policy = AdmissionPolicy(require_portfolio_context=False)
            for admission_direction in ("LONG", "SHORT"):
                spread_bps=max(0.0,float(features.get("spread_bps") or 0.0))
                structural_edge=float(features.get("microprice_edge_bps") or 0.0)
                admission_context=AdmissionContext(
                    data_quality=data_quality.status,
                    data_quality_score=data_quality.score,
                    venue_health_score=float(consensus.get("venue_health_score",100.0)),
                    time_integrity_score=data_quality.time_integrity_score,
                    spread_bps=spread_bps,
                    expected_slippage_bps=max(0.35,spread_bps*0.35),
                    venue_dislocation_bps=float(features.get("venue_dislocation_bps") or 0.0),
                    liquidity_vacuum_z=float(features.get("liquidity_vacuum_z") or 0.0),
                    volatility_shock_z=float(features.get("volatility_shock_z") or 0.0),
                    order_flow_imbalance=float(features.get("order_flow_imbalance") or 0.0),
                    microprice_edge_bps=structural_edge,
                    depth_imbalance=float(features.get("depth_imbalance") or 0.0),
                    liquidation_skew=float(features.get("liquidation_skew") or 0.0),
                    funding_z=float(features.get("funding_z") or 0.0),
                    oi_shock_z=float(features.get("oi_shock_z") or 0.0),
                    macro_impulse_z=ext.macro_impulse_z,
                    dollar_impulse_z=ext.dollar_impulse_z,
                    real_yield_impulse_z=ext.real_yield_impulse_z,
                    financial_conditions_z=ext.financial_conditions_z,
                    institutional_positioning_z=ext.institutional_positioning_z,
                    flow_impulse_z=ext.flow_impulse_z,
                    scheduled_event_risk=ext.scheduled_event_risk,
                    geopolitical_event_risk=ext.geopolitical_event_risk,
                    event_confidence=ext.event_confidence,
                    portfolio_observed=False,
                    # Probe with observed economics present so directional factor
                    # scores remain comparable to the historical factor buckets.
                    # The real forecast is injected from matured outcomes below.
                    forecast_edge_bps=0.0,
                    model_confidence=champion_signal.confidence if champion_signal else 0.0,
                    calibration_error=max(0.08,1.0-champion_signal.confidence) if champion_signal else 1.0,
                    evidence_age_seconds=max(0.0,(now-book.ts).total_seconds()),
                )
                probe=evaluate_trade_admission(
                    admission_context,
                    admission_direction,
                    public_admission_policy,
                )
                replay_regime=classify_replay_regime(admission_context)
                edge_forecast=self.admission_edge_forecaster.lookup(
                    symbol=symbol,
                    regime=replay_regime,
                    direction=admission_direction,
                    factors=probe.factors,
                )
                admission_context.forecast_edge_bps=(
                    edge_forecast.market_edge_bps if edge_forecast.available else None
                )
                admission=evaluate_trade_admission(
                    admission_context,
                    admission_direction,
                    public_admission_policy,
                )
                candidate_decision=admission.decision

                cohort_forecast=self.admission_edge_forecaster.lookup_cohort(
                    symbol=symbol,
                    regime=replay_regime,
                    direction=admission_direction,
                    factors=probe.factors,
                )
                if cohort_forecast.available:
                    primary_forecast_edge=admission_context.forecast_edge_bps
                    admission_context.forecast_edge_bps=cohort_forecast.market_edge_bps
                    cohort_admission=evaluate_trade_admission(
                        admission_context,
                        admission_direction,
                        public_admission_policy,
                    )
                    admission_context.forecast_edge_bps=primary_forecast_edge

                    cohort_key=(symbol,admission_direction)
                    cohort_fingerprint="|".join((
                        cohort_admission.decision,
                        replay_regime,
                        str(cohort_forecast.crowding_bucket),
                        str(cohort_forecast.positioning_bucket),
                        str(cohort_forecast.sample_size),
                        f"{cohort_forecast.directional_edge_bps or 0.0:.3f}",
                        f"{cohort_admission.required_edge_bps or 0.0:.3f}",
                    ))
                    last_shadow_at=self.last_cohort_shadow_emit.get(cohort_key)
                    shadow_due=(
                        last_shadow_at is None
                        or (now-last_shadow_at).total_seconds() >= 60
                        or self.last_cohort_shadow_fingerprint.get(cohort_key) != cohort_fingerprint
                    )
                    if shadow_due:
                        signal_rows.append((
                            symbol,
                            "tactical_shadow",
                            admission_direction.lower(),
                            cohort_admission.score,
                            cohort_admission.decision,
                            cohort_admission.confidence,
                            json.dumps({
                                "research_only": True,
                                "grants_execution_authority": False,
                                "grants_model_promotion_authority": False,
                                "same_policy_as_primary": True,
                                "primary_model_version": ADMISSION_MODEL_VERSION,
                                "primary_decision": admission.decision,
                                "regime": replay_regime,
                                "canonical_regime": regime_snapshot.primary,
                                "cohort_edge_forecast": cohort_forecast.to_dict(),
                                "required_edge_bps": cohort_admission.required_edge_bps,
                                "net_edge_bps": cohort_admission.net_edge_bps,
                                "coverage": cohort_admission.evidence_coverage,
                                "hard_vetoes": cohort_admission.hard_vetoes,
                                "review_reasons": cohort_admission.review_reasons,
                                "factors": cohort_admission.factors,
                                "features": {
                                    "order_flow_imbalance": features.get("order_flow_imbalance"),
                                    "microprice_edge_bps": features.get("microprice_edge_bps"),
                                    "depth_imbalance": features.get("depth_imbalance"),
                                    "cvd_price_divergence": features.get("cvd_price_divergence"),
                                    "venue_dislocation_bps": features.get("venue_dislocation_bps"),
                                    "funding_z": features.get("funding_z"),
                                    "oi_shock_z": features.get("oi_shock_z"),
                                    "liquidity_vacuum_z": features.get("liquidity_vacuum_z"),
                                    "quote_churn_z": features.get("quote_churn_z"),
                                    "volatility_shock_z": features.get("volatility_shock_z"),
                                },
                                "observed_at": persisted_at.isoformat(),
                            }),
                            persisted_at+timedelta(minutes=5),
                            ADMISSION_COHORT_SHADOW_VERSION,
                        ))
                        self.last_cohort_shadow_emit[cohort_key]=now
                        self.last_cohort_shadow_fingerprint[cohort_key]=cohort_fingerprint
                # The public engine owns a market-level admission decision only.
                # Missing private portfolio context must never rewrite a valid
                # market ENTER into WAIT. Portfolio, sizing and execution remain
                # separately fail-closed below and still have no public/live
                # execution authority.
                estimated_cost_bps=spread_bps/2+max(0.35,spread_bps*0.35)
                admission_evidence = {
                    "candidate_decision": candidate_decision,
                    "candidate_direction": admission_direction.lower(),
                    "regime": replay_regime,
                    "canonical_regime": regime_snapshot.primary,
                    "feature_schema_version": "feature-store-v1",
                    "regime_model_version": "regime-prob-v1",
                    "source_feature_snapshot": f"{symbol}:{now.isoformat()}",
                    "estimated_cost_bps": estimated_cost_bps,
                    "edge_forecast": edge_forecast.to_dict(),
                    "net_edge_bps": admission.net_edge_bps,
                    "required_edge_bps": admission.required_edge_bps,
                    "coverage": admission.evidence_coverage,
                    "hard_vetoes": admission.hard_vetoes,
                    "review_reasons": admission.review_reasons,
                    "factors": admission.factors,
                    "reevaluate_when": admission.reevaluate_when,
                    "external_context": {
                        "coverage": ext.evidence_coverage,
                        "source_count": ext.source_count,
                        "missing": ext.missing_categories,
                        "stale": ext.stale_categories,
                    },
                }
                signal_rows.append((
                    symbol,
                    "trade_admission",
                    admission_direction.lower(),
                    admission.score,
                    admission.decision,
                    admission.confidence,
                    json.dumps(admission_evidence),
                    persisted_at+timedelta(seconds=15),
                    ADMISSION_MODEL_VERSION,
                ))
                canonical = MarketDirectionalDecision(
                    instrument_id=symbol,
                    direction=admission_direction,
                    public_decision=admission.decision,
                    candidate_decision=candidate_decision,
                    reference_price=book.mid,
                    confidence=admission.confidence * 100.0,
                    valid_until=persisted_at + timedelta(seconds=15),
                    model_version=ADMISSION_MODEL_VERSION,
                    feature_schema_version="feature-store-v1",
                    market_type="perpetual",
                    market_state=market_state,
                    regime=regime_snapshot.primary,
                    regime_probabilities=regime_snapshot.probabilities,
                    market_safety={
                        "score": safety.safety_score,
                        "verdict": safety.verdict,
                        "reasons": safety.reasons,
                        "reevaluate_when": safety.reevaluate_when,
                    },
                    data_quality={
                        "score": data_quality.score,
                        "status": data_quality.status,
                        "time_integrity_score": data_quality.time_integrity_score,
                        "feed_integrity_score": consensus["feed_integrity_score"],
                        "venue_health_score": consensus.get("venue_health_score", 100.0),
                    },
                    event_risk={
                        "scheduled_event_risk": ext.scheduled_event_risk,
                        "geopolitical_event_risk": ext.geopolitical_event_risk,
                        "event_confidence": ext.event_confidence,
                    },
                    execution_analysis={
                        "executionable": False,
                        "authority": "MARKET_DECISION_ONLY",
                        "next_gate": "PRIVATE_PORTFOLIO_PREFLIGHT",
                        "reason": "PRIVATE_PORTFOLIO_CONTEXT_REQUIRED",
                        "estimated_cost_bps": estimated_cost_bps,
                        "spread_bps": spread_bps,
                        "expected_slippage_bps": max(0.35, spread_bps * 0.35),
                    },
                    evidence=[
                        {
                            "source": "trade_admission",
                            "observed_at": persisted_at.isoformat(),
                            "details": admission_evidence,
                        }
                    ],
                    counter_evidence=list(admission.review_reasons),
                    risks=list(admission.hard_vetoes),
                    expected_value={
                        "gross_edge_bps": edge_forecast.market_edge_bps,
                        "directional_edge_bps": edge_forecast.directional_edge_bps,
                        "net_edge_bps": admission.net_edge_bps,
                        "required_edge_bps": admission.required_edge_bps,
                        "estimated_cost_bps": estimated_cost_bps,
                        "edge_forecast_methodology": edge_forecast.methodology_version,
                        "edge_forecast_sample_size": edge_forecast.sample_size,
                    },
                    portfolio_context={
                        "scope": "PUBLIC_MARKET",
                        "observed": False,
                        "reason": "PRIVATE_PORTFOLIO_CONTEXT_REQUIRED",
                    },
                    raw_lineage_references=tuple(
                        f"venue:{venue}" for venue in source_venues
                    ) + (
                        f"clickhouse:feature_snapshots:{symbol}:{now.isoformat()}",
                    ),
                    feature_snapshot_reference=f"{symbol}:{now.isoformat()}",
                    source_timestamps={
                        "decision_at": persisted_at.isoformat(),
                        "book_event_at": book.ts.isoformat(),
                        "feature_event_at": now.isoformat(),
                    },
                )
                directional_hypotheses.append((canonical, admission_evidence))

            # The public ledger records exactly one selected action per asset/time.
            # LONG/SHORT are retained as independently evaluated hypotheses in
            # immutable evidence and later as counterfactual alternatives, never
            # as two competing real decisions when VETO selected WAIT or VETO.
            if directional_hypotheses:
                reference, _ = max(
                    directional_hypotheses,
                    key=lambda item: (
                        abs(float(item[0].expected_value.get("net_edge_bps") or 0.0)),
                        item[0].confidence,
                    ),
                )
                public_actions={candidate.public_decision for candidate, _ in directional_hypotheses}
                public_decision=(
                    "VETO" if public_actions == {"VETO"}
                    else "DECISION_UNAVAILABLE" if public_actions == {"DECISION_UNAVAILABLE"}
                    else "WAIT"
                )
                hypothesis_summary=tuple(
                    {
                        "direction": candidate.direction,
                        "public_decision": candidate.public_decision,
                        "candidate_decision": candidate.candidate_decision,
                        "confidence": candidate.confidence,
                        "net_edge_bps": candidate.expected_value.get("net_edge_bps"),
                        "required_edge_bps": candidate.expected_value.get("required_edge_bps"),
                        "hard_vetoes": candidate.risks,
                    }
                    for candidate, _ in directional_hypotheses
                )
                canonical=MarketDirectionalDecision(
                    instrument_id=reference.instrument_id,
                    direction="NEUTRAL",
                    public_decision=public_decision,
                    candidate_decision=reference.candidate_decision,
                    reference_price=reference.reference_price,
                    confidence=max(candidate.confidence for candidate, _ in directional_hypotheses),
                    valid_until=reference.valid_until,
                    model_version=reference.model_version,
                    feature_schema_version=reference.feature_schema_version,
                    market_type=reference.market_type,
                    market_state=reference.market_state,
                    regime=reference.regime,
                    regime_probabilities=reference.regime_probabilities,
                    market_safety=reference.market_safety,
                    data_quality=reference.data_quality,
                    event_risk=reference.event_risk,
                    execution_analysis=reference.execution_analysis,
                    evidence=reference.evidence+[{
                        "source":"trade_admission_alternatives",
                        "observed_at":persisted_at.isoformat(),
                        "details":{"hypotheses":hypothesis_summary},
                    }],
                    counter_evidence=sorted({
                        reason
                        for candidate, _ in directional_hypotheses
                        for reason in candidate.counter_evidence
                    }),
                    risks=sorted({
                        risk
                        for candidate, _ in directional_hypotheses
                        for risk in candidate.risks
                    }),
                    expected_value={
                        **reference.expected_value,
                        "reference_direction":reference.direction,
                        "directional_hypotheses":hypothesis_summary,
                    },
                    portfolio_context=reference.portfolio_context,
                    raw_lineage_references=reference.raw_lineage_references,
                    feature_snapshot_reference=reference.feature_snapshot_reference,
                    source_timestamps=reference.source_timestamps,
                    directional_hypotheses=hypothesis_summary,
                    multimodel_evidence_references=reference.multimodel_evidence_references,
                )
                key=(canonical.instrument_id,canonical.direction)
                if self.last_market_decision_fingerprint.get(key) != canonical.fingerprint:
                    canonical_candidates.append(canonical)

            async with self.store.pool.acquire() as conn, conn.transaction():
                await conn.executemany(
                    """insert into veto.signal_observations(
                         symbol,signal_type,direction,score,action,confidence,
                         evidence,expires_at,model_version)
                       values($1,$2,$3,$4,$5,$6,$7::jsonb,$8,$9)""",
                    signal_rows,
                )
                await persist_market_directional_decisions(
                    conn,
                    canonical_candidates,
                    created_at=persisted_at,
                )
            for canonical in canonical_candidates:
                self.last_market_decision_fingerprint[
                    (canonical.instrument_id, canonical.direction)
                ] = canonical.fingerprint
            self.last_signal_emit[symbol]=now
            self.last_persisted_market_state[symbol]=market_state
            signal_elapsed=score_clock.time()-signal_started
        self.last_mid[symbol]=book.mid
        if oi_total>0: self.last_oi[symbol]=oi_total
        self.last_emit[symbol]=now
        total_elapsed=score_clock.time()-score_started
        if total_elapsed >= 3.0:
            print(
                f"market-score latency [{symbol}]: "
                f"durable={projection_elapsed:.3f}s "
                f"signals={signal_elapsed:.3f}s "
                f"total={total_elapsed:.3f}s"
            )