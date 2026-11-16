/**
 * Safe, shareable VETO Charts account sections and post-auth destinations.
 * These are navigation hints only: Paper run and membership ownership are
 * still enforced by their server-side read/ledger APIs.
 */
export type ChartsAccountTab="overview"|"bots"|"watch"|"profile"|
  "watchlist"|"cloud"|"journal"|"exchange"|"quant"|"membership";

const ACCOUNT_VIEWS:ReadonlyArray<ChartsAccountTab>=[
 "overview","bots","watch","profile","watchlist","cloud","journal",
 "exchange","quant","membership",
];
const RUN_ID=/^[A-Za-z0-9_-]{1,128}$/;
export function readAccountTab(search:string):ChartsAccountTab{
 const views=new URLSearchParams(search).getAll("view");
 return views.length===1&&ACCOUNT_VIEWS.includes(views[0] as ChartsAccountTab)
  ?views[0] as ChartsAccountTab:"overview";
}
export function readAccountRun(search:string):string|null{
 const query=new URLSearchParams(search);
 const runs=query.getAll("run");
 return readAccountTab(search)==="bots"&&runs.length===1&&RUN_ID.test(runs[0])
  ?runs[0]:null;
}
export function accountHref(view:ChartsAccountTab,run?:string|null):string{
 const query=new URLSearchParams();
 if(view!=="overview")query.set("view",view);
 if(view==="bots"&&run&&RUN_ID.test(run))query.set("run",run);
 return "/account"+(query.size?"?"+query.toString():"");
}
/** Only explicit account tabs and exact monthly/annual billing SKUs may be
 * navigated to following OTP. This must never become an open redirect.
 * The billing route independently checks server readiness, auth and entitlements.
 */
export function safeAuthReturn(pathname:string,search:string):string{
 const params=new URLSearchParams(search);
 const requested=params.getAll("returnTo");
 if(requested.length===1){
  const raw=requested[0];
  if(raw.startsWith("/")&&!raw.startsWith("//")&&!raw.includes("\\")&&!raw.includes("#")){
   const target=new URL(raw,"https://veto.local");
   if(target.origin==="https://veto.local"){
    if(target.pathname==="/account")
     return accountHref(readAccountTab(target.search),readAccountRun(target.search));
    if(target.pathname==="/billing"){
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
 return pathname==="/account"
  ?accountHref(readAccountTab(search),readAccountRun(search))
  :"/account";
}
