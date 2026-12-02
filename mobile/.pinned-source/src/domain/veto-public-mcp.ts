/**
 * Stateless, public-data-only MCP JSON-RPC implementation.
 * Deliberately no DB credentials, user sessions, trading writes or model API.
 * This module is also imported by protocol regression tests.
 */
type Rpc = {jsonrpc?:unknown; id?:unknown; method?:unknown; params?:unknown};
import { ASSET_CATALOG } from "./asset-catalog.ts";
import { tradeRiskPreview, tradeRiskBudgetPreview } from "./veto-trade-risk-preview.ts";
import { publicPortfolioRiskPreview, publicScenarioStressPreview } from "./veto-public-risk-desk.ts";
import { publicTradeJournalPreview, publicPerpetualRiskPreview } from "./veto-public-journal-perp.ts";
import { summarizePublicMarketHealth } from "./veto-public-source-health.ts";
import { VETO_READOUT_SYMBOLS } from "./veto-public-readout.ts";
import { projectVetoMcpModelReadout } from "./veto-mcp-public-projection.ts";
export type McpReadTarget = "wire" | "archive" | "health" | "readout" | "pipeline";
export type McpLoader = (target:McpReadTarget,symbol?:string)=>Promise<unknown>;
export const VETO_PUBLIC_TOOLS=[
  {
    name:"veto_public_briefings",
    title:"VETO public research briefings",
    description:"Read published, timestamped editorial source observations (historical and research, NOT a live trading signal). Never infer real-time quotes or investment performance. Public content only.",
    inputSchema:{type:"object",properties:{limit:{type:"integer",minimum:1,maximum:10,description:"Up to 10 published capsules"}},additionalProperties:false},
    annotations:{readOnlyHint:true,destructiveHint:false,openWorldHint:false},
  },
  {
    name:"veto_historical_data_archive",
    title:"VETO historical data archive",
    description:"Fetch the last explicitly DATED public infrastructure-count snapshot. This is not current live market data, audited PnL or user trading history.",
    inputSchema:{type:"object",properties:{},additionalProperties:false},
    annotations:{readOnlyHint:true,destructiveHint:false,openWorldHint:false},
  },

  {
    name:"veto_public_market_state_health",
    title:"VETO live-source readiness / freshness checks",
    description:"Check latest public VETO worker heartbeat and per-asset published MARKET STATE age/quality for the configured crypto universe. Current market-state freshness is not a tick price, BUY/SELL signal, win probability or trade authorization. Missing or stale evidence is explicitly unavailable.",
    inputSchema:{type:"object",properties:{},additionalProperties:false},
    annotations:{readOnlyHint:true,destructiveHint:false,openWorldHint:false},
  },
  {
    name:"veto_public_model_readout",
    title:"VETO public model evidence for one crypto asset",
    description:"Fetch fresh, timestamped PUBLIC worker, market-state, safety, and directional-model admission observations for BTC/ETH/SOL/etc. Evidence is gated by source freshness and quality. Outputs WAIT/VETO/ENTER model labels ONLY when observed; these are NOT a live exchange quote, verified BUY/SELL signal, portfolio advice or authority to trade. Unverified or expired values are withheld.",
    inputSchema:{type:"object",properties:{
      symbol:{type:"string",enum:[...VETO_READOUT_SYMBOLS],description:"Crypto ticker, uppercase, e.g. BTC"}
    },required:["symbol"],additionalProperties:false},
    annotations:{readOnlyHint:true,destructiveHint:false,openWorldHint:false},
  },
  {
    name:"veto_public_pipeline_health",
    title:"VETO per-asset source and model pipeline reliability",
    description:"Live, read-only public health checks for all 10 configured VETO assets, or a single symbol: persisted Bybit book, model features, market state, and model admission publication. Shows age and exact failing stage. Not a tick quote, current trade signal, working future uptime warranty, or order authority.",
    inputSchema:{type:"object",properties:{
      symbol:{type:"string",enum:[...VETO_READOUT_SYMBOLS],description:"Optional uppercase asset, omit to inspect all ten"}
    },additionalProperties:false},
    annotations:{readOnlyHint:true,destructiveHint:false,openWorldHint:false},
  },
  {
    name:"veto_supported_crypto_assets",
    title:"VETO supported crypto assets",
    description:"Read-only configured asset coverage, not current market data or live trading decisions.",
    inputSchema:{type:"object",properties:{},additionalProperties:false},
    annotations:{readOnlyHint:true,destructiveHint:false,openWorldHint:false},
  },
  {
    name:"veto_risk_budget_preview",
    title:"VETO hypothetical risk-budget to position size",
    description:"Reverse-calculate a hypothetical linear-trade notional ceiling from user-supplied equity, stop distance and explicit risk budget. Arithmetic only, not a position recommendation or trade authority.",
    inputSchema:{type:"object",properties:{
      side:{type:"string",enum:["LONG","SHORT"]},
      entry:{type:"number",exclusiveMinimum:0},stop:{type:"number",exclusiveMinimum:0},
      accountEquityUsd:{type:"number",minimum:0.01},
      riskBudgetPct:{type:"number",minimum:0.01,maximum:100},
      maxNotionalUsd:{type:"number",minimum:0.01},
      estimatedRoundTripCostPct:{type:"number",minimum:0,maximum:20,description:"Optional user-assumed total fee/slippage cost percentage, not a live quote"},
    },required:["side","entry","stop","accountEquityUsd","riskBudgetPct"],additionalProperties:false},
    annotations:{readOnlyHint:true,destructiveHint:false,openWorldHint:false},
  },
  {
    name:"veto_portfolio_risk_preview",
    title:"VETO hypothetical multi-position portfolio exposure risk",
    description:"Caller-provided positions only: sum modeled stops, track directional notional and concentration. Not live holdings, portfolio VaR, a guaranteed maximum loss or order authorization.",
    inputSchema:{type:"object",properties:{
      accountEquityUsd:{type:"number",minimum:0.01},
      maxAccountRiskPct:{type:"number",minimum:0.01,maximum:100},
      positions:{type:"array",minItems:1,maxItems:15,items:{type:"object",properties:{
        symbol:{type:"string",minLength:2,maxLength:20,description:"Uppercase asset or contract ticker, e.g. BTC or BTCUSDT"},
        side:{type:"string",enum:["LONG","SHORT"]},
        entry:{type:"number",exclusiveMinimum:0},stop:{type:"number",exclusiveMinimum:0},
        positionUsd:{type:"number",minimum:0.01},
        estimatedRoundTripCostPct:{type:"number",minimum:0,maximum:20,description:"User-assumed fee and slippage, not a venue quote"},
      },required:["symbol","side","entry","stop","positionUsd"],additionalProperties:false}},
    },required:["positions"],additionalProperties:false},
    annotations:{readOnlyHint:true,destructiveHint:false,openWorldHint:false},
  },
  {
    name:"veto_scenario_stress_preview",
    title:"VETO deterministic linear trade price shock scenarios",
    description:"Compute hypothetical PnL for user-defined price changes from entry. Not a price forecast, market feed, liquidation model, or backtest.",
    inputSchema:{type:"object",properties:{
      side:{type:"string",enum:["LONG","SHORT"]},
      entry:{type:"number",exclusiveMinimum:0},positionUsd:{type:"number",minimum:0.01},
      shocksPct:{type:"array",minItems:1,maxItems:12,items:{type:"number",minimum:-99.99,maximum:1000},description:"Illustrative percentage changes from entry, not predicted returns"},
      accountEquityUsd:{type:"number",minimum:0.01},
      estimatedRoundTripCostPct:{type:"number",minimum:0,maximum:20},
    },required:["side","entry","positionUsd","shocksPct"],additionalProperties:false},
    annotations:{readOnlyHint:true,destructiveHint:false,openWorldHint:false},
  },
  {
    name:"veto_trade_journal_preview",
    title:"VETO closed-trade journal diagnostics",
    description:"Summarize 1–100 caller-provided NET realized USD trade PnLs: win rate, expectancy, profit factor, R-multiples if supplied, optional close-to-close drawdown. Never pulls account history, predicts returns, or establishes alpha.",
    inputSchema:{type:"object",properties:{
      initialEquityUsd:{type:"number",minimum:0.01},
      trades:{type:"array",minItems:1,maxItems:100,items:{type:"object",properties:{
        netPnlUsd:{type:"number",minimum:-1000000000,maximum:1000000000,
          description:"Realized PnL after all relevant costs, provided by caller; signed USD"},
        initialRiskUsd:{type:"number",minimum:0.01,
          description:"Optional ORIGINAL planned dollars-at-risk, not realized loss"},
      },required:["netPnlUsd"],additionalProperties:false}},
    },required:["trades"],additionalProperties:false},
    annotations:{readOnlyHint:true,destructiveHint:false,openWorldHint:false},
  },
  {
    name:"veto_perpetual_risk_preview",
    title:"VETO hypothetical linear perpetual funding and margin risks",
    description:"Approximate notional/leverage margin, stop loss and user-assumed funding effects for a linear perpetual. No live rates, liquidation price, venue rules, exchange order or portfolio access.",
    inputSchema:{type:"object",properties:{
      side:{type:"string",enum:["LONG","SHORT"]},
      entry:{type:"number",exclusiveMinimum:0},stop:{type:"number",exclusiveMinimum:0},
      positionUsd:{type:"number",minimum:0.01},leverage:{type:"number",minimum:1,maximum:125},
      marginMode:{type:"string",enum:["ISOLATED","CROSS"]},
      accountEquityUsd:{type:"number",minimum:0.01},
      estimatedRoundTripCostPct:{type:"number",minimum:0,maximum:20},
      assumedFundingRatePctPerInterval:{type:"number",minimum:-5,maximum:5,
        description:"Optional user-supplied signed funding percentage per interval, NOT live"},
      fundingIntervals:{type:"integer",minimum:0,maximum:1000,
        description:"Required together with the assumed funding rate"},
    },required:["side","entry","stop","positionUsd","leverage"],additionalProperties:false},
    annotations:{readOnlyHint:true,destructiveHint:false,openWorldHint:false},
  },
  {
    name:"veto_trade_risk_preview",
    title:"VETO hypothetical trade risk preview",
    description:"Deterministic pre-trade arithmetic on USER-PROVIDED values. No quotes, recommendation, liquidation estimate, orders or trade approval.",
    inputSchema:{type:"object",properties:{
      side:{type:"string",enum:["LONG","SHORT"]},
      entry:{type:"number",exclusiveMinimum:0},stop:{type:"number",exclusiveMinimum:0},
      target:{type:"number",exclusiveMinimum:0},
      positionUsd:{type:"number",minimum:0.01,description:"USD notional, not margin"},
      accountEquityUsd:{type:"number",minimum:0.01},
      leverage:{type:"number",minimum:1,maximum:125},
      maxAccountRiskPct:{type:"number",minimum:0.01,maximum:100},
      estimatedRoundTripCostPct:{type:"number",minimum:0,maximum:20,description:"Optional user-assumed total fee/slippage cost percentage, not a live quote"},
    },required:["side","entry","stop","positionUsd"],additionalProperties:false},
    annotations:{readOnlyHint:true,destructiveHint:false,openWorldHint:false},
  },
] as const;
const fail=(id:unknown,code:number,message:string)=>({jsonrpc:"2.0",id:id??null,error:{code,message}});
const ok=(id:unknown,result:unknown)=>({jsonrpc:"2.0",id,result});
function isObject(v:unknown):v is Record<string,unknown>{return typeof v==="object"&&v!==null&&!Array.isArray(v);}
function safeText(v:unknown,max=2000):string{return typeof v==="string"?v.slice(0,max):"";}
export async function handleVetoPublicMcpRpc(body:unknown,load:McpLoader,nowMs?:number):Promise<Record<string,unknown>|null>{
  if(!isObject(body))return fail(null,-32600,"Invalid Request");
  const req=body as Rpc;
  if(req.jsonrpc!=="2.0"||typeof req.method!=="string")return fail(req.id,-32600,"Invalid Request");
  const id=req.id;
  if(req.method==="notifications/initialized"&&id===undefined)return null;
  if(id===undefined||(typeof id!=="string"&&typeof id!=="number"))return fail(null,-32600,"Invalid Request");
  if(req.method==="initialize")return ok(id,{
    protocolVersion:"2025-06-18",
    capabilities:{tools:{listChanged:false}},
    serverInfo:{name:"veto-public-intelligence",version:"1.1.0"},
    instructions:"Read-only, public, point-in-time VETO metadata. No personal trading, live quote feed, verified alpha, or decision authority. Always disclose as-of date and provenance.",
  });
  if(req.method==="ping")return ok(id,{});
  if(req.method==="tools/list")return ok(id,{tools:VETO_PUBLIC_TOOLS});
  if(req.method!=="tools/call")return fail(id,-32601,"Method not found");
  if(!isObject(req.params)||typeof req.params["name"]!=="string")return fail(id,-32602,"Invalid params");
  const name=req.params["name"];
  const args=isObject(req.params["arguments"])?req.params["arguments"]:{};
  if (!["veto_public_briefings","veto_historical_data_archive","veto_supported_crypto_assets","veto_trade_risk_preview","veto_risk_budget_preview","veto_public_market_state_health","veto_public_model_readout","veto_public_pipeline_health","veto_portfolio_risk_preview","veto_scenario_stress_preview","veto_trade_journal_preview","veto_perpetual_risk_preview"].includes(name))
    return fail(id,-32602,"Unknown public tool");
  if (name==="veto_public_briefings" && (Object.keys(args).some(k=>k!=="limit") ||
      (args["limit"]!==undefined && (!Number.isInteger(args["limit"]) || Number(args["limit"])<1 || Number(args["limit"])>10))))
    return fail(id,-32602,"Invalid limit");
  if ((name==="veto_historical_data_archive" || name==="veto_supported_crypto_assets" || name==="veto_public_market_state_health") && Object.keys(args).length)
    return fail(id,-32602,"Unexpected arguments");
  if (name==="veto_public_model_readout") {
    const symbol=args["symbol"];
    if (Object.keys(args).length!==1 || typeof symbol!=="string" || !VETO_READOUT_SYMBOLS.includes(symbol))
      return fail(id,-32602,"Unsupported crypto symbol");
    try {
      const packet=await load("readout",symbol);
      // Source timestamps are generated after an asynchronous upstream fetch.
      // Compare with response-time wall clock, not the original request clock.
      const safePacket=projectVetoMcpModelReadout(packet,nowMs??Date.now(),symbol);
      if(!safePacket)throw Error("PUBLIC_READOUT_UNVERIFIED");
      return ok(id,{content:[{type:"text",text:JSON.stringify(safePacket)}],
        structuredContent:safePacket,isError:false});
    } catch {
      const unavailable={
        kind:"VETO_PUBLIC_READOUT_V1",requestedSymbol:symbol,
        checkedAt:new Date(nowMs??Date.now()).toISOString(),status:"UNAVAILABLE",
        sourceVerified:false,reason:"PUBLIC_READOUT_UNAVAILABLE",
        admissionReadiness:"UNAVAILABLE",admissionReadinessReason:"PUBLIC_READOUT_UNAVAILABLE",
        admissionValidUntil:null,admissionObservationCount:0,
        authorizesTrade:false,verifiedLiveTradeDecisionAvailable:false,
        liveExchangeQuoteVerified:false,publishedModelAdmissions:[],
      };
      return ok(id,{content:[{type:"text",text:JSON.stringify(unavailable)}],
        structuredContent:unavailable,isError:true});
    }
  }
  if (name==="veto_public_pipeline_health") {
    const symbol=args["symbol"];
    if(Object.keys(args).some(k=>k!=="symbol")||
       (symbol!==undefined&&(typeof symbol!=="string"||!VETO_READOUT_SYMBOLS.includes(symbol))))
      return fail(id,-32602,"Unsupported pipeline health asset");
    try{
      const packet=await load("pipeline",symbol as string|undefined);
      if(!isObject(packet)||packet["kind"]!=="VETO_PUBLIC_PIPELINE_HEALTH_V1"||
         (packet["status"]!=="CURRENT"&&packet["status"]!=="PARTIAL")||
         packet["authorizesTrade"]!==false||packet["liveExchangeQuoteVerified"]!==false||
         !Array.isArray(packet["assets"])||packet["assets"].length>(symbol===undefined?10:1)||
         packet["inspectedAssets"]!==(symbol===undefined?10:1))
        throw Error("PUBLIC_PIPELINE_UNVERIFIED");
      return ok(id,{content:[{type:"text",text:JSON.stringify(packet)}],
        structuredContent:packet,isError:false});
    }catch{
      const packet={kind:"VETO_PUBLIC_PIPELINE_HEALTH_V1",checkedAt:new Date(nowMs??Date.now()).toISOString(),
        status:"UNAVAILABLE",reason:"PUBLIC_PIPELINE_UNAVAILABLE",
        authorizesTrade:false,liveExchangeQuoteVerified:false,assets:[]};
      return ok(id,{content:[{type:"text",text:JSON.stringify(packet)}],
        structuredContent:packet,isError:true});
    }
  }
  if (name==="veto_public_market_state_health") {
    try {
      const payload=await load("health");
      const health=summarizePublicMarketHealth(payload,nowMs??Date.now());
      if (!health) throw new Error("UNTRUSTWORTHY_PUBLIC_READ_MODEL");
      return ok(id,{content:[{type:"text",text:JSON.stringify(health)}],isError:false});
    } catch {
      return ok(id,{content:[{type:"text",text:JSON.stringify({
        kind:"VETO_PUBLIC_MARKET_STATE_HEALTH",
        checkedAt:new Date(nowMs??Date.now()).toISOString(),
        status:"UNAVAILABLE",
        reason:"PUBLIC_READ_MODEL_UNAVAILABLE_OR_INVALID",
        isTradingSignal:false,authorizesTrade:false,
        disclaimer:"Public market evidence could not be verified. Do not infer exchange feed failure, live prices or VETO trading decisions."
      })}],isError:true});
    }
  }
  if (name==="veto_trade_journal_preview") {
    const preview=publicTradeJournalPreview(args);
    if (!preview) return fail(id,-32602,"Invalid closed-trade net PnL journal");
    return ok(id,{content:[{type:"text",text:JSON.stringify(preview)}],isError:false});
  }
  if (name==="veto_perpetual_risk_preview") {
    const preview=publicPerpetualRiskPreview(args);
    if (!preview) return fail(id,-32602,"Invalid hypothetical perpetual trade inputs");
    return ok(id,{content:[{type:"text",text:JSON.stringify(preview)}],isError:false});
  }
  if (name==="veto_portfolio_risk_preview") {
    const preview=publicPortfolioRiskPreview(args);
    if (!preview) return fail(id,-32602,"Invalid hypothetical portfolio risk inputs");
    return ok(id,{content:[{type:"text",text:JSON.stringify(preview)}],isError:false});
  }
  if (name==="veto_scenario_stress_preview") {
    const preview=publicScenarioStressPreview(args);
    if (!preview) return fail(id,-32602,"Invalid hypothetical scenario inputs");
    return ok(id,{content:[{type:"text",text:JSON.stringify(preview)}],isError:false});
  }
  if (name==="veto_risk_budget_preview") {
    const preview=tradeRiskBudgetPreview(args);
    if (!preview) return fail(id,-32602,"Invalid risk budget or stop direction");
    return ok(id,{content:[{type:"text",text:JSON.stringify(preview)}],isError:false});
  }
  if (name==="veto_trade_risk_preview") {
    const preview=tradeRiskPreview(args);
    if (!preview) return fail(id,-32602,"Invalid trade inputs or direction");
    return ok(id,{content:[{type:"text",text:JSON.stringify(preview)}],isError:false});
  }
  if (name==="veto_supported_crypto_assets") {
    const assets=ASSET_CATALOG.filter(a=>a.assetClass==="crypto").map(a=>({
      symbol:a.symbol,name:a.name,configuredCoverage:a.coverage,factors:a.factors,
      currentDecisionVerified:false,currentSourceFreshness:"NOT_CHECKED",
    }));
    return ok(id,{content:[{type:"text",text:JSON.stringify({
      kind:"VETO_CRYPTO_COVERAGE",isLive:false,isCurrentMarketData:false,
      note:"Configured coverage is not verification of current trading decisions.",
      assets
    })}],isError:false});
  }
  try{
    let result:Record<string,unknown>;
    if(name==="veto_public_briefings"){
      const data=await load("wire");
      if(!isObject(data)||data["schemaVersion"]!==1||!Array.isArray(data["entries"]))throw new Error("WIRE_UNAVAILABLE");
      const entries=data["entries"].filter((row:unknown)=>isObject(row)&&typeof row["asOf"]==="string").slice(0,args["limit"] as number|undefined??5).map((v:Record<string,unknown>)=>({
        id:safeText(v["id"],90),asOf:safeText(v["asOf"],40),topic:safeText(v["topic"],50),
        status:safeText(v["status"],50),titleRu:safeText(v["titleRu"],240),titleEn:safeText(v["titleEn"],240),
        bodyRu:safeText(v["bodyRu"],1600),bodyEn:safeText(v["bodyEn"],1600),
        sourceLabel:safeText(v["sourceLabel"],200),sourcePath:safeText(v["sourcePath"],150),
        authority:"EDITORIAL_ONLY_NOT_TRADE_EVIDENCE",
      }));
      result={kind:"VETO_PUBLISHED_EDITORIAL",generatedAt:safeText(data["generatedAt"],60),isLive:false,entries};
    }else{
      const data=await load("archive");
      if(!isObject(data)||data["schemaVersion"]!==1||!Array.isArray(data["rows"]))throw new Error("ARCHIVE_UNAVAILABLE");
      const rows=data["rows"].slice(0,10).filter(isObject).map(row=>({
        component_id:safeText(row["component_id"],100),implementation_state:safeText(row["implementation_state"],50),
        truth:safeText(row["truth"],1800),updated_at:safeText(row["updated_at"],50),
      }));
      result={kind:"VETO_HISTORICAL_DATA_ARCHIVE",capturedAt:safeText(data["capturedAt"],60),
        isLive:false,isCurrentMarketData:false,provesTradingReturns:false,rows};
    }
    return ok(id,{content:[{type:"text",text:JSON.stringify(result)}],isError:false});
  }catch{
    return ok(id,{content:[{type:"text",text:"The published public snapshot could not be retrieved. Do not infer live market data."}],isError:true});
  }
}
