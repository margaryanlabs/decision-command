import { chartLinkForMarketContext, readRequestedChartInterval, readRequestedChartMarket } from "./veto-charts-v74-market-links.ts";
import {readChartsInvoiceId} from "./veto-charts-billing-availability.ts";

/**
 * Safe, shareable VETO Charts account sections and post-auth destinations.
 * These are navigation hints only: Paper run and membership ownership are
 * still enforced by their server-side read/ledger APIs.
 */
export const PAPER_STRATEGIES=["VETO_GUARDED","MOMENTUM","MEAN_REVERSION","BREAKOUT"] as const;
export type PaperStrategy=(typeof PAPER_STRATEGIES)[number];
export type ChartsBotMode="paper"|"live";
export type ChartsAccountTab="overview"|"bots"|"watch"|"profile"|
  "watchlist"|"cloud"|"journal"|"exchange"|"quant"|"membership"|"portfolio"|"risk"|"asset";

const ACCOUNT_VIEWS:ReadonlyArray<ChartsAccountTab>=[
 "overview","bots","watch","profile","watchlist","cloud","journal",
 "exchange","quant","membership","portfolio","risk","asset",
];
const RUN_ID=/^[A-Za-z0-9_-]{1,128}$/;
// Static Render and SSR routers can normalize the same account page with a
// trailing slash. Treat only these two exact paths as the protected workspace.
export function isChartsAccountPath(pathname:string):boolean{
 return pathname==="/account"||pathname==="/account/";
}
export function readAccountTab(search:string):ChartsAccountTab{
 const views=new URLSearchParams(search).getAll("view");
 const candidate=views[0];
 return views.length===1&&candidate!==undefined&&
  ACCOUNT_VIEWS.includes(candidate as ChartsAccountTab)
  ?candidate as ChartsAccountTab:"overview";
}
export function readAccountRun(search:string):string|null{
 const query=new URLSearchParams(search);
 const runs=query.getAll("run");
 const candidate=runs[0];
 return readAccountTab(search)==="bots"&&runs.length===1&&
  candidate!==undefined&&RUN_ID.test(candidate)
  ?candidate:null;
}
export function readBotMode(search:string):ChartsBotMode{
 const params=new URLSearchParams(search);
 const values=params.getAll("mode");
 return readAccountTab(search)==="bots"&&values.length===1&&values[0]==="live"
  ?"live":"paper";
}
export function readAccountPaperStrategy(search:string):PaperStrategy|null{
 const strategies=new URLSearchParams(search).getAll("strategy");
 return readAccountTab(search)==="bots"&&readBotMode(search)==="paper"&&
  !readAccountRun(search)&&strategies.length===1
  ?PAPER_STRATEGIES.find(strategy=>strategy===strategies[0])??null:null;
}
export function accountHref(view:ChartsAccountTab,run?:string|null,botMode:ChartsBotMode="paper",strategy?:string|null):string{
 const query=new URLSearchParams();
 if(view!=="overview")query.set("view",view);
 if(view==="bots"&&run&&RUN_ID.test(run)&&botMode==="paper")query.set("run",run);
 if(view==="bots"&&botMode==="paper"&&!query.has("run")&&strategy&&PAPER_STRATEGIES.some(value=>value===strategy))
  query.set("strategy",strategy);
 if(view==="bots"&&botMode==="live")query.set("mode","live");
 return "/account"+(query.size?"?"+query.toString():"");
}
export function accountAssetHref(symbol: string, interval: string): string | null {
 const chart = chartLinkForMarketContext(symbol, interval);
 return chart ? "/account?view=asset&" + chart.slice(chart.indexOf("?") + 1) : null;
}

function accountReturn(search: string): string {
 const tab = readAccountTab(search);
 const symbol = readRequestedChartMarket(search);
 const interval = readRequestedChartInterval(search);
 if (tab === "asset" && symbol && interval) return accountAssetHref(symbol, interval) ?? "/account";
 return accountHref(tab,readAccountRun(search),readBotMode(search),readAccountPaperStrategy(search));
}

/** OTP returns only to explicit account tabs, billing SKUs and the support inbox.
 * Restrict the destination to the same site and approved query parameters.
 * The billing route independently checks server readiness, auth and entitlements.
 */
export function safeAuthReturn(pathname:string,search:string):string{
 const params=new URLSearchParams(search);
 const requested=params.getAll("returnTo");
 const raw=requested[0];
 if(requested.length===1&&raw!==undefined){
  if(raw.startsWith("/")&&!raw.startsWith("//")&&!raw.includes("\\")&&!raw.includes("#")){
   const target=new URL(raw,"https://veto.local");
   if(target.origin==="https://veto.local"){
    if(isChartsAccountPath(target.pathname))
     return accountReturn(target.search);
    if(target.pathname==="/veto-charts"){
     const market=readRequestedChartMarket(target.search),interval=readRequestedChartInterval(target.search);
     if(!target.search)return "/veto-charts";
     if(market&&interval)return chartLinkForMarketContext(market,interval)??"/account";
    }
    if (target.pathname === "/telegram" && target.search === "?view=link") return "/telegram?view=link";
    if (target.pathname === "/support" && target.search === "?view=requests") return "/support?view=requests";
    if(target.pathname==="/billing"){
     const invoice=readChartsInvoiceId(target.search);
     if(invoice)return "/billing?orderId="+invoice;
     const plans=target.searchParams.getAll("plan");
     const cycles=target.searchParams.getAll("cycle");
     const plan=plans[0],cycle=cycles[0]??"monthly";
     if(plans.length===1&&cycles.length<=1&&
       (plan==="PLUS"||plan==="PRO"||plan==="HELIX")&&
       (cycle==="monthly"||cycle==="annual")&&
       (plan!=="HELIX"||cycle==="monthly"))
      return "/billing?plan="+plan+"&cycle="+cycle;
    }
   }
  }
 }
 return isChartsAccountPath(pathname)
  ?accountReturn(search)
  :"/account";
}
