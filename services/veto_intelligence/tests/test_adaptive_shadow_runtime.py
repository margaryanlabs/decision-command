from decimal import Decimal

import pytest

from veto_intelligence.execution import BinanceUsdMAdapter, BybitLinearAdapter, ExecutionCredentials, OkxSwapAdapter
from veto_intelligence.venue_shadow_market import _venue_symbol


def creds():
    return ExecutionCredentials(api_key='x',api_secret='y',testnet=True)


def test_canonical_symbol_mapping():
    assert _venue_symbol(BinanceUsdMAdapter(creds()),'BTC-USDT:perpetual') == 'BTCUSDT'
    assert _venue_symbol(BybitLinearAdapter(creds()),'ETH-USDT:perpetual') == 'ETHUSDT'
    assert _venue_symbol(OkxSwapAdapter(creds()),'BTC-USDT:perpetual') == 'BTC-USDT-SWAP'


def test_spot_canonical_rejected_for_futures_shadow_provider():
    with pytest.raises(ValueError):
        _venue_symbol(BinanceUsdMAdapter(creds()),'BTC-USDT:spot')
