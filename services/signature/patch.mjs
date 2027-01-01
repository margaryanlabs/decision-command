// Exact published Signature templates. Check their SHA256 before applying line edits.
// All offsets below are against the original immutable HTML, never the edited text.
import common from './common.js'
import today from './today.js'
import oracle from './oracle.js'
import portfolio from './portfolio.js'
const hashes={
 'unified-review-CaFvRmRF.js':'fab398fbd987ecdc4e06a78b17986f647002d06dde436a1d8704df41cc84039f',
 'oracle.html':'e90441055c6e5c6ddd2767c6384eac1b000e0a1c27fda80078d7fdd921a319be',
 'today.html':'0f31204815fe8bb8f57c139a9635c75fc6106eea6ee3c4b71222c3e1987ec2d3',
 'portfolio.html':'1c96890d1e49bb2d57f784a5719a913ad5920f2de988cf95e231a6fb59453f36',
 'sentinel.html':'abda70f324ebeda02ab78e58f1575749b9f9a726be0df94701f1d44942329d07'
}
export const tracked=name=>Object.hasOwn(hashes,name)
export async function compile(name,source){
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(source))
 if(Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('')!==hashes[name])throw Error('reference changed')
 if(name.endsWith('.js'))return shell(source)
 const l=['',...source.split('\n')]
 function cut(a,b,replacement=''){l.fill('',a,b+1);l[a]=replacement}
 function feed(...ids){for(const i of ids){
  if(!l[i].includes('>'))l[i]='<span data-feed="'+i+'">—</span>'
  else l[i]=l[i].replace('>',' data-feed="'+i+'">').replace(/>[^<>]+<\//,'>—</')
 }}
 const tail='<link rel="stylesheet" href="/assets/panels/system.css"><script defer src="/assets/panels/system.js"></script></head>'
 if(name==='today.html'){
  cut(387,437,'</script><link rel="stylesheet" href="/assets/panels/signature.css">'+tail)
  l[1127]+='\n'+common
  feed(484,486,487,549,552,568,571,581,593,602,609,610,617,618,624,625,631,656,662,668,680,685,686,727,767,774,778,782,786,792,802,807,833,845,850,854,858,868,870,905,913,915,916,923,929,931,936,938,951,955,959,964,992,994,1001,1006)
  l[568]=l[568].replace(' markets are down.',' …')
  l[584]=l[584].replace('<div ','<div id="spectrum" ')
  l[605]=l[605].replace('<div ','<div id="advance" ').replace('3.33%','0%')
  l[805]=l[805].replace('<div ','<div id="volbar" ').replace('68%','0%')
  l[843]=l[843].replace('<path ','<path id="riskArc" ')
  l[1030]='Research baseline only. No certified live or shadow results are attached.'
  l[495]=l[495].replace('Snapshot · 20:14 UTC','Connecting…')
  cut(1163,1277,'const MARKETS=[], HEATMAP_TILES=[], ORACLE_OPPS=[]')
  l[1293]="systemState:'loading',"
  cut(1304,1308,'watchlist:[],alerts:[],')
  cut(1471,1509)
  l[1337]+="if(!pts?.length)return '<div class=\"h-8\"></div>'"
  l[1534]=l[1534].replace("${isPos ? '+' : ''}${delta.toFixed(2)}%","${pct(delta)}")
  l[1549]="jump('oracle',sym,scopeTf)"
  l[1663]="btn.addEventListener('click',()=>jump('veto-charts',btn.dataset.oppChart,scopeTf));"
  l[1659]="jump('oracle',sym,scopeTf)"
  l[1717]+="sendFrame('watch',{items:state.watchlist});"
  l[1675]+="sendFrame('watch',{items:state.watchlist});"
  l[1771]="const price=m?.price||'—';"
  l[1772]="const chg=m?.deltas?pct(m.deltas['24H']):m?.chg||'—';"
  l[1825]+="if(portfolio){host.textContent=portfolio.positions.map(x=>x.symbol+' · '+x.positionAmt).join(' · ')||'No open USD-M positions';return}"
  cut(1841,1928);cut(2029,2042);cut(2084,2098)
  l[2209]="byId('btnResumeTerminal').onclick=()=>jump('veto-charts')"
  l[2232]=today
  return l.join('\n').replaceAll("go('connections')","jump('portfolio')").replace("go('atlas')","jump('veto-charts')").replace('Explore ATLAS','Explore markets')
    .replaceAll('${a.rule}','${escapeText(a.rule)}').replaceAll('${q}</div>','${escapeText(q)}</div>').replace('0 Open Positions','Positions unavailable')
    .replace('Fixed v2.2 baseline active.','Research only.').replace('Long Carry','Higher APR').replace('Extreme Short Crowding','Lower APR')
    .replace("showToast(`Market Pulse updated", "void pulses();showToast(`Market Pulse updated")
 }
 if(name==='oracle.html'){
  cut(243,448,'};</script><script src="/assets/panels/plan.js"></script>'+tail)
  feed(546,550,554,560,561,562,575)
  l[549]=l[549].replace('Liquidity Stress','Declining share')
  l[494]=l[494].replace("go('terminal',state.activeSymbol,'15m')","jump('veto-charts',state.activeSymbol)")
  l[530]=l[530].replace(/>[^<]*</,'>Connecting…<')
  l[648]='Hover/tap candle for OHLC · <span id="instrumentContext"></span>'
  l[787]='<strong id="passportInlineGate">Risk inputs needed</strong>'
  l[980]=l[980].replace('BTC 15M','current')
  l[998]=l[998].replace('BTC ','')
  l[627]=l[627].replace('>WAIT<','>—<')
  for(const i of [621,622,630,710,782])l[i]=l[i].replace(/(id="(?:tradeLivePrice|tradeDecisionId|tradeGatePill|advSummary|passportGateBadge)"[^>]*>)[^<]*/,'$1—')
  l[1205]=common+'\nconst ASSETS=[];window.r8Policy=Number(routeOptions.get("policy"))||0;window.r8Equity=Number(routeOptions.get("equity"))||0;window.r6Plan=null;window.r8InvalidPlan=false;'
  cut(1291,1298,"{id:'ctx-slice',label:scopeCoin,tone:'neutral'},{id:'ctx-gate',label:'Risk inputs needed',tone:'neutral'}],aiBriefs:[],")
  for(const i of [1302,1307])l[i]+="if(!Number.isFinite(p))return '—';"
  cut(1326,1331)
  l[1340]=l[1340].replace('|| 1.0','|| 0')
  l[1341]=l[1341].replace('Math.min(planCap,window.r8Policy)','Math.min(planCap,window.r8Policy||planCap)')
  l[1346]="if(!confidence()||!Number.isFinite(a.funding)||!(account>0&&riskPct>0&&cap>0)||['inEntry','inSL','inTP1','inTP2','inTrigger'].some(id=>!(+byId(id).value>0)))p.gate='INPUT';"
  cut(1351,1371)
  l[1376]+="if(!allBars.length){host.textContent='Waiting for verified closed candles…';return}"
  l[1384]=l[1384].replace('...levelVals','...levelVals.filter(v=>v>0&&Number.isFinite(v))')
  l[1469]='<g class="signature-candles">${candles}</g>'
  l[1513]+="\nchartStages(host,bars,i=>padL+(i-startIdx+.5)*step,yOf,W-padR,compact);"
  l[1623]+="fetchChart(sym);"
  l[1625]="byId('oracleMetaLine').textContent=sym+' · '+scopeTf+' · Checking…'"
  l[1627]="state.aiContexts[0]={id:'ctx-slice',label:sym+' · '+scopeTf,tone:'neutral'}"
  l[1757]+="watch=ASSETS.filter(x=>x.watch).map(x=>x.sym);sendFrame('watch',{items:watch});"
  l[1814]="if(isNarrowScreen()){state.standaloneModule='ai';applyWorkspaceLayout();return}"
  cut(1835,1837,`const long=state.tradeSide==='LONG',span=analysis?analysis.high-analysis.low:0
   byId('inSL').value=analysis?(long?a.sl:analysis.high):''
   byId('inTP1').value=analysis?(long?a.tp1:analysis.low-span/2):''
   byId('inTP2').value=analysis?(long?a.tp2:analysis.low-span):''
   if(!long&&analysis)byId('inTrigger').value=analysis.low`)
  l[1859]+=`
    if(p.gate==='INPUT'){
     byId('advSummary').textContent='Enter capital, risk and cap'
     for(const id of ['outNetRR','outGrossRR','outTotalRisk','outFeeCost','outBrkMove','outBrkFees','outBrkSlip','outBrkFund','outNotional','outQtyLev','outNetProfit','outTP1Profit','outCapRatio','tradeGatePill','passportGateBadge','passportInlineGate'])if(byId(id))byId(id).textContent='—'
     byId('outCapBar').style.width='0%';byId('outCapActionRow').classList.add('hidden')
     byId('s16-allocation').textContent='';byId('sentinelChecksList').textContent='Inputs pending'
     byId('s15-plan-note').textContent='A fresh closed bar, funding and your risk parameters are required.'
     return
    }`
  cut(1993,2044,"byId('trackRecordBody').textContent=state.trackSeg.toUpperCase()+' · No verified ledger connected.'")
  cut(2180,2267)
  l[2429]="setAiActivity('observe');"
  cut(2430,2431,"const t1=setTimeout(()=>setAiActivity('analyze'),250),t2=setTimeout(()=>setAiActivity('challenge'),500),t4=setTimeout(()=>setAiActivity('verify'),750);")
  l[2439]='state.aiTimers=[t1,t2,t3,t4];'
  cut(2557,2563)
  l[2631]="byId('inAccount').value=window.r8Equity||''"
  l[2632]="byId('inCap').value=window.r8Policy||'';byId('inRiskPct').value=''"
  l[2634]+="if(computeCanonicalPlan().gate==='INPUT'){showToast('Enter risk inputs and check market data');return}"
  l[2826]=oracle
  for(let n=1205;n<2826;n++)l[n]=l[n].replaceAll('15M','TF')
  l[1314]='const getDecisionId = (sym) => "ORC-"+sym+"-"+scopeTf.toUpperCase()+"-"+(analysis?.last.t||"…");'
  l[221]=l[221].replace("'ORC-'+a.sym+'-15M-01'","getDecisionId(a.sym)").replace("'20:14 UTC'","planTime()")
  l[1833]=l[1833].replace('a.triggerPrice;', "a.triggerPrice??'';")
  l[1834]=l[1834].replace('a.price;', "a.price??'';")
  return l.join('\n')
   .replaceAll("${a.change24h >= 0 ? '+' : ''}${a.change24h.toFixed(2)}%","${pct(a.change24h)}")
   .replaceAll("${a.funding >= 0 ? '+' : ''}${a.funding.toFixed(1)}%","${pct(a.funding)}")
   .replaceAll('width: ${a.prox}%', 'width: ${a.prox||0}%').replaceAll('${a.prox}%','${a.prox==null?"—":a.prox+"%"}')
   .replace('const fmtOI = (m) =>','const fmtOI = (m) => !Number.isFinite(m)?"—":')
   .replace(/const generating = act === [^;]+;/,"const generating=act!=='idle' && act!=='listening';")
   .replaceAll(' · DEMO',' · Research').replaceAll('20:14 UTC','—').replace('Explore the sample chart','Explore the current chart').replace('Uses sample Net R:R & disconfirming evidence.','Inspect counter-evidence and the latest range.').replace('Compare funding · VVV vs WLD','Inspect funding APR')
   .replaceAll(/value="(32847\.62|50|0\.1)"/g,'value=""')
   .replace("const y = yOf(val);\n        let ly", "if(!(val>0))return '';const y = yOf(val);\n        let ly")
   .replace("host.addEventListener('mouseleave', () => {","host.onmouseleave=() => {").replace("if (chGroup && hlIdx === null) chGroup.classList.add('hidden');\n        });","if (chGroup && hlIdx === null) chGroup.classList.add('hidden');\n        };")
 }
 if(name==='portfolio.html'){
  cut(338,388,'</style><script>const routeOptions=new URLSearchParams(location.hash.slice(1))</script>'+tail)
  cut(482,l.length-1,'<script>'+common+'\n'+portfolio+'</script></body></html>')
  return l.join('\n').replace('SAMPLE PORTFOLIO','READ ONLY').replace('Sample consolidated data','Binance').replace('Preview state','').replace('>DEMO<','>LIVE<')
 }
 if(name==='sentinel.html'){
  cut(483,483,'};</script>'+tail)
  cut(597,599,common+"\nconst initialSymbol=scopeCoin,reference='';window.r8Policy=+routeOptions.get('policy')||0;window.r8Equity=+routeOptions.get('equity')||'';")
  cut(607,609,"stop:'',target:'',notional:'',")
  cut(611,613,"riskBudgetPct:'',leverage:'',costsPct:'',")
  cut(618,621,"positions:[],");l[625]="notional:'',"
  cut(643,655);cut(1474,1476);cut(1689,1689);cut(1780,1791);cut(2179,2184)
  cut(2165,2170,"const pick={symbol:initialSymbol,side:'LONG',notional:'',entry:'',stop:'',costsPct:''};")
  l[770]=l[770].replace('!validStop','!validStop || riskBudgetPct<=0 || policyCap<=0 || leverage<=0 || estMargin>equity || t.costsPct=== ""')
  l[775]+="if(!policyCap||!riskBudgetPct||!leverage||t.costsPct==='')reasons.push('Enter risk, costs, leverage and a session limit in Risk Policy.');if(estMargin>equity)reasons.push('Insufficient equity for estimated margin.')"
  l[2299]+=`
    requestData('bars',{coin:scopeCoin,interval:scopeTf}).then(d=>{
      const last=closed(d).at(-1);if(!last||state.trade.entry||document.activeElement?.tagName==='INPUT')return
      state.trade.entry=last.c;state.stress.entry=last.c;renderAll()
    })`
  return l.join('\n')
 }
}


// Narrow edits at data and routing boundaries of the published React bundle.
// Keep the chart renderer, theme, indicators, tools and landing intact.
function shell(s){
 const once=(from,to)=>{
  const i=s.indexOf(from)
  if(i<0||s.indexOf(from,i+1)!==-1)throw Error('unexpected bundle')
  s=s.slice(0,i)+to+s.slice(i+from.length)
 }
 once('w=x===`/today`&&b!==`1`','w=false')
 once('D=x===`/oracle`&&b!==`1`','D=false')
 once('A=x===`/veto-charts`||w||D','A=[`/veto-charts`,`/today`,`/oracle`,`/veto-ai`,`/portfolio`,`/sentinel`].includes(x)')
 once('aE=e=>typeof e==`string`&&Object.hasOwn(ts,e)','aE=e=>c(e)')
 once('policy:JT.getItem(`r8.policy`)||`50`,equity:JT.getItem(`r8.equity`)||`32847.62`','policy:JT.getItem(`r8.policy`)||``,equity:JT.getItem(`r8.equity`)||``')
 once('else if((o===`execution`||o===`sentinel`)&&a.get(`risk`)!==`book`)','else if(false)')
 once('let l=U.useMemo(()=>`/assets/panels/`','if(!aE(s))c.set(`asset`,`BTC`);if(!Object.hasOwn(wo,c.get(`interval`)))c.set(`interval`,`15m`);let l=U.useMemo(()=>`/assets/panels/`')
 once('return t&&(!c(t)||t.startsWith(`BINANCE:`))?', 'return t&&!c(t)?')
 once('let n=await Lo(e,t.onProgress);','let n=await window.signature.catalog(await Lo(e,t.onProgress),e,t.onProgress);')
 once('if(e.startsWith(`BINANCE:`))return Dl(e,t,n,r);','if(window.signature.extra(e))return window.signature.candles(e,t,n,r);')
 once('u=(!e.startsWith(`BINANCE:`)||!!c)&&Gt(l,t)!==null','u=(!window.signature.extra(e)||!!c)&&Gt(l,t)!==null')
 once('detail:{state:e,at:Ao.fetchedAt}', 'detail:{state:e,at:Ao.fetchedAt,coin:G}')
 once('M===`observed`?`Hyperliquid`','M===`observed`?`Market data · Read only`')
 once('A?w||D?`Hyperliquid`','A?x===`/portfolio`?`Binance · Read only`:x===`/sentinel`?`SENTINEL · Manual`:w||D?`Market data`')
 return s
}

