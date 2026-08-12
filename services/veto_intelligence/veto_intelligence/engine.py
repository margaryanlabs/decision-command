from __future__ import annotations

import json
from collections import defaultdict, deque
from datetime import datetime, timedelta, timezone

from .data_quality import assess_data_quality
from .db import VetoStore
from .features import RollingFeatureState, book_metrics, build_features
from .market_state import MarketDecisionState
from .model_specs import CHALLENGERS, CHAMPION, TacticalSpec
from .models import BookTop, LiquidationEvent, TradeEvent
from .regime import classify_regime
from .safety import score_market, tactical_action
from .tactical import build_tactical_signal
from .venue_context import VenueContext, consensus_metrics, integrity_filter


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
        self.enrolled_shadow_specs: tuple[TacticalSpec, ...] = ()
        self.research_champion_spec: TacticalSpec = CHAMPION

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
            self.last_book_depth[payload.symbol]=depth; self.books[payload.symbol]=payload; await self.store.write_book(payload,metrics); await self._maybe_score(payload.symbol)

    async def _maybe_score(self, symbol: str):
        now=datetime.now(timezone.utc)
        if (now-self.last_emit.get(symbol,datetime.min.replace(tzinfo=timezone.utc))).total_seconds()<1: return
        book=self.books.get(symbol)
        if not book or not book.mid: return
        cutoff=now-timedelta(seconds=30); recent_trades=[x for x in self.trades[symbol] if x.ts>=cutoff]; recent_liq=[x for x in self.liquidations[symbol] if x.ts>=cutoff]
        context_rows=self.venue_context.get(symbol,[]); healthy_rows,rejected_rows=integrity_filter(context_rows); consensus=consensus_metrics(context_rows); oi_total=consensus["oi_total_usd"]; prior_oi=self.last_oi.get(symbol,oi_total)
        oi_change_pct=0.0 if prior_oi<=0 else (oi_total-prior_oi)/prior_oi*100; prior=self.last_mid.get(symbol,book.mid); return_bps=0.0 if prior<=0 else (book.mid-prior)/prior*10_000
        features=build_features(book,recent_trades,recent_liq,state=self.states[symbol],return_bps=return_bps,oi_change_pct=oi_change_pct,funding_rate=consensus["funding_mean"],venue_dislocation_bps=consensus["venue_dislocation_bps"],quote_churn=self.quote_churn.get(symbol,0.0))
        features["venue_count"]=consensus["venue_count"]; features["raw_venue_count"]=consensus["raw_venue_count"]; features["excluded_venue_count"]=consensus["excluded_venue_count"]; features["feed_integrity_score"]=consensus["feed_integrity_score"]; features["venue_health_score"]=consensus.get("venue_health_score",100.0); features["consensus_mid"]=consensus["consensus_mid"]; features["oi_total_usd"]=oi_total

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

        regime=classify_regime(features); safety=score_market(features)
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
        await self.store.write_feature_snapshot(symbol,features,source_venues,"1s"); await self.store.write_safety(symbol,safety,model_version="safety-v0.2")
        if self.store.pool:
            trust={"data_quality_score":data_quality.score,"data_quality_status":data_quality.status,"time_integrity_score":data_quality.time_integrity_score,"feed_integrity_score":consensus["feed_integrity_score"],"venue_health_score":consensus.get("venue_health_score",100.0),"excluded_venues":rejected_venues}
            async with self.store.pool.acquire() as conn:
                await conn.execute("""insert into veto.signal_observations(symbol,signal_type,direction,score,action,confidence,evidence,expires_at,model_version) values($1,'market_safety','neutral',$2,$3,$4,$5::jsonb,now()+interval '15 seconds','safety-v0.2')""",symbol,safety.safety_score,safety_action,safety_confidence,json.dumps({"verdict":safety.verdict,"market_state":market_state,"reasons":safety.reasons,"venues":source_venues,"trust":trust,"regime":regime,"data_quality":{"score":data_quality.score,"status":data_quality.status,"reasons":data_quality.reasons,"execution_gate":data_quality.execution_gate}}))
                for tactical in tactical_signals:
                    direction="long" if tactical.bias=="LONG_LEAN" else "short" if tactical.bias=="SHORT_LEAN" else "neutral"
                    await conn.execute("""insert into veto.signal_observations(symbol,signal_type,direction,score,action,confidence,evidence,expires_at,model_version) values($1,'tactical_shadow',$2,$3,$4,$5,$6::jsonb,now()+interval '30 minutes',$7)""",symbol,direction,tactical.setup_quality,tactical.action,tactical.confidence,json.dumps({"environment":tactical.environment,"market_state":market_state,"regime":regime,"bias":tactical.bias,"evidence":tactical.evidence,"invalidation":tactical.invalidation,"features":{"order_flow_imbalance":features.get("order_flow_imbalance"),"microprice_edge_bps":features.get("microprice_edge_bps"),"depth_imbalance":features.get("depth_imbalance"),"cvd_price_divergence":features.get("cvd_price_divergence"),"venue_dislocation_bps":features.get("venue_dislocation_bps"),"funding_z":features.get("funding_z"),"oi_shock_z":features.get("oi_shock_z"),"liquidity_vacuum_z":features.get("liquidity_vacuum_z"),"quote_churn_z":features.get("quote_churn_z"),"volatility_shock_z":features.get("volatility_shock_z"),"data_quality_score":features.get("data_quality_score"),"time_integrity_score":features.get("time_integrity_score"),"feed_integrity_score":features.get("feed_integrity_score"),"venue_health_score":features.get("venue_health_score")},"trust":trust,"venues":source_venues,"research_champion":tactical.model_version==self.research_champion_spec.version}),tactical.model_version)
        self.last_mid[symbol]=book.mid
        if oi_total>0: self.last_oi[symbol]=oi_total
        self.last_emit[symbol]=now
