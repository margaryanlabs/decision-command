// Exact published Signature templates. Check their SHA256 before applying line edits.
// All offsets below are against the original immutable HTML, never the edited text.
import risk from "./risk.js";
import common from "./common.js";
import today from "./today.js";
import oracle from "./oracle.js";
import portfolio from "./portfolio.js";
const hashes = {
  "chart-venue-capabilities-YOBDr_UE.js":
    "ec25691976bdf895b0e81650569bc551d8a81d8b8a33b735fd8d38d518fbd260",
  "veto-market-catalog-CagMG5ca.js": "f9dcb42b621a58ee147af7b5007c50586a5d92464496f74b6428e24a000f9c82",
  "unified-review-CaFvRmRF.js": "fab398fbd987ecdc4e06a78b17986f647002d06dde436a1d8704df41cc84039f",
  "oracle.html": "e90441055c6e5c6ddd2767c6384eac1b000e0a1c27fda80078d7fdd921a319be",
  "today.html": "0f31204815fe8bb8f57c139a9635c75fc6106eea6ee3c4b71222c3e1987ec2d3",
  "portfolio.html": "1c96890d1e49bb2d57f784a5719a913ad5920f2de988cf95e231a6fb59453f36",
  "sentinel.html": "abda70f324ebeda02ab78e58f1575749b9f9a726be0df94701f1d44942329d07",
};
export const tracked = (name) => Object.hasOwn(hashes, name);
export async function compile(name, source) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(source));
  if (Array.from(new Uint8Array(digest), (n) => n.toString(16).padStart(2, "0")).join("") !== hashes[name])
    throw Error("reference changed");
  if (name.startsWith("chart-venue-capabilities-")) {
    // Extended venues get their own source identity, never Hyperliquid/HIP-3 permissions.
    return source
      .replace("function e(e){", "function e(e){if(/^(OKX|BYBIT|DERIBIT):/.test(e))return e.split(`:`)[0];")
      .replace(
        "function t(e){",
        "function t(e){if(/^(OKX|BYBIT|DERIBIT):/.test(e))return e.split(`:`)[0]+`/OHLCV`;",
      );
  }
  if (name.startsWith("veto-market-catalog-")) {
    return source
      .replace(
        "if(!s)return null;if(s.venue===`Binance`)",
        "if(!s)return null;if([`OKX`,`BYBIT`,`DERIBIT`].includes(s.venue))return e.startsWith(s.venue+`:`)?s:null;if(s.venue===`Binance`)",
      )
      .replace(":[`spot`,`спот`]", ":e.kind===`spot`?[`spot`,`спот`]:[e.kind]");
  }
  if (name.endsWith(".js")) return shell(source);
  const l = ["", ...source.split("\n")];
  function cut(a, b, replacement = "") {
    l.fill("", a, b + 1);
    l[a] = replacement;
  }
  function feed(...ids) {
    for (const i of ids) {
      if (!l[i].includes(">")) l[i] = '<span data-feed="' + i + '">—</span>';
      else l[i] = l[i].replace(">", ' data-feed="' + i + '">').replace(/>[^<>]+<\//, ">—</");
    }
  }
  const tail =
    '<link rel="stylesheet" href="/assets/panels/system.css"><script defer src="/assets/panels/system.js"></script></head>';
  if (name === "today.html") {
    cut(387, 437, '</script><link rel="stylesheet" href="/assets/panels/signature.css">' + tail);
    l[1127] += "\n" + common;
    feed(
      484,
      486,
      487,
      549,
      552,
      568,
      571,
      581,
      593,
      602,
      609,
      610,
      617,
      618,
      624,
      625,
      631,
      656,
      662,
      668,
      680,
      685,
      686,
      727,
      767,
      774,
      778,
      782,
      786,
      792,
      802,
      807,
      833,
      845,
      850,
      854,
      858,
      868,
      870,
      905,
      913,
      915,
      916,
      923,
      929,
      931,
      936,
      938,
      951,
      955,
      959,
      964,
      992,
      994,
      1001,
      1006,
    );
    l[568] = l[568].replace(" markets are down.", " …");
    l[584] = l[584].replace("<div ", '<div id="spectrum" ');
    l[605] = l[605].replace("<div ", '<div id="advance" ').replace("3.33%", "0%");
    l[805] = l[805].replace("<div ", '<div id="volbar" ').replace("68%", "0%");
    l[843] = l[843].replace("<path ", '<path id="riskArc" ');
    l[1030] = "Research baseline only. No certified live or shadow results are attached.";
    l[495] = l[495].replace("Snapshot · 20:14 UTC", "Connecting…");
    cut(1163, 1277, "const MARKETS=[], HEATMAP_TILES=[], ORACLE_OPPS=[]");
    l[1293] = "systemState:'loading',";
    cut(1304, 1308, "watchlist:[],alerts:[],");
    cut(1471, 1509);
    l[1337] += "if(!pts?.length)return '<div class=\"h-8\"></div>'";
    l[1534] = l[1534].replace("${isPos ? '+' : ''}${delta.toFixed(2)}%", "${pct(delta)}");
    l[1646] = l[1646].replace(
      ".join('');",
      ".join('') || '<p class=\"text-xs text-mut\">No matching observations.</p>';",
    );
    l[1549] = "jump('oracle',sym,scopeTf)";
    l[1663] = "btn.addEventListener('click',()=>jump('veto-charts',btn.dataset.oppChart,scopeTf));";
    l[1659] = "jump('oracle',sym,scopeTf)";
    l[1717] += "sendFrame('watch',{toggle:sym,enabled:state.watchlist.includes(sym)});";
    l[1675] += "sendFrame('watch',{toggle:sym,enabled:state.watchlist.includes(sym)});";
    l[1775] = l[1775]
      .replace("<div ", '<button type="button" data-jump-watch="${sym}" ')
      .replace('class="flex', 'class="w-full flex');
    l[1776] = l[1776].replace('class="font-semibold', 'class="truncate min-w-0 font-semibold');
    l[1781] = "</button>";
    l[1785] +=
      "host.querySelectorAll('[data-jump-watch]').forEach(el=>el.onclick=()=>jump('oracle',el.dataset.jumpWatch,scopeTf));";
    l[1771] = "const price=m?.price||'—';";
    l[1772] = "const chg=m?.deltas?pct(m.deltas['24H']):m?.chg||'—';";
    l[1825] +=
      "if(portfolio){host.textContent=portfolio.positions==null?'Positions unavailable':portfolio.positions.map(x=>x.symbol+' · '+x.positionAmt).join(' · ')||'No open USD-M positions';return}";
    cut(1841, 1928);
    cut(2029, 2042);
    cut(2084, 2098);
    l[2209] = "byId('btnResumeTerminal').onclick=()=>jump('veto-charts')";
    l[2232] = today;
    return l
      .join("\n")
      .replaceAll("go('connections')", "jump('portfolio')")
      .replaceAll("${a.rule}", "${escapeText(a.rule)}")
      .replaceAll("${q}</div>", "${escapeText(q)}</div>")
      .replace("0 Open Positions", "Positions unavailable")
      .replace("Fixed v2.2 baseline active.", "Research only.")
      .replace("Long Carry", "Higher APR")
      .replace("Extreme Short Crowding", "Lower APR")
      .replace("showToast(`Market Pulse updated", "void pulses();showToast(`Market Pulse updated");
  }
  if (name === "oracle.html") {
    cut(243, 448, '};</script><script src="/assets/panels/plan.js"></script>' + tail);
    feed(546, 550, 554, 560, 561, 562, 575);
    l[549] = l[549].replace("Liquidity Stress", "Declining share");
    l[494] = l[494].replace(
      "go('terminal',state.activeSymbol,'15m')",
      "jump('veto-charts',state.activeSymbol)",
    );
    l[530] = l[530].replace(/>[^<]*</, ">Connecting…<");
    l[648] = 'Hover/tap candle for OHLC · <span id="instrumentContext"></span>';
    l[787] = '<strong id="passportInlineGate">Risk inputs needed</strong>';
    l[980] = l[980].replace("BTC 15M", "current");
    l[998] = l[998].replace("BTC ", "");
    l[627] = l[627].replace(">WAIT<", ">—<");
    for (const i of [621, 622, 630, 710, 782])
      l[i] = l[i].replace(
        /(id="(?:tradeLivePrice|tradeDecisionId|tradeGatePill|advSummary|passportGateBadge)"[^>]*>)[^<]*/,
        "$1—",
      );
    l[1205] =
      common +
      '\nconst ASSETS=[];window.r8Policy=Number(routeOptions.get("policy"))||0;window.r8Equity=Number(routeOptions.get("equity"))||0;window.r6Plan=null;window.r8InvalidPlan=false;';
    cut(
      1291,
      1298,
      "{id:'ctx-slice',label:scopeCoin,tone:'neutral'},{id:'ctx-gate',label:'Risk inputs needed',tone:'neutral'}],aiBriefs:[],",
    );
    for (const i of [1302, 1307]) l[i] += "if(!Number.isFinite(p))return '—';";
    cut(1326, 1331);
    l[1340] = l[1340].replace("|| 1.0", "|| 0");
    l[1341] = l[1341].replace(
      "Math.min(planCap,window.r8Policy)",
      "Math.min(planCap,window.r8Policy||planCap)",
    );
    l[1346] =
      "if(!confidence()||!Number.isFinite(a.funding)||!(account>0&&riskPct>0&&cap>0)||['inEntry','inSL','inTP1','inTP2','inTrigger'].some(id=>!(+byId(id).value>0)))p.gate='INPUT';";
    cut(1351, 1371);
    l[1376] += "if(!allBars.length){host.textContent='Waiting for verified closed candles…';return}";
    l[1384] = l[1384].replace("...levelVals", "...levelVals.filter(v=>v>0&&Number.isFinite(v))");
    l[1469] = '<g class="signature-candles">${candles}</g>';
    l[1513] += "\nchartStages(host,bars,i=>padL+(i-startIdx+.5)*step,yOf,W-padR,compact);";
    l[1623] += "fetchChart(sym);";
    l[1625] = "byId('oracleMetaLine').textContent=sym+' · '+scopeTf+' · Checking…'";
    l[1627] = "state.aiContexts[0]={id:'ctx-slice',label:sym+' · '+scopeTf,tone:'neutral'}";
    l[1757] +=
      "watch=watch.filter(key=>key!==a.sym);if(a.watch)watch.unshift(a.sym);sendFrame('watch',{toggle:a.sym,enabled:a.watch});";
    l[1794] = l[1794].replace("<p ", "<p data-depth ");
    l[1814] = "if(isNarrowScreen()){state.standaloneModule='ai';applyWorkspaceLayout();return}";
    cut(
      1835,
      1837,
      `const long=state.tradeSide==='LONG',span=analysis?analysis.high-analysis.low:0
   byId('inSL').value=analysis?(long?a.sl:analysis.high):''
   byId('inTP1').value=analysis?(long?a.tp1:analysis.low-span/2):''
   byId('inTP2').value=analysis?(long?a.tp2:analysis.low-span):''
   if(!long&&analysis)byId('inTrigger').value=analysis.low`,
    );
    l[1859] += `
    if(p.gate==='INPUT'){
     byId('advSummary').textContent='Enter capital, risk and cap'
     for(const id of ['outNetRR','outGrossRR','outTotalRisk','outFeeCost','outBrkMove','outBrkFees','outBrkSlip','outBrkFund','outNotional','outQtyLev','outNetProfit','outTP1Profit','outCapRatio','tradeGatePill','passportGateBadge','passportInlineGate'])if(byId(id))byId(id).textContent='—'
     byId('outCapBar').style.width='0%';byId('outCapActionRow').classList.add('hidden')
     byId('s16-allocation').textContent='';byId('sentinelChecksList').textContent='Inputs pending'
     byId('s15-plan-note').textContent='A fresh closed bar, funding and your risk parameters are required.'
     return
    }`;
    cut(
      1993,
      2044,
      "byId('trackRecordBody').textContent=state.trackSeg.toUpperCase()+' · No verified ledger connected.'",
    );
    cut(2180, 2267);
    l[2429] = "setAiActivity('observe');";
    cut(
      2430,
      2431,
      "const t1=setTimeout(()=>setAiActivity('analyze'),250),t2=setTimeout(()=>setAiActivity('challenge'),500),t4=setTimeout(()=>setAiActivity('verify'),750);",
    );
    l[2439] = "state.aiTimers=[t1,t2,t3,t4];";
    cut(2557, 2563);
    l[2631] = "byId('inAccount').value=window.r8Equity||''";
    l[2632] = "byId('inCap').value=window.r8Policy||'';byId('inRiskPct').value=''";
    l[2634] +=
      "if(computeCanonicalPlan().gate==='INPUT'){showToast('Enter risk inputs and check market data');return}";
    l[2826] = oracle;
    for (const n of [2704, 2738, 2775, 2776]) l[n] = l[n].replaceAll("15M", "${scopeTf.toUpperCase()}");
    l[1856] = "if(slice)slice.label=p.asset.sym+' · '+scopeTf.toUpperCase()+' · '+stamp";
    l[2614] = l[2614].replace("window.r8Policy,", "window.r8Policy||Infinity,");
    l[2616] = l[2616].replace("!(snapped>0)", "!Number.isFinite(snapped)||!(snapped>0)");
    l[2667] += "if(p.gate==='INPUT')return showToast('Risk inputs required');";
    l[2669] = l[2669].replace("Sample risk", "Estimated risk");
    l[2647] +=
      "if(b.dataset.plan==='terminal')return jump('veto-charts',state.activeSymbol);if(b.dataset.plan==='ai')return jump('veto-ai',state.activeSymbol);";
    l[1645] = l[1645].replace("a.state === 'DEVELOPING'", "['ABOVE','BELOW'].includes(a.state)");
    l[1314] =
      'const getDecisionId = (sym) => "ORC-"+sym+"-"+scopeTf.toUpperCase()+"-"+(analysis?.last.t||"…");';
    l[221] = l[221]
      .replace("'ORC-'+a.sym+'-15M-01'", "getDecisionId(a.sym)")
      .replace("'20:14 UTC'", "planTime()");
    l[1833] = l[1833].replace("a.triggerPrice;", "a.triggerPrice??'';");
    l[1834] = l[1834].replace("a.price;", "a.price??'';");
    return l
      .join("\n")
      .replaceAll("${a.change24h >= 0 ? '+' : ''}${a.change24h.toFixed(2)}%", "${pct(a.change24h)}")
      .replaceAll("${a.funding >= 0 ? '+' : ''}${a.funding.toFixed(1)}%", "${pct(a.funding)}")
      .replaceAll("width: ${a.prox}%", "width: ${a.prox||0}%")
      .replaceAll("${a.prox}%", '${a.prox==null?"—":a.prox+"%"}')
      .replace("const fmtOI = (m) =>", 'const fmtOI = (m) => !Number.isFinite(m)?"—":')
      .replace(/const generating = act === [^;]+;/, "const generating=act!=='idle' && act!=='listening';")
      .replaceAll(" · DEMO", " · Research")
      .replaceAll("20:14 UTC", "—")
      .replace("Explore the sample chart", "Explore the current chart")
      .replace(
        "Uses sample Net R:R & disconfirming evidence.",
        "Inspect counter-evidence and the latest range.",
      )
      .replace("Compare funding · VVV vs WLD", "Inspect funding APR")
      .replaceAll(/value="(32847\.62|50|0\.1)"/g, 'value=""')
      .replace(
        "const y = yOf(val);\n        let ly",
        "if(!(val>0))return '';const y = yOf(val);\n        let ly",
      )
      .replace("host.addEventListener('mouseleave', () => {", "host.onmouseleave=() => {")
      .replace(
        "if (chGroup && hlIdx === null) chGroup.classList.add('hidden');\n        });",
        "if (chGroup && hlIdx === null) chGroup.classList.add('hidden');\n        };",
      );
  }
  if (name === "portfolio.html") {
    cut(
      338,
      388,
      "</style><script>const routeOptions=new URLSearchParams(location.hash.slice(1))</script>" + tail,
    );
    cut(482, l.length - 1, "<script>" + common + "\n" + portfolio + "</script></body></html>");
    return l
      .join("\n")
      .replace("SAMPLE PORTFOLIO", "READ ONLY")
      .replace("Sample consolidated data", "Binance")
      .replace("Preview state", "")
      .replace(">DEMO<", ">LIVE<");
  }
  if (name === "sentinel.html") {
    cut(483, 483, "};</script>" + tail);
    cut(
      597,
      599,
      common +
        "\nconst initialSymbol=scopeCoin,reference='';window.r8Policy=+routeOptions.get('policy')||0;window.r8Equity=+routeOptions.get('equity')||'';",
    );
    cut(607, 609, "stop:'',target:'',notional:'',");
    cut(611, 613, "riskBudgetPct:'',leverage:'',costsPct:'',");
    cut(618, 621, "positions:[],");
    l[625] = "notional:'',";
    cut(643, 655);
    cut(1474, 1476);
    cut(1689, 1689);
    cut(1780, 1791);
    cut(2179, 2184);
    cut(
      2165,
      2170,
      "const pick={symbol:initialSymbol,side:'LONG',notional:'',entry:'',stop:'',costsPct:''};",
    );
    l[770] = l[770].replace(
      "!validStop",
      '!validStop || riskBudgetPct<=0 || policyCap<=0 || leverage<=0 || estMargin>equity || t.costsPct=== ""',
    );
    l[775] +=
      "if(!policyCap||!riskBudgetPct||!leverage||t.costsPct==='')reasons.push('Enter risk, costs, leverage and a session limit in Risk Policy.');if(estMargin>equity)reasons.push('Insufficient equity for estimated margin.')";
    // Require the operator's actual inputs. Never backfill entry or equity for stress.
    l[744] = l[744]
      .replace(
        "validStop &&",
        "equity>0 && leverage>0 && riskBudgetPct>0 && policyCap>0 && t.costsPct!=='' && costsPct===+t.costsPct && validStop &&",
      )
      .replace("effectiveCapUsd / denom", "Math.min(effectiveCapUsd / denom,equity*leverage)");
    l[770] = l[770].replace("policyCap<=0", "policyCap<=0 || +t.costsPct!==costsPct");
    l[846] = "const entry=Number(st.entry);";
    l[848] =
      "const equity=Number(st.equity);if(!(equity>0&&entry>0&&notional>0&&st.costsPct!==''&&st.costsPct>=0&&st.costsPct<=20&&state.policyCapUsdt>0))return [];";
    l[858] = "const list=shocks;";
    l[1559] = "${sel?`" + l[1559] + '`:""}';
    l[1598] = "${sel?`";
    l[1679] =
      '`:`<p class="px-4 py-4 text-xs text-mut">Enter price, notional, equity, costs, shocks and a positive limit in Risk Policy to calculate P&amp;L.</p></section>`}</div>';
    for (const n of [1583, 1591])
      l[n] = l[n].replace(/Number\(Number\(st\.(\w+)\).toFixed\(\d+\)\)/, "st.$1");
    l[1815] += "if(!rows.length)return;";
    l[2046] +=
      "if(!sel)return {headline:'Risk inputs required',bullets:['Enter all scenario parameters and a positive session cap.'],source:'SENTINEL · Stress'};";
    l[2035] +=
      "if(!b.rows.length||!b.equity||b.hasInvalid)return {headline:'Incomplete book',bullets:['Enter equity and complete each position.'],source:'SENTINEL · Position Risk'};";
    l[2131] = "const dist = Math.abs(state.trade.entry - state.trade.stop);";
    l[2132] =
      "if(state.trade.entry>0&&state.trade.stop>0)state.trade.stop=newDir==='LONG'?state.trade.entry-dist:state.trade.entry+dist;";
    for (const n of [2141, 2193, 2201])
      l[n] = l[n].replace("parseFloat(inp.value) || 0", "inp.value===''?'':Number(inp.value)");
    l[598] = risk;
    l[1457] +=
      '<label class="inline-flex items-center gap-2 text-sec"><span>Peak equity</span><div class="s-field-wrap w-28"><input id="bookPeak" type="number" min="0" step="any" value="${state.peak||""}" class="s-input !h-8"><span class="s-unit">$</span></div></label>';
    l[1460] =
      '<div class="text-xs text-sec"><span id="bookExposure"></span><button class="btn-ghost px-2 py-1" type="button" id="measureCorrelation">Correlation · 1h</button><div id="bookCorrelation"></div></div>';
    l[1501] = l[1501].replace('maxlength="12"', 'maxlength="50"');
    l[2234] += "if(state.tab==='positions')wireRisk();";
    l[617] = "bookBudgetPct:'',";
    l[627] = "costsPct:'',";
    l[825] = l[825].replace(
      "entry > 0",
      "costsPct===+p.costsPct && notional > 0 && p.costsPct!=='' && entry > 0",
    );
    l[840] = l[840].replace("budgetPct === 0 ||", "rows.length>0 && budgetPct>0 &&");
    l[2084] = l[2084].replace("${q}", "${escapeText(q)}");
    l[2193] = "if(f==='symbol'&&!/^[A-Z0-9_.:@-]{1,50}$/i.test(inp.value)){renderAll();return}" + l[2193];
    l[2201] = l[2201].replace("inp.value :", 'inp.value.replace(/[^0-9, +.\\-]/g, "") :');
    l[2292] += `
   try{
    const p=JSON.parse(routeOptions.get('card'))
    if(p&&p.sym===initialSymbol&&['LONG','SHORT'].includes(p.side)&&['VETO','REVIEW','PASS'].includes(p.gate)
      && [p.entry,p.sl,p.tp2,p.account,p.riskPct,p.notional,p.cap,p.ts].every(v=>Number.isFinite(v)&&v>0)
      && Number.isFinite(p.totalCosts)&&p.totalCosts>=0&&Math.abs(Date.now()-p.ts)<15*60000){
      window.r6Plan=p
      state.policyCapUsdt=state.policyCapUsdt>0?Math.min(state.policyCapUsdt,p.cap):p.cap
    }
   }catch{}
  `;
    l[934] = l[934].replace("'15M · Paper risk'", "scopeTf.toUpperCase()+' · Paper risk'");
    l[2299] += `
    requestData('bars',{coin:scopeCoin,interval:scopeTf}).then(d=>{
      const last=closed(d).at(-1);if(!last||state.trade.entry||document.activeElement?.tagName==='INPUT')return
      state.trade.entry=last.c;state.stress.entry=last.c;renderAll()
    })`;
    return l.join("\n");
  }
}

// Narrow edits at data and routing boundaries of the published React bundle.
// Keep the chart renderer, theme, indicators, tools and landing intact.
function shell(s) {
  const once = (from, to) => {
    const i = s.indexOf(from);
    if (i < 0 || s.indexOf(from, i + 1) !== -1) throw Error("unexpected bundle");
    s = s.slice(0, i) + to + s.slice(i + from.length);
  };
  once(
    "de=z?z.venue===`Binance`?",
    "de=z?[`OKX`,`BYBIT`,`DERIBIT`].includes(z.venue)?z.venue+` · `+z.coin.split(`:`)[1]:z.venue===`Binance`?",
  );
  once(
    "sourceLabel:Bn?`BINANCE / CLOSED OHLCV`:`HYPERLIQUID / OHLCV`",
    "sourceLabel:window.signature.extra(G)?G.split(`:`)[0]+` / CLOSED OHLCV`:`HYPERLIQUID / OHLCV`",
  );
  once(
    "qo=Bn?`Binance/klines`:`Hyperliquid/candleSnapshot`",
    "qo=Bn?`Binance/klines`:window.signature.extra(G)?G.split(`:`)[0]+`/OHLCV`:`Hyperliquid/candleSnapshot`",
  );
  once(
    "N?.venue??(t.startsWith(`BINANCE:`)?`Binance`:`Hyperliquid`)",
    "N?.venue??(window.signature.extra(t)?t.split(`:`)[0]:`Hyperliquid`)",
  );
  once(
    "let n=t.venue===`Binance`?t.binanceMarket",
    "if([`OKX`,`BYBIT`,`DERIBIT`].includes(t.venue)){e[t.venue]=(e[t.venue]||0)+1;continue}let n=t.venue===`Binance`?t.binanceMarket",
  );
  once(
    "[`all`,`Hyperliquid`,`Binance`].map",
    "[`all`,`Hyperliquid`,`Binance`,`OKX`,`BYBIT`,`DERIBIT`].map",
  );
  once(
    "(t===`all`||t===`Binance`||t===`Hyperliquid`)",
    "[`all`,`Hyperliquid`,`Binance`,`OKX`,`BYBIT`,`DERIBIT`].includes(t)",
  );
  once(
    "(0,W.jsx)(`option`,{children:`Binance`})",
    "...[`Binance`,`OKX`,`BYBIT`,`DERIBIT`].map(x=>(0,W.jsx)(`option`,{children:x},x))",
  );
  once("ie?` · Binance`:``", "ie?` · Binance · OKX · Bybit · Deribit`:``");
  // Preserve native picker state and share stars across Terminal, TODAY and ORACLE.
  once("T_=30,E_=12", "T_=150,E_=12");
  once("[A,j]=(0,U.useState)(()=>j_(C_,T_))", "[A,j]=(0,U.useState)(()=>window.signature.readWatch())");
  once(
    "I=n.length?n:u,L=(0,U.useMemo)",
    "I=n.length?n:u,watchSync=(0,U.useEffect)(()=>{let refresh=ev=>{if(ev.key===C_)j(window.signature.readWatch())};window.addEventListener(`storage`,refresh);return()=>window.removeEventListener(`storage`,refresh)},[]),L=(0,U.useMemo)",
  );
  once("return xe(C_,n),n", "return window.signature.saveWatch(n)");
  once(
    "let e=JSON.parse(localStorage.getItem(cT)??`[]`);return Array.isArray(e)?e.filter(e=>typeof e==`string`&&e.length<=50).slice(0,30):[]",
    "return window.signature.readWatch()",
  );
  once("localStorage.setItem(cT,JSON.stringify(e.slice(0,30)))", "window.signature.saveWatch(e)");
  once(
    "s=p.includes(e.coin),c=e.venue===`Binance`?",
    "s=p.includes(e.coin),c=[`OKX`,`BYBIT`,`DERIBIT`].includes(e.venue)?e.venue+` · `+e.coin.split(`:`)[1]:e.venue===`Binance`?",
  );
  once(
    "className:`vtg-watchlist-select`,onClick:",
    "className:`vtg-watchlist-select`,title:e.coin,'data-instrument':e.coin,onClick:",
  );
  once(
    "let r=lT.indexOf(e.base.toUpperCase());return r!==-1",
    "if(e.kind===`option`||e.kind===`future`)return 200;let r=lT.indexOf(e.base.toUpperCase());return r!==-1",
  );
  // Leave the R19 candle tape and its jump controls intact. Replace only constant offline values.
  once("ss,{rows:Q.rows,ru:i,symbol:G,interval:q,", "ss,{rows:Q.rows,ru:i,symbol:G,interval:q,replay:!!J,");
  once(
    "function ss({rows:e,ru:t,symbol:n,interval:r,onJump:i}){",
    "function ss({rows:e,ru:t,symbol:n,interval:r,onJump:i,replay}){let levels=window.signature.useFlow(U,n,replay);",
  );
  once("children:[n,` / USD · `,r.toUpperCase()]", "children:[n,` · `,r.toUpperCase()]");
  once(
    "className:`r6-feed`,children:`Hyperliquid`",
    "className:`r6-feed`,children:window.signature.extra(n)?n.split(`:`)[0]:`Hyperliquid`",
  );
  once(
    "[`Trades · CVD`,`Order book · Depth`,`Liquidations`,`Anomalies`].map(e=>",
    "[`Trades · CVD ≤60s`,`Bid / ask · Depth`,`Liquidations`,`Anomalies`].map((e,j)=>",
  );
  once(
    "children:t?`Нет потока`:`Offline`",
    "'data-veto-flow':j,children:levels[j]??(replay?`Replay`:t?`Нет потока`:`Offline`)",
  );
  // Carry the Access cookie only to the verified same-origin market read.
  once('fetch(`/api/v1/`+e,{signal:a.signal,cache:`no-store`,credentials:`omit`})',
       'fetch(`/api/v1/`+e,{signal:a.signal,cache:`no-store`,credentials:`same-origin`,redirect:`error`})');
  once("async function Po(e,t){", "window.signature.hyperliquid=Po;async function Po(e,t){");
  once("w=x===`/today`&&b!==`1`", "w=false");
  once("D=x===`/oracle`&&b!==`1`", "D=false");
  once(
    "A=x===`/veto-charts`||w||D",
    "A=[`/veto-charts`,`/today`,`/oracle`,`/veto-ai`,`/portfolio`,`/sentinel`].includes(x)",
  );
  once("aE=e=>typeof e==`string`&&Object.hasOwn(ts,e)", "aE=e=>c(e)");
  once(
    "policy:JT.getItem(`r8.policy`)||`50`,equity:JT.getItem(`r8.equity`)||`32847.62`",
    "policy:JT.getItem(`r8.policy`)||``,equity:JT.getItem(`r8.equity`)||``",
  );
  once("else if((o===`execution`||o===`sentinel`)&&a.get(`risk`)!==`book`)", "else if(false)");
  once(
    "let l=U.useMemo(()=>`/assets/panels/`",
    "if(!aE(s))c.set(`asset`,`BTC`);if(!Object.hasOwn(wo,c.get(`interval`)))c.set(`interval`,`15m`);let l=U.useMemo(()=>`/assets/panels/`",
  );
  once("return t&&(!c(t)||t.startsWith(`BINANCE:`))?", "return t&&!c(t)?");
  once(
    "let n=await Lo(e,t.onProgress);",
    "let n=await window.signature.catalog(await Lo(e,t.onProgress),e,t.onProgress);",
  );
  once(
    "if(e.startsWith(`BINANCE:`))return Dl(e,t,n,r);",
    "if(window.signature.extra(e))return window.signature.candles(e,t,n,r);",
  );
  once(
    "u=(!e.startsWith(`BINANCE:`)||!!c)&&Gt(l,t)!==null",
    "u=(!window.signature.extra(e)||!!c)&&Gt(l,t)!==null",
  );
  once("detail:{state:e,at:Ao.fetchedAt}", "detail:{state:e,at:Ao.fetchedAt,coin:G}");
  once("M===`observed`?`Hyperliquid`", "M===`observed`?`Market data · Read only`");
  once(
    "A?w||D?`Hyperliquid`",
    "A?x===`/portfolio`?`Binance · Read only`:x===`/sentinel`?`SENTINEL · Manual`:w||D?`Market data`",
  );
  return s
    .replaceAll("`SOURCE ERROR`", "`AWAITING FEED`")
    .replaceAll("`ОШИБКА ИСТОЧНИКА`", "`НЕТ ОБНОВЛЕНИЯ`")
    .replace(
      ":`Hyperliquid / candleSnapshot`",
      ":window.signature.extra(t)?t.split(`:`)[0]+` / OHLCV`:`Hyperliquid / candleSnapshot`",
    );
}
