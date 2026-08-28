from __future__ import annotations

import os
from dataclasses import dataclass


@dataclass(frozen=True, slots=True)
class WorkerConfig:
    db_url: str
    symbols: tuple[str, ...]
    health_host: str
    health_port: int
    lease_wait_seconds: int
    raw_store_mode: str
    clickhouse_url: str
    clickhouse_database: str
    clickhouse_username: str
    clickhouse_password: str
    auxiliary_stream_venues: tuple[str, ...]
    fio_enabled: bool
    personal_edge_enabled: bool
    fund_intelligence_enabled: bool
    execution_learning_enabled: bool
    decision_trace_enabled: bool
    decision_quality_enabled: bool
    model_passport_enabled: bool
    due_diligence_enabled: bool
    institutional_pilot_enabled: bool
    pilot_conversion_enabled: bool
    enterprise_contract_enabled: bool
    sla_observability_enabled: bool
    renewal_intelligence_enabled: bool
    customer_health_enabled: bool
    remediation_recommendations_enabled: bool
    remediation_effectiveness_enabled: bool
    remediation_policy_challenger_enabled: bool
    remediation_experiments_enabled: bool
    post_promotion_probation_enabled: bool
    strategy_lab_enabled: bool
    bot_autonomy_enabled: bool


def _env_bool(name: str, default: bool = False) -> bool:
    raw = os.getenv(name)
    if raw is None or raw.strip() == "":
        return default
    value = raw.strip().lower()
    if value in {"1", "true", "yes", "on"}:
        return True
    if value in {"0", "false", "no", "off"}:
        return False
    raise RuntimeError(f"{name} must be a boolean value")


def load_config() -> WorkerConfig:
    db_url=(os.getenv("VETO_DB_URL") or "").strip()
    if not db_url:
        raise RuntimeError("VETO_DB_URL is required.")
    if not db_url.startswith(("postgresql://","postgres://")):
        raise RuntimeError("VETO_DB_URL must be a PostgreSQL DSN.")
    raw_symbols=os.getenv("VETO_SYMBOLS","BTC,ETH,SOL")
    symbols=tuple(dict.fromkeys(s.strip().upper() for s in raw_symbols.split(",") if s.strip()))
    if not symbols: raise RuntimeError("VETO_SYMBOLS must contain at least one symbol.")
    if len(symbols)>20: raise RuntimeError("VETO_SYMBOLS is capped at 20 symbols per worker.")
    if any(not s.replace("-","").isalnum() for s in symbols): raise RuntimeError("VETO_SYMBOLS contains an invalid symbol.")
    health_host=(os.getenv("VETO_HEALTH_HOST") or "0.0.0.0").strip()
    try:
        health_port=int(os.getenv("VETO_HEALTH_PORT","8080")); lease_wait_seconds=int(os.getenv("VETO_LEASE_WAIT_SECONDS","120"))
    except ValueError as exc: raise RuntimeError("VETO health/lease timing values must be integers.") from exc
    if not 1024 <= health_port <= 65535: raise RuntimeError("VETO_HEALTH_PORT must be between 1024 and 65535.")
    if not 0 <= lease_wait_seconds <= 600: raise RuntimeError("VETO_LEASE_WAIT_SECONDS must be between 0 and 600.")
    raw_store_mode=(os.getenv("VETO_RAW_STORE_MODE") or "none").strip().lower()
    if raw_store_mode not in {"none","clickhouse"}: raise RuntimeError("VETO_RAW_STORE_MODE must be 'none' or 'clickhouse'.")
    clickhouse_url=(os.getenv("VETO_CLICKHOUSE_URL") or "").strip(); clickhouse_database=(os.getenv("VETO_CLICKHOUSE_DATABASE") or "default").strip(); clickhouse_username=(os.getenv("VETO_CLICKHOUSE_USERNAME") or "default").strip(); clickhouse_password=os.getenv("VETO_CLICKHOUSE_PASSWORD") or ""
    if raw_store_mode=="clickhouse" and not clickhouse_url: raise RuntimeError("VETO_CLICKHOUSE_URL is required when raw store mode is clickhouse.")
    raw_aux=(os.getenv("VETO_AUX_STREAM_VENUES") or "").strip(); auxiliary_stream_venues=tuple(dict.fromkeys(value.strip().lower() for value in raw_aux.split(",") if value.strip()))
    allowed_aux={"binance","okx","coinbase","deribit","hyperliquid"}; unknown_aux=set(auxiliary_stream_venues)-allowed_aux
    if unknown_aux: raise RuntimeError(f"Unknown VETO_AUX_STREAM_VENUES: {', '.join(sorted(unknown_aux))}")
    if auxiliary_stream_venues and raw_store_mode!="clickhouse": raise RuntimeError("Auxiliary streams require VETO_RAW_STORE_MODE=clickhouse to preserve raw observations.")
    return WorkerConfig(
        db_url=db_url,symbols=symbols,health_host=health_host,health_port=health_port,lease_wait_seconds=lease_wait_seconds,
        raw_store_mode=raw_store_mode,clickhouse_url=clickhouse_url,clickhouse_database=clickhouse_database,clickhouse_username=clickhouse_username,clickhouse_password=clickhouse_password,
        auxiliary_stream_venues=auxiliary_stream_venues,
        fio_enabled=_env_bool("VETO_FIO_ENABLED",False),personal_edge_enabled=_env_bool("VETO_PERSONAL_EDGE_ENABLED",False),fund_intelligence_enabled=_env_bool("VETO_FUND_INTELLIGENCE_ENABLED",False),
        execution_learning_enabled=_env_bool("VETO_EXECUTION_LEARNING_ENABLED",False),decision_trace_enabled=_env_bool("VETO_DECISION_TRACE_ENABLED",False),decision_quality_enabled=_env_bool("VETO_DECISION_QUALITY_ENABLED",False),
        model_passport_enabled=_env_bool("VETO_MODEL_PASSPORT_ENABLED",False),due_diligence_enabled=_env_bool("VETO_DUE_DILIGENCE_ENABLED",False),institutional_pilot_enabled=_env_bool("VETO_INSTITUTIONAL_PILOT_ENABLED",False),
        pilot_conversion_enabled=_env_bool("VETO_PILOT_CONVERSION_ENABLED",False),enterprise_contract_enabled=_env_bool("VETO_ENTERPRISE_CONTRACT_ENABLED",False),sla_observability_enabled=_env_bool("VETO_SLA_OBSERVABILITY_ENABLED",False),
        renewal_intelligence_enabled=_env_bool("VETO_RENEWAL_INTELLIGENCE_ENABLED",False),customer_health_enabled=_env_bool("VETO_CUSTOMER_HEALTH_ENABLED",False),remediation_recommendations_enabled=_env_bool("VETO_REMEDIATION_RECOMMENDATIONS_ENABLED",False),
        remediation_effectiveness_enabled=_env_bool("VETO_REMEDIATION_EFFECTIVENESS_ENABLED",False),remediation_policy_challenger_enabled=_env_bool("VETO_REMEDIATION_POLICY_CHALLENGER_ENABLED",False),
        remediation_experiments_enabled=_env_bool("VETO_REMEDIATION_EXPERIMENTS_ENABLED",False),post_promotion_probation_enabled=_env_bool("VETO_POST_PROMOTION_PROBATION_ENABLED",False),
        strategy_lab_enabled=_env_bool("VETO_STRATEGY_LAB_ENABLED",False),
        bot_autonomy_enabled=_env_bool("VETO_BOT_AUTONOMY_ENABLED",False),
    )
