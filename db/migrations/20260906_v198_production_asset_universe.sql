-- V198: canonical production asset universe
-- `veto.instruments` becomes the source of truth for runtime asset selection.
-- Only feeds verified for the current production transport are active here.

insert into veto.instruments (
    canonical_id,
    canonical_asset,
    quote_currency,
    asset_class,
    market_type,
    venue,
    provider_id,
    provider_symbol,
    contract_type,
    metadata_version,
    active,
    metadata
)
values
    ('BTC-USDT:perpetual',  'BTC',  'USDT', 'crypto', 'perpetual', 'bybit', 'bybit', 'BTCUSDT',  'linear', 'v198-universe-v1', true, '{"module_id":"crypto-majors","module_state":"ENGINE_READY","universe_tier":"core"}'::jsonb),
    ('ETH-USDT:perpetual',  'ETH',  'USDT', 'crypto', 'perpetual', 'bybit', 'bybit', 'ETHUSDT',  'linear', 'v198-universe-v1', true, '{"module_id":"crypto-majors","module_state":"ENGINE_READY","universe_tier":"core"}'::jsonb),
    ('SOL-USDT:perpetual',  'SOL',  'USDT', 'crypto', 'perpetual', 'bybit', 'bybit', 'SOLUSDT',  'linear', 'v198-universe-v1', true, '{"module_id":"crypto-majors","module_state":"ENGINE_READY","universe_tier":"core"}'::jsonb),
    ('BNB-USDT:perpetual',  'BNB',  'USDT', 'crypto', 'perpetual', 'bybit', 'bybit', 'BNBUSDT',  'linear', 'v198-universe-v1', true, '{"module_id":"crypto-expansion","module_state":"LIQUIDITY_GATED","universe_tier":"expanded"}'::jsonb),
    ('XRP-USDT:perpetual',  'XRP',  'USDT', 'crypto', 'perpetual', 'bybit', 'bybit', 'XRPUSDT',  'linear', 'v198-universe-v1', true, '{"module_id":"crypto-expansion","module_state":"LIQUIDITY_GATED","universe_tier":"expanded"}'::jsonb),
    ('DOGE-USDT:perpetual', 'DOGE', 'USDT', 'crypto', 'perpetual', 'bybit', 'bybit', 'DOGEUSDT', 'linear', 'v198-universe-v1', true, '{"module_id":"crypto-expansion","module_state":"LIQUIDITY_GATED","universe_tier":"expanded"}'::jsonb),
    ('AVAX-USDT:perpetual', 'AVAX', 'USDT', 'crypto', 'perpetual', 'bybit', 'bybit', 'AVAXUSDT', 'linear', 'v198-universe-v1', true, '{"module_id":"crypto-expansion","module_state":"LIQUIDITY_GATED","universe_tier":"expanded"}'::jsonb),
    ('LINK-USDT:perpetual', 'LINK', 'USDT', 'crypto', 'perpetual', 'bybit', 'bybit', 'LINKUSDT', 'linear', 'v198-universe-v1', true, '{"module_id":"crypto-expansion","module_state":"LIQUIDITY_GATED","universe_tier":"expanded"}'::jsonb),
    ('SUI-USDT:perpetual',  'SUI',  'USDT', 'crypto', 'perpetual', 'bybit', 'bybit', 'SUIUSDT',  'linear', 'v198-universe-v1', true, '{"module_id":"crypto-expansion","module_state":"LIQUIDITY_GATED","universe_tier":"expanded"}'::jsonb),
    ('AAVE-USDT:perpetual', 'AAVE', 'USDT', 'crypto', 'perpetual', 'bybit', 'bybit', 'AAVEUSDT', 'linear', 'v198-universe-v1', true, '{"module_id":"crypto-expansion","module_state":"LIQUIDITY_GATED","universe_tier":"expanded"}'::jsonb)
on conflict (venue, provider_symbol, market_type) do update
set canonical_id = excluded.canonical_id,
    canonical_asset = excluded.canonical_asset,
    quote_currency = excluded.quote_currency,
    asset_class = excluded.asset_class,
    provider_id = excluded.provider_id,
    contract_type = excluded.contract_type,
    metadata_version = excluded.metadata_version,
    active = excluded.active,
    metadata = excluded.metadata,
    updated_at = now();
