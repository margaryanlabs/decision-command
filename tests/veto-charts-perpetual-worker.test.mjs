import assert from "node:assert/strict";
import {createHmac} from "node:crypto";
import {test} from "node:test";
import {readFileSync} from "node:fs";
import {timingSafeEqual} from "node:crypto";
import ts from "typescript";
import {binance} from "./helpers/veto-perpetual-venue-fixture.mjs";
import {admitBinancePerpetualOrder} from "../src/domain/veto-charts-perpetual-execution.ts";
import {sendPerpetualIoc,lookupPerpetualOrder} from "../src/lib/veto-charts-perpetual-orders.server.ts";
import {runPerpetualWorkerTick} from "../src/lib/veto-charts-perpetual-worker.server.ts";
import {readBinanceFuturesFills,readBinanceFuturesPositionSnapshot} from "../src/lib/veto-binance-futures-fills.server.ts";
import {runBinanceFuturesProtectionTick} from "../src/lib/veto-binance-futures-protection.server.ts";
import {generateBinanceFuturesDecision,FUTURES_CATALOG_VERSION} from "../src/lib/veto-binance-futures-strategy.server.ts";

const clientId="f".repeat(32);
const credentials={apiKey:"example-futures-read-key",apiSecret:"example-futures-secret",passphrase:"example-futures-passphrase"};
const order=()=>({clientId,instrument:"BTCUSDT",side:"BUY",action:"OPEN",quantity:"0.003",
 limitPrice:"50000",stopPrice:"49800",maxNotional:"200",maxLoss:"2",leverage:5,expiresAt:Date.now()+10000});
const market=(observedAt)=>({venue:"binance",base:"BTC",instrument:"BTCUSDT",settlement:"USDT",quoteCurrency:"USDT",
 quantityUnit:"BASE",basePerUnit:"1",quantityStep:"0.001",minimumQuantity:"0.001",maximumQuantity:"10",
 minimumNotional:"100",priceTick:"0.1",sizeDecimals:null,markPrice:"50000",fundingRate:"0.0001",
 observedAt,fundingObservedAt:observedAt});
const risk=(observedAt)=>({instrument:"BTCUSDT",observedAt,isolated:true,oneWay:true,autoAddMargin:false,
 multiAsset:false,leverage:5,availableUsdt:"30.5",position:"0",openOrders:0,takerFeeBps:"5",
 notionalLimit:"10000",tiers:[{floor:"0",cap:"10000",maintenanceRate:"0.004",maxLeverage:20}]});

test("signed Binance account fills prove quantity, provenance, realized PnL and fee assets",async()=>{
 const account={venue:"binance",credentials};
 const job={instrument:"BTCUSDT",orderId:"123",quantity:"0.003",side:"SELL"};
 const first={id:31,orderId:123,symbol:job.instrument,side:"SELL",positionSide:"BOTH",time:Date.now(),
  qty:"0.001",price:"50000",quoteQty:"50",realizedPnl:"1.20",commission:"0.025",commissionAsset:"USDT"};
 const second={...first,id:32,qty:"0.002",quoteQty:"100",realizedPnl:"-0.1",commission:"0.0002",commissionAsset:"BNB"};
 const fixture=(rows)=>async(address,init)=>{
  const u=new URL(address);
  assert.equal(u.origin,"https://fapi.binance.com");
  assert.equal(u.pathname,"/fapi/v1/userTrades");
  assert.equal(u.searchParams.get("orderId"),"123");
  assert.equal(u.searchParams.get("symbol"),job.instrument);
  assert.equal(init.method??"GET","GET");
  assert.equal(init.headers["X-MBX-APIKEY"],credentials.apiKey);
  const signature=u.searchParams.get("signature");
  u.searchParams.delete("signature");
  assert.equal(signature,createHmac("sha256",credentials.apiSecret).update(u.searchParams.toString()).digest("hex"));
  return Response.json(rows);
 };
 const result=await readBinanceFuturesFills(account,job,fixture([first,second]));
 assert.deepEqual(result.map(x=>[x.id,x.pnl,x.fee,x.feeAsset]),[["31","1.20","0.025","USDT"],["32","-0.1","0.0002","BNB"]]);
 await assert.rejects(readBinanceFuturesFills(account,job,fixture([first])),/QUANTITY_UNCONFIRMED/);
 await assert.rejects(readBinanceFuturesFills(account,job,fixture([first,{...second,id:31}])),/IDENTITY_INVALID/);
 await assert.rejects(readBinanceFuturesFills(account,job,fixture([first,{...second,orderId:124}])),/IDENTITY_INVALID/);
});

test("signed Binance position views keep conditional orders and account funding distinct",async()=>{
 const now=Date.now()-1000;
 const funding={symbol:"BTCUSDT",tranId:901,time:now,incomeType:"FUNDING_FEE",asset:"USDT",income:"-0.00123"};
 const responses={
  "/fapi/v3/positionRisk":[{symbol:"BTCUSDT",positionSide:"BOTH",positionAmt:"-0.003",
    entryPrice:"51000",markPrice:"50000",unRealizedProfit:"3"}],
  "/fapi/v1/openAlgoOrders":[{symbol:"BTCUSDT",orderType:"STOP_MARKET",reduceOnly:true,side:"BUY",triggerPrice:"51500",algoId:71}],
  "/fapi/v1/income":[funding,{...funding,tranId:902,income:"0.00003"}],
 };
 const fetcher=(patch={})=>async(address,init)=>{
  const u=new URL(address);
  assert.equal(u.searchParams.get("symbol"),"BTCUSDT");
  assert.equal(init.method??"GET","GET");
  assert.equal(init.headers["X-MBX-APIKEY"],credentials.apiKey);
  if(u.pathname==="/fapi/v1/income"){
   assert.equal(u.searchParams.get("incomeType"),"FUNDING_FEE");
   assert.equal(Number(u.searchParams.get("endTime"))-Number(u.searchParams.get("startTime")),86400000);
  }
  return Response.json(patch[u.pathname]??responses[u.pathname]);
 };
 const account={venue:"binance",credentials};
 const result=await readBinanceFuturesPositionSnapshot(account,"BTCUSDT",fetcher());
 assert.deepEqual(result.positions,[{side:"SHORT",quantity:"-0.003",entry:"51000",mark:"50000",unrealized:"3"}]);
 assert.deepEqual(result.conditional,[{id:"71",type:"STOP_MARKET",side:"BUY",trigger:"51500"}]);
 assert.deepEqual(result.funding,{entries:2,amounts:{USDT:"-0.0012"}});
 const incomplete=await readBinanceFuturesPositionSnapshot(account,"BTCUSDT",fetcher({
  "/fapi/v1/income":[funding,funding],"/fapi/v1/openAlgoOrders":[{symbol:"ETHUSDT"}],
 }));
 assert.equal(incomplete.funding,null);
 assert.equal(incomplete.conditional,null);
 await assert.rejects(readBinanceFuturesPositionSnapshot(account,"BTCUSDT",
  fetcher({"/fapi/v3/positionRisk":[{symbol:"ETHUSDT"}]})),/POSITION_UNVERIFIED/);
});

test("private Binance data enforces actual margin, modes, notional bracket and remaining liquidation buffer",()=>{
 const now=Date.now();
 const check=(terms={},snapshot={})=>admitBinancePerpetualOrder({...order(),...terms},market(now),{...risk(now),...snapshot},now);
 assert.ok(check().ok);
 assert.equal(check({},{isolated:false}).code,"ACCOUNT_MODE_OR_ORDERS");
 assert.equal(check({},{oneWay:false}).code,"ACCOUNT_MODE_OR_ORDERS");
 assert.equal(check({},{autoAddMargin:true}).code,"ACCOUNT_MODE_OR_ORDERS");
 assert.equal(check({},{multiAsset:true}).code,"ACCOUNT_MODE_OR_ORDERS");
 assert.equal(check({},{openOrders:1}).code,"ACCOUNT_MODE_OR_ORDERS");
 assert.equal(check({},{position:"0.001"}).code,"EXISTING_POSITION");
 assert.equal(check({},{observedAt:now-6000}).code,"STALE_OR_WRONG_INSTRUMENT");
 assert.equal(check({},{availableUsdt:"30"}).code,"MARGIN_LOSS_OR_LIQUIDATION_BUFFER");
 assert.equal(check({limitPrice:"50000.01"}).code,"VENUE_INCREMENT_OR_SIZE");
 assert.equal(check({limitPrice:"50200"}).code,"PRICE_BAND");
 assert.equal(check({quantity:"0.005"}).code,"NOTIONAL_LIMIT");
 assert.equal(check({},{tiers:[]}).code,"BRACKET_UNVERIFIED");
 assert.equal(check({leverage:20,stopPrice:"47000",maxLoss:"100"},{leverage:20}).code,"MARGIN_LOSS_OR_LIQUIDATION_BUFFER");
 assert.equal(check({maxLoss:"1"}).code,"MARGIN_LOSS_OR_LIQUIDATION_BUFFER");
});
test("closing must strictly reduce a confirmed position even when margin is zero",()=>{
 const now=Date.now();
 const close={...order(),action:"CLOSE",side:"SELL",stopPrice:null,quantity:"0.001"};
 const current={...risk(now),position:"0.002",availableUsdt:"0"};
 assert.equal(admitBinancePerpetualOrder(close,market(now),current,now).reduceOnly,true);
 assert.equal(admitBinancePerpetualOrder({...close,quantity:"0.003"},market(now),current,now).ok,false);
 assert.equal(admitBinancePerpetualOrder({...close,side:"BUY"},market(now),current,now).ok,false);
});

for(const venue of ["binance","bybit","okx"]){
 test(venue+" signs a reduce-only IOC and reconciles an expired partial fill",async()=>{
  const instrument=venue==="okx"?"BTC-USDT-SWAP":"BTCUSDT";
  const intent={...order(),instrument,action:"CLOSE",stopPrice:null,side:"SELL"};
  const account={venue,credentials};
  const mac=(input,encoding="hex")=>createHmac("sha256",credentials.apiSecret).update(input).digest(encoding);
  let post=0,reads=0;
  const fetcher=async(url,init)=>{
   const path=new URL(url);
   if(init.method==="POST"){
    post++;
    if(venue==="binance"){
     const request=path.searchParams, signature=request.get("signature");
     request.delete("signature");
     assert.equal(signature,mac(request.toString()));
     assert.equal(request.get("reduceOnly"),"true");
     assert.equal(request.get("timeInForce"),"IOC");
     assert.equal(request.get("newClientOrderId"),clientId);
     return Response.json({symbol:instrument,clientOrderId:clientId,orderId:123});
    }
    const body=JSON.parse(init.body);
    assert.equal(body.reduceOnly,true);
    if(venue==="bybit"){
     assert.equal(body.timeInForce,"IOC");
     assert.equal(body.positionIdx,0);
     assert.equal(body.orderLinkId,clientId);
     assert.equal(init.headers["X-BAPI-SIGN"],mac(init.headers["X-BAPI-TIMESTAMP"]+credentials.apiKey+"3000"+init.body));
     return Response.json({retCode:0,result:{orderId:"123",orderLinkId:clientId}});
    }
    assert.equal(body.tdMode,"isolated");
    assert.equal(body.ordType,"ioc");
    assert.equal(body.clOrdId,clientId);
    assert.equal(init.headers["OK-ACCESS-SIGN"],mac(init.headers["OK-ACCESS-TIMESTAMP"]+"POST"+path.pathname+init.body,"base64"));
    return Response.json({code:"0",data:[{sCode:"0",ordId:"123",clOrdId:clientId}]});
   }
   reads++;
   if(venue==="binance"){
    assert.equal(path.searchParams.get("origClientOrderId"),clientId);
    return Response.json({symbol:instrument,clientOrderId:clientId,orderId:123,side:"SELL",positionSide:"BOTH",
     reduceOnly:true,origQty:"0.003",executedQty:"0.002",status:"EXPIRED"});
   }
   if(venue==="bybit"){
    if(path.pathname.endsWith("realtime"))return Response.json({retCode:0,result:{category:"linear",list:[]}});
    assert.equal(path.searchParams.get("orderLinkId"),clientId);
    return Response.json({retCode:0,result:{category:"linear",list:[{
     symbol:instrument,orderLinkId:clientId,orderId:"123",side:"Sell",positionIdx:0,
     reduceOnly:true,qty:"0.003",cumExecQty:"0.002",orderStatus:"PartiallyFilledCanceled",
    }]}});
   }
   assert.equal(path.searchParams.get("ordId"),"123");
   return Response.json({code:"0",data:[{instId:instrument,clOrdId:clientId,ordId:"123",side:"sell",posSide:"net",
    tdMode:"isolated",reduceOnly:"true",sz:"0.003",accFillSz:"0.002",state:"canceled"}]});
  };
  const ack=await sendPerpetualIoc(account,intent,fetcher);
  assert.deepEqual(ack,{state:"ACKNOWLEDGED",exchangeOrderId:"123",filled:"0"});
  assert.deepEqual(await lookupPerpetualOrder(account,intent,ack.exchangeOrderId,fetcher),
   {state:"PARTIAL_CANCELLED",exchangeOrderId:"123",filled:"0.002"});
  assert.equal(post,1);assert.equal(reads,venue==="bybit"?2:1);
 });
}


test("worker checks signed risk in shadow mode and never sends before durable dispatch",async()=>{
 let state="CLAIMED",posts=0;
 const events=[];
 const dependencies={
  queue:{
   async take(){return {venue:"binance",base:"BTC",state,intent:order(),exchangeOrderId:null};},
   async update(_job,step,payload){
    events.push(step);
    if(step==="dispatch")state="DISPATCHING";
    if(step==="defer")state="UNKNOWN";
    if(step==="observe")state=payload.state;
    return true;
   },
  },
  async account(){return {venue:"binance",credentials};},
  async fetcher(url,options){
   if(options.method==="POST"){
    assert.equal(state,"DISPATCHING");
    posts++;
    throw Error("simulated timeout after exchange accepted");
   }
   return binance(url,clientId);
  },
 };
 assert.equal(await runPerpetualWorkerTick({...dependencies,enabled:false}),"CHECKED");
 assert.deepEqual(events,["prepare"]);
 assert.equal(posts,0);
 assert.equal(await runPerpetualWorkerTick({...dependencies,enabled:true}),"RECONCILIATION_PENDING");
 assert.equal(state,"UNKNOWN");
 assert.equal(await runPerpetualWorkerTick({...dependencies,enabled:true}),"FILLED");
 assert.deepEqual(events,["prepare","dispatch","defer","observe"]);
 assert.equal(posts,1);
});


test("private worker route denies browser, absent token, disabled workers and untrusted payloads",async()=>{
 const source=readFileSync(new URL("../src/routes/api.charts-perpetual-worker.ts",import.meta.url),"utf8");
 const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const imports={
  "@tanstack/react-router":{createFileRoute:()=>route=>route},
  "node:crypto":{timingSafeEqual},
  "@/lib/veto-charts-live-execution.server":{async tickChartsPerpetualWorker(){ticks++;return "CHECKED";}},
 };
 const token="a".repeat(60), exports={};
 let ticks=0;
 const env={NODE_ENV:"production",VETO_CHARTS_PERPETUAL_WORKER_ENABLED:"true",VETO_CHARTS_PERPETUAL_WORKER_TOKEN:token};
 new Function("exports","require","process",js)(exports,name=>imports[name],{env});
 const post=(url="https://example.invalid/",headers={},body)=>exports.Route.server.handlers.POST({
  request:new Request(url,{method:"POST",headers,body}),
 });
 const auth={authorization:"Bearer "+token};
 assert.equal((await post()).status,404);
 assert.equal((await post(undefined,{authorization:"Bearer "+"b".repeat(60)})).status,404);
 assert.equal((await post(undefined,{...auth,origin:"https://example.invalid"})).status,404);
 assert.equal((await post(undefined,{...auth,cookie:"browser=true"})).status,404);
 assert.equal((await post("http://example.invalid/",auth)).status,404);
 assert.equal((await post(undefined,auth,"{}")).status,404);
 assert.equal(ticks,0);
 assert.equal((await post(undefined,auth)).status,200);
 assert.equal(ticks,1);
 // Render can expose zero-length signed POSTs as an empty ReadableStream.
 const streamedPost=bytes=>exports.Route.server.handlers.POST({request:new Request(
  "https://example.invalid/",{
   method:"POST",headers:{...auth,"content-length":"0"},
   body:new ReadableStream({start(controller){
    if(bytes)controller.enqueue(new TextEncoder().encode(bytes));
    controller.close();
   }}),duplex:"half",
  },
 )});
 assert.equal((await streamedPost("")).status,200);
 assert.equal(ticks,2);
 assert.equal((await streamedPost("{}")).status,404);
 assert.equal((await post(undefined,{...auth,"content-length":"1"})).status,404);
 assert.equal(ticks,2);
 env.RENDER="true";
 env.RENDER_EXTERNAL_HOSTNAME="charts-qa.onrender.com";
 assert.equal((await post("http://foreign.onrender.com/",{...auth,"x-forwarded-proto":"https"})).status,404);
 assert.equal((await post("http://charts-qa.onrender.com/",auth)).status,404);
 assert.equal((await post("http://charts-qa.onrender.com/",{...auth,"x-forwarded-proto":"https"})).status,200);
 env.VETO_CHARTS_PERPETUAL_WORKER_ENABLED="false";
 assert.equal((await post(undefined,auth)).status,404);
});

test("Binance conditional stop uses exact leased exposure and recovers a lost ack by the original ID",async()=>{
 const account={venue:"binance",credentials};
 const stop={id:"stop",clientId:"a".repeat(32),kind:"STOP",quantity:"0.002",state:"PLANNED",trigger:null,venueId:null,childId:null,settled:false};
 const take={...stop,id:"take",clientId:"b".repeat(32),kind:"TAKE"};
 const work={id:"entry",lease:"lease",base:"BTC",entrySide:"BUY",quantity:"0.002",stopPrice:"49800",
  entryPrice:"50000",takeBps:200,closedQuantity:"0",generation:1,legs:[stop,take]};
 const calls=[];
 const queue={take:async()=>work,update:async(_work,step,body)=>{
  calls.push(step);
  if(step==="send"){stop.state="SENDING";stop.trigger=body.trigger;}
  if(step==="observe"){stop.state="OPEN";stop.venueId=body.venueId;}
  return true;
 }};
 const ack={algoId:"123",actualOrderId:"",clientAlgoId:stop.clientId,symbol:"BTCUSDT",side:"SELL",positionSide:"BOTH",
  orderType:"STOP_MARKET",algoType:"CONDITIONAL",algoStatus:"NEW",quantity:"0.002",
  triggerPrice:"49800.0",reduceOnly:true,closePosition:false,workingType:"MARK_PRICE"};
 let actualQuantity="0.002";
 const fetcher=async(address,init)=>{
  const u=new URL(address);
  const method=init.method??"GET";
  if(u.pathname==="/fapi/v3/positionRisk")return Response.json([{symbol:"BTCUSDT",positionSide:"BOTH",positionAmt:actualQuantity}]);
  if(u.pathname==="/fapi/v1/openAlgoOrders"||u.pathname==="/fapi/v1/openOrders")return Response.json([]);
  if(u.pathname==="/fapi/v1/algoOrder"){
   calls.push(method);
   assert.equal(u.searchParams.get("clientAlgoId"),stop.clientId);
   const signature=u.searchParams.get("signature");
   u.searchParams.delete("signature");
   assert.equal(signature,createHmac("sha256",credentials.apiSecret).update(u.searchParams.toString()).digest("hex"));
   if(method==="POST"){
    assert.equal(u.searchParams.get("reduceOnly"),"true");
    assert.equal(u.searchParams.get("side"),"SELL");
    assert.equal(u.searchParams.get("type"),"STOP_MARKET");
    assert.equal(u.searchParams.get("quantity"),"0.002");
    throw Error("lost response after exchange accepted");
   }
   return Response.json(ack);
  }
  return binance(address);
 };
 const tick=(enabled)=>runBinanceFuturesProtectionTick({queue,account:async()=>account,enabled,fetcher});
 assert.equal(await tick(false),"PROTECTION_WRITE_DISABLED");
 assert.deepEqual(calls,["defer"]);
 actualQuantity="0.003";
 assert.equal(await tick(true),"PROTECTION_POSITION_MISMATCH");
 actualQuantity="0.002";
 assert.equal(await tick(true),"PROTECTION_RECONCILIATION_PENDING");
 assert.deepEqual(calls,["defer","defer","send","POST","defer"]);
 assert.equal(await tick(false),"PROTECTION_RECONCILED");
 assert.deepEqual(calls.slice(-2),["GET","observe"]);
 assert.equal(stop.venueId,"123");
});

test("conditional child fills cannot reverse exposure or escape the position scope",async()=>{
 const work={base:"BTC",entrySide:"SELL",quantity:"0.001",stopPrice:"50200",entryPrice:"50000",takeBps:200,closedQuantity:"0",generation:1,
  legs:[{id:"stop",clientId:"a".repeat(32),kind:"STOP",quantity:"0.001",state:"ENDED",settled:false,childId:"321"},
   {id:"take",clientId:"b".repeat(32),kind:"TAKE",quantity:"0.001",state:"PLANNED",settled:false,childId:null}]};
 const child={symbol:"BTCUSDT",orderId:321,side:"BUY",positionSide:"BOTH",reduceOnly:true,
  origType:"STOP_MARKET",origQty:"0.001",executedQty:"0.0005",status:"EXPIRED"};
 const commands=[];
 const queue={take:async()=>work,update:async(_work,step,body)=>{commands.push({step,body});return true;}};
 const tick=patch=>runBinanceFuturesProtectionTick({
  queue,account:async()=>({venue:"binance",credentials}),enabled:false,
  fetcher:async(address,init)=>{
   const u=new URL(address);
   assert.equal(u.pathname,"/fapi/v1/order");
   assert.equal(u.searchParams.get("orderId"),"321");
   assert.equal(init.method??"GET","GET");
   return Response.json({...child,...patch});
  },
 });
 assert.equal(await tick({reduceOnly:false}),"PROTECTION_RECONCILIATION_PENDING");
 assert.equal(await tick({symbol:"ETHUSDT"}),"PROTECTION_RECONCILIATION_PENDING");
 assert.equal(await tick({status:"PARTIALLY_FILLED"}),"PROTECTION_CHILD_PENDING");
 assert.equal(await tick({}),"PROTECTION_CHILD_RECONCILED");
 assert.deepEqual(commands.at(-1),{step:"child",body:{leg:"stop",childId:"321",filled:"0.0005"}});
});

test("Velocity gives the managed engine a bounded order from recent signed risk and completed public candles",async()=>{
 const account={venue:"binance",credentials};
 const work={runId:"11111111-1111-4111-8111-111111111111",base:"BTC",strategy:"VELOCITY",
  version:FUTURES_CATALOG_VERSION,equity:"100",capital:"100",maxRisk:"5",maxNotional:"150",stopBps:40,leverage:5};
 const close=Math.floor((Date.now()-1500)/60000)*60000;
 const candles=Array.from({length:24},(_,i)=>{
  const open=close-(24-i)*60000, price=49800+i*8;
  return [open,String(price-1),String(price+5),String(price-5),String(price),"100",open+59999];
 });
 const fetcher=async(address,init)=>{
  const url=new URL(address);
  assert.equal(init.method??"GET","GET");
  switch(url.pathname){
   case "/fapi/v1/klines":return Response.json(candles);
   case "/fapi/v1/depth":return Response.json({T:Date.now()-1,bids:[["49999","5"]],asks:[["50001","5"]]});
   default:return binance(address);
  }
 };
 const result=await generateBinanceFuturesDecision(work,account,fetcher);
 assert.equal(result.barClosedAt,close);
 assert.equal(result.order?.side,"BUY",result.reason);
 assert.equal(result.order?.quantity,"0.002");
 assert.ok(Number(result.order.limitPrice)*Number(result.order.quantity)<=150);
 assert.deepEqual(await generateBinanceFuturesDecision({...work,version:"other"},account,fetcher),
  {barClosedAt:null,reason:"STRATEGY_VERSION_UNAVAILABLE"});
 const another=await generateBinanceFuturesDecision({...work,runId:"22222222-2222-4222-8222-222222222222"},account,fetcher);
 assert.notEqual(result.order.clientId,another.order?.clientId);
});
