from core_clock_adapter import check_core_clocks

T = 1796299200000
SCOPE = dict(instrumentId='BTCUSDT', venue='binance', marketType='perpetual', quoteCurrency='USDT', contractSpecId='linear-v1')
CTX = dict(**SCOPE, actorKey='fixture', sessionEpoch='epoch', strategyVersion='HELIX_RESEARCH_V1')
ROW = dict(scope=SCOPE, evidenceId='a'*64, contentSha256='b'*64, sourceId='fixture', recordId='r1', revision='v1', observedAt=T-1000, publishedAt=T-900, acquiredAt=T-800, admittedAt=T)

def test():
    good = check_core_clocks(CTX, [ROW], T)
    assert good['status'] == 'CORE_CLOCKS_CHECKED'
    assert good['authenticated'] is False
    assert good['tradeAuthorized'] is False
    assert good['records'][0]['admittedAt'] == T
    assert check_core_clocks(CTX, [dict(ROW, admittedAt=T+1)], T)['status'] == 'WAIT'
    assert check_core_clocks(CTX, [dict(ROW, publishedAt=None)], T)['reason'] == 'SOURCE_PUBLICATION_UNVERIFIED'
    assert check_core_clocks(CTX, [dict(ROW, publishedAt=T-1100)], T)['status'] == 'WAIT'
    assert check_core_clocks(CTX, [dict(ROW, acquiredAt=T-950)], T)['status'] == 'WAIT'
    assert check_core_clocks(CTX, [ROW, ROW], T)['reason'] == 'RECORD_ID_MISMATCH'
    assert check_core_clocks(CTX, [ROW, dict(ROW, evidenceId='c'*64)], T)['reason'] == 'RECORD_ID_MISMATCH'
    assert check_core_clocks(CTX, [dict(ROW, scope=dict(SCOPE, quoteCurrency='USD'))], T)['reason'] == 'SCOPE_MISMATCH'
    assert check_core_clocks(CTX, [], T)['reason'] == 'INVALID_RECORDS'
    assert check_core_clocks(CTX, [dict(ROW, contentSha256='broken')], T)['reason'] == 'RECORD_ID_MISMATCH'
    assert check_core_clocks(dict(CTX, actorKey=''), [ROW], T)['reason'] == 'INVALID_CONTEXT'
    assert check_core_clocks(CTX, [dict(ROW, observedAt=True)], T)['status'] == 'WAIT'
    print('15 assertions passed')

if __name__ == '__main__':
    test()
