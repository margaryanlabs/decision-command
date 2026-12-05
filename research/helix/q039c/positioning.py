import csv, hashlib, io, json, math, sys
from datetime import datetime, timedelta
from statistics import mean

HEADER = ['create_time','symbol','sum_open_interest','sum_open_interest_value','count_toptrader_long_short_ratio','sum_toptrader_long_short_ratio','count_long_short_ratio','sum_taker_long_short_vol_ratio']
START = datetime(2026,11,20)
DIGEST = '78800febae815b1928f114b7a794c1a3e8db1bdd23411d3d925158f637684878'

def analyze(raw, enforce_digest=True):
    digest = hashlib.sha256(raw).hexdigest()
    if enforce_digest and digest != DIGEST: raise ValueError('DIGEST')
    reader = csv.reader(io.StringIO(raw.decode('utf-8'), newline=''))
    if next(reader) != HEADER: raise ValueError('HEADER')
    rows = []
    for r in reader:
        if len(r) != 8 or r[1] != 'BTCUSDT': raise ValueError('ROW')
        t = datetime.strptime(r[0], '%Y-%m-%d %H:%M:%S')
        v = [float(x) for x in r[2:]]
        if not all(math.isfinite(x) and x > 0 for x in v): raise ValueError('VALUE')
        rows.append((t,*v))
    rows.sort()
    if [r[0] for r in rows] != [START+timedelta(minutes=5*i) for i in range(288)]: raise ValueError('GRID')
    share = lambda r: 100*r/(1+r)
    a = [{'t':r[0].isoformat(),'oi':r[1],'topAccounts':share(r[3]),'topPositions':share(r[4]),'globalAccounts':share(r[5]),'takerRatio':r[6]} for r in rows]
    def stats(v): return {'min':min(v),'mean':mean(v),'max':max(v),'first':v[0],'last':v[-1]}
    def sign(x): return (x>0)-(x<0)
    def compare(pairs):
        out = {'same':0,'opposite':0,'zero':0}
        for x,y in pairs:
            s=sign(x)*sign(y); out['same' if s>0 else 'opposite' if s<0 else 'zero']+=1
        return out
    gaps={}
    for x,y in [('topAccounts','globalAccounts'),('topPositions','globalAccounts'),('topAccounts','topPositions')]:
        d=[r[x]-r[y] for r in a]
        gaps[x+'Minus'+y]={'stats':stats(d),'positive':sum(z>0 for z in d),'negative':sum(z<0 for z in d),'zero':sum(z==0 for z in d)}
    h=a[::12]
    change=lambda k: [y[k]-x[k] for x,y in zip(h,h[1:])]
    return {'classification':'PROVISIONAL_DESCRIPTIVE_ONLY','csvSha256':digest,'rows':len(a),'sharesPercent':{k:stats([r[k] for r in a]) for k in ['topAccounts','topPositions','globalAccounts']},'gapsPp':gaps,'hourlyIntervals':23,'hourlyTopPositionVsGlobalChange':compare(zip(change('topPositions'),change('globalAccounts'))),'hourlyTopPositionVsOiChange':compare(zip(change('topPositions'),change('oi'))),'fiveMinuteTakerVsTopPositionChange':compare((y['takerRatio']-1,y['topPositions']-x['topPositions']) for x,y in zip(a,a[1:])),'hourlySnapshots':h,'officialZipVerified':False,'executionAuthorized':False,'holdoutActivated':False}

def tests(raw):
    result=analyze(raw)
    checks={'deterministic':result==analyze(raw),'hourlyCount':len(result['hourlySnapshots'])==24,'signCounts':sum(result['fiveMinuteTakerVsTopPositionChange'].values())==287}
    lines=raw.decode().splitlines()
    for name,changed,strict in [('digest',raw+b'\n',True),('missing',( '\n'.join(lines[:-1])+'\n').encode(),False),('duplicate',( '\n'.join(lines+[lines[1]])+'\n').encode(),False),('symbol',raw.replace(b'BTCUSDT',b'ETHUSDT',1),False),('nonfinite',( '\n'.join([lines[0],','.join(lines[1].split(',')[:2]+['NaN']+lines[1].split(',')[3:])]+lines[2:])+'\n').encode(),False)]:
        try: analyze(changed,strict); checks[name]=False
        except ValueError: checks[name]=True
    assert all(checks.values()), checks
    return checks

if __name__=='__main__':
    raw=open(sys.argv[1],'rb').read()
    print(json.dumps({'result':analyze(raw),'tests':tests(raw)},indent=2,allow_nan=False))
