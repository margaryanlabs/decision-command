import {useMemo, useState} from "react";
import {Area, AreaChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis} from "recharts";
import {ArrowUpRight, BookOpen, ChartNoAxesCombined, CirclePlus, Copy, Layers3, ShieldAlert, Trash2} from "lucide-react";
import {publicPortfolioRiskPreview,publicScenarioStressPreview} from "@/domain/veto-public-risk-desk";
import {publicTradeJournalPreview} from "@/domain/veto-public-journal-perp";

type Side="LONG"|"SHORT";
type Panel="scenario"|"portfolio"|"journal";
type PositionInput={
  id:number;symbol:string;side:Side;entry:string;stop:string;positionUsd:string;estimatedRoundTripCostPct:string;
};
const samplePositions:PositionInput[]=[
 {id:1,symbol:"BTC",side:"LONG",entry:"70000",stop:"68000",positionUsd:"1000",estimatedRoundTripCostPct:"0.2"},
 {id:2,symbol:"ETH",side:"LONG",entry:"3000",stop:"2850",positionUsd:"800",estimatedRoundTripCostPct:"0.2"},
];
const num=(value:string)=>value.trim()===""?NaN:Number(value);
const maybeNum=(value:string)=>value.trim()===""?undefined:Number(value);
const fmtUsd=(value:number|null|undefined)=>typeof value==="number"&&Number.isFinite(value)?
  new Intl.NumberFormat("en-US",{style:"currency",currency:"USD",maximumFractionDigits:2}).format(value):"Unknown";
const fmtPct=(value:number|null|undefined)=>typeof value==="number"&&Number.isFinite(value)?value.toFixed(2)+"%":"Unknown";
const inputStyle="h-11 w-full min-w-0 rounded-xl border border-white/15 bg-[#090b0e] px-3 text-sm text-white tabular-nums outline-none focus:border-[#ff7965] focus-visible:ring-2 focus-visible:ring-[#ff553d]/25";
const buttonStyle="min-h-11 rounded-xl border border-white/15 px-4 text-xs font-semibold text-white/70 transition hover:border-white/40 hover:text-white";
function Input({label,value,onChange,help,type="number"}:{
 label:string;value:string;onChange:(value:string)=>void;help?:string;type?:"number"|"text"
}) {
 return <label className="block min-w-0">
  <span className="mb-2 block text-[11px] font-semibold text-white/65">{label}</span>
  <input className={inputStyle} type={type} step={type==="number"?"any":undefined}
    inputMode={type==="number"?"decimal":"text"} value={value} onChange={e=>onChange(e.currentTarget.value)}
    placeholder="Not specified" />
  {help?<span className="mt-1 block text-[10px] leading-5 text-white/40">{help}</span>:null}
 </label>;
}
function Figure({label,value,emphasis=false}:{
 label:string;value:string;emphasis?:boolean
}) {
 return <div className={`rounded-2xl border p-4 ${emphasis?"border-[#ff553d]/30 bg-[#ff553d]/[.07]":"border-white/10 bg-black/20"}`}>
  <span className="text-[11px] text-white/55">{label}</span>
  <p className={`mt-2 break-words text-xl font-semibold tabular-nums sm:text-2xl ${emphasis?"text-[#ff866f]":"text-white"}`}>{value}</p>
 </div>;
}
function Notice({children}:{children:React.ReactNode}) {
 return <div className="mt-5 flex gap-2 rounded-xl border border-white/10 bg-white/[.025] p-4 text-xs leading-6 text-white/60">
  <ShieldAlert aria-hidden className="mt-1 h-4 w-4 shrink-0 text-[#ff7860]"/><span>{children}</span>
 </div>;
}
function CopyButton({value}:{value:string|null}) {
 const [copied,setCopied]=useState(false);
 return <button type="button" disabled={!value}
  className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-xl border border-white/20 px-4 text-xs font-semibold text-white/80 hover:border-[#ff7965] disabled:opacity-35"
  onClick={async()=>{
   if(!value)return;
   try{await navigator.clipboard.writeText(value);setCopied(true);}
   catch{setCopied(false);}
  }}>
  <Copy aria-hidden className="h-4 w-4"/>{copied?"Copied for ChatGPT":"Copy analysis for ChatGPT"}
 </button>;
}
function ScenarioPanel(){
 const [side,setSide]=useState<Side>("LONG");
 const [entry,setEntry]=useState("70000");
 const [notional,setNotional]=useState("1000");
 const [equity,setEquity]=useState("5000");
 const [costs,setCosts]=useState("0.2");
 const [shocks,setShocks]=useState("-20, -10, -5, 0, 5, 10, 20");
 const preview=useMemo(()=>{
  const parsed=shocks.split(",").map(x=>Number(x.trim()));
  if(shocks.trim()===""||parsed.some(x=>!Number.isFinite(x)))return null;
  return publicScenarioStressPreview({
   side,entry:num(entry),positionUsd:num(notional),shocksPct:parsed,
   accountEquityUsd:maybeNum(equity),estimatedRoundTripCostPct:maybeNum(costs)
  });
 },[side,entry,notional,equity,costs,shocks]);
 const data=preview?.scenarios??[];
 const hasCosts=preview?.estimatedRoundTripCostPct!==null;
 const points=data.map(row=>({
  label:row.shockFromEntryPct+"%",
  shock:row.shockFromEntryPct,
  price:row.scenarioPrice,
  gross:row.grossPnlUsd,
  result:hasCosts?row.netPnlWithAssumedCostsUsd:row.grossPnlUsd,
 }));
 const results=data.map(row=>row.netPnlWithAssumedCostsUsd??row.grossPnlUsd);
 const min=results.length?Math.min(...results):null,max=results.length?Math.max(...results):null;
 const summary=preview?
  "VETO scenario stress (illustrative, USER-PROVIDED, not live)\n"+
  `${side} entry ${entry}, notional ${notional}, equity ${equity||"unknown"}, user-assumed round-trip costs ${costs||"unknown"}%.\n`+
  data.map(x=>`Shock ${x.shockFromEntryPct}% => price ${x.scenarioPrice}, gross PnL ${x.grossPnlUsd} USD, PnL after assumed costs ${x.netPnlWithAssumedCostsUsd??"unknown"} USD`).join("\n")+
  "\nNot a price forecast, backtest, or VETO trading decision.":"";
 return <div className="grid gap-5 lg:grid-cols-[.8fr_1.2fr]">
  <div className="rounded-[22px] border border-white/10 bg-[#101217] p-5 sm:p-7">
   <h3 className="text-xl font-semibold">Build your price-shock model</h3>
   <p className="mt-2 text-xs leading-6 text-white/45">Change the numbers. Examples are fictional, not exchange quotes.</p>
   <div className="mt-5 flex gap-2">
    {(["LONG","SHORT"] as const).map(s=><button key={s} type="button" aria-pressed={side===s}
      onClick={()=>setSide(s)} className={`min-h-10 rounded-xl border px-4 text-xs font-semibold ${side===s?"border-[#ff553d] bg-[#ff553d]/15 text-[#ff8d76]":"border-white/15 text-white/60"}`}>{s}</button>)}
   </div>
   <div className="mt-5 grid gap-4 sm:grid-cols-2">
    <Input label="Entry price ($)" value={entry} onChange={setEntry}/>
    <Input label="Position notional ($)" value={notional} onChange={setNotional}/>
    <Input label="Account equity ($, optional)" value={equity} onChange={setEquity}/>
    <Input label="Assumed total costs (%, optional)" value={costs} onChange={setCosts}/>
    <div className="sm:col-span-2"><Input label="Hypothetical price shocks (%) — comma separated" type="text" value={shocks} onChange={setShocks}
      help="From entry. Allowed range: above −100% up to +1000%. No assigned probabilities."/></div>
   </div>
   <Notice>This is a deterministic, constant-quantity linear illustration. It does not calculate liquidation, inverse contracts, slippage gaps or funding. Values stay in this browser.</Notice>
  </div>
  <div className="min-w-0 rounded-[22px] border border-white/10 bg-[#101217] p-5 sm:p-7">
   <div className="text-[10px] font-bold tracking-[.2em] text-[#ff7860]">SCENARIO ENGINE / HYPOTHETICAL</div>
   <h3 className="mt-3 text-2xl font-semibold">What happens to the P&amp;L?</h3>
   {!preview?<p role="alert" className="mt-6 rounded-xl border border-[#ff553d]/30 p-4 text-sm text-white/70">Enter a valid positive entry and notional, unique comma-separated shocks, and costs between 0% and 20%.</p>:<>
    <div className="mt-5 grid grid-cols-2 gap-3">
     <Figure label="Worst modeled outcome" value={fmtUsd(min)} emphasis/>
     <Figure label="Best modeled outcome" value={fmtUsd(max)}/>
    </div>
    <div className="mt-5 h-[250px] w-full sm:h-[290px]" aria-label="Modeled PnL across specified price shocks">
     <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={points} margin={{top:12,right:15,left:-10,bottom:5}}>
       <defs><linearGradient id="veto-scenario-fill" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#ff553d" stopOpacity={0.26}/>
        <stop offset="100%" stopColor="#ff553d" stopOpacity={0.02}/>
       </linearGradient></defs>
       <CartesianGrid vertical={false} stroke="#34373d" strokeDasharray="4 6"/>
       <XAxis dataKey="label" tick={{fill:"#92959e",fontSize:10}} axisLine={false} tickLine={false}/>
       <YAxis tick={{fill:"#92959e",fontSize:10}} axisLine={false} tickLine={false} width={65}/>
       <Tooltip contentStyle={{backgroundColor:"#13161b",border:"1px solid #383c44",borderRadius:12,color:"#f2f2f2"}}
        formatter={value=>[fmtUsd(Number(value)),hasCosts?"P&L after assumed costs":"Gross P&L"]} labelFormatter={l=>`Price shock: ${l}`}/>
       <ReferenceLine y={0} stroke="#777b82" strokeDasharray="3 4"/>
       <Area type="linear" dataKey="result" stroke="#ff6b55" strokeWidth={2.5} fill="url(#veto-scenario-fill)" dot={{r:3,fill:"#ff6b55"}} activeDot={{r:5}}/>
      </AreaChart>
     </ResponsiveContainer>
    </div>
    <div className="mt-4 overflow-x-auto rounded-xl border border-white/10">
     <table className="w-full min-w-[410px] text-left text-xs">
      <thead className="bg-white/[.04] text-white/55"><tr><th className="p-3">Shock</th><th className="p-3">Scenario price</th><th className="p-3">Gross P&amp;L</th><th className="p-3">After assumed costs</th></tr></thead>
      <tbody>{data.map(row=><tr key={row.shockFromEntryPct} className="border-t border-white/[.07]">
       <td className="p-3 tabular-nums">{row.shockFromEntryPct}%</td><td className="p-3 tabular-nums">{fmtUsd(row.scenarioPrice)}</td>
       <td className="p-3 tabular-nums">{fmtUsd(row.grossPnlUsd)}</td><td className="p-3 tabular-nums">{fmtUsd(row.netPnlWithAssumedCostsUsd)}</td>
      </tr>)}</tbody>
     </table>
    </div>
    <CopyButton value={summary}/>
   </>}
  </div>
 </div>;
}
function PortfolioPanel() {
 const [positions,setPositions]=useState<PositionInput[]>(samplePositions);
 const [equity,setEquity]=useState("5000");
 const [budget,setBudget]=useState("2");
 const [nextId,setNextId]=useState(3);
 const update=(id:number,key:Exclude<keyof PositionInput,"id">,value:string)=>{
  setPositions(old=>old.map(row=>row.id===id?{...row,[key]:value}:row));
 };
 const preview=useMemo(()=>publicPortfolioRiskPreview({
  positions:positions.map(({symbol,side,entry,stop,positionUsd,estimatedRoundTripCostPct})=>({
   symbol,side,entry:num(entry),stop:num(stop),positionUsd:num(positionUsd),
   estimatedRoundTripCostPct:maybeNum(estimatedRoundTripCostPct),
  })),accountEquityUsd:maybeNum(equity),maxAccountRiskPct:maybeNum(budget)
 }),[positions,equity,budget]);
 const over=preview?.assessment==="USER_BUDGET_EXCEEDED";
 const summary=preview?
  "VETO portfolio stress (USER INPUT, no account connection, not VaR)\n"+
  positions.map(p=>`${p.symbol} ${p.side}: entry ${p.entry}, stop ${p.stop}, notional ${p.positionUsd}, assumed costs ${p.estimatedRoundTripCostPct||"unknown"}%`).join("\n")+
  `\nEquity ${equity||"unknown"}, budget ${budget||"unknown"}%, gross notionals ${preview.grossNotionalUsd} USD, simultaneous gross stop losses ${preview.hypotheticalGrossSimultaneousStopLossUsd} USD, loss after assumed costs ${preview.hypotheticalSimultaneousStopLossWithCostsUsd??"unknown"} USD.\nNo live quotes, no maximum loss guarantee, no VETO trade admission.`:"";
 return <div className="grid gap-5 lg:grid-cols-[1.2fr_.8fr]">
  <div className="min-w-0 rounded-[22px] border border-white/10 bg-[#101217] p-5 sm:p-7">
   <h3 className="text-xl font-semibold">Your hypothetical positions</h3>
   <p className="mt-2 text-xs leading-6 text-white/45">Modify fictional examples or enter your own non-identifying position details. No exchange connection.</p>
   <div className="mt-5 grid grid-cols-2 gap-3">
    <Input label="Account equity ($, optional)" value={equity} onChange={setEquity}/>
    <Input label="Your risk budget (% equity, optional)" value={budget} onChange={setBudget}/>
   </div>
   <div className="mt-5 space-y-3">
    {positions.map((p,index)=><div key={p.id} className="rounded-2xl border border-white/10 bg-black/20 p-4">
     <div className="mb-4 flex items-center justify-between gap-2">
      <span className="text-[11px] font-bold uppercase tracking-[.12em] text-[#ff866f]">Position {index+1}</span>
      <button aria-label={`Remove position ${index+1}`} type="button" disabled={positions.length===1} onClick={()=>setPositions(rows=>rows.filter(x=>x.id!==p.id))}
       className="inline-flex min-h-9 items-center gap-1 rounded-lg px-3 text-xs text-white/55 hover:bg-white/10 disabled:opacity-30"><Trash2 className="h-3.5 w-3.5"/>Remove</button>
     </div>
     <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      <Input label="Symbol" type="text" value={p.symbol} onChange={v=>update(p.id,"symbol",v.toUpperCase())}/>
      <label className="block"><span className="mb-2 block text-[11px] font-semibold text-white/65">Direction</span>
       <select aria-label={`Direction position ${index+1}`} className={inputStyle} value={p.side} onChange={e=>update(p.id,"side",e.target.value)}>
        <option value="LONG">LONG</option><option value="SHORT">SHORT</option>
       </select>
      </label>
      <Input label="Notional ($)" value={p.positionUsd} onChange={v=>update(p.id,"positionUsd",v)}/>
      <Input label="Entry ($)" value={p.entry} onChange={v=>update(p.id,"entry",v)}/>
      <Input label="Stop ($)" value={p.stop} onChange={v=>update(p.id,"stop",v)}/>
      <Input label="Assumed costs (%, opt.)" value={p.estimatedRoundTripCostPct} onChange={v=>update(p.id,"estimatedRoundTripCostPct",v)}/>
     </div>
    </div>)}
   </div>
   <button type="button" className={`mt-4 inline-flex items-center gap-2 ${buttonStyle}`} disabled={positions.length>=15}
    onClick={()=>{setPositions(rows=>[...rows,{id:nextId,symbol:"SOL",side:"LONG",entry:"150",stop:"140",positionUsd:"500",estimatedRoundTripCostPct:""}]);setNextId(x=>x+1);}}>
    <CirclePlus className="h-4 w-4"/>Add position ({positions.length}/15)
   </button>
  </div>
  <div className="min-w-0 rounded-[22px] border border-white/10 bg-[#101217] p-5 sm:p-7">
   <div className="text-[10px] font-bold tracking-[.2em] text-[#ff7860]">POSITION EXPOSURE / NOT VAR</div>
   <h3 className="mt-3 text-2xl font-semibold">Portfolio stress</h3>
   {!preview?<p role="alert" className="mt-6 rounded-xl border border-[#ff553d]/25 p-4 text-sm leading-7 text-white/70">Every position needs an uppercase ticker, valid entry/stop direction and a positive USD notional. Costs must be 0–20% if provided.</p>:<>
    <div className="mt-5 grid grid-cols-2 gap-3">
     <Figure label="Gross exposure" value={fmtUsd(preview.grossNotionalUsd)}/>
     <Figure label="Gross simultaneous-stop loss" value={fmtUsd(preview.hypotheticalGrossSimultaneousStopLossUsd)} emphasis/>
     <Figure label="Loss with entered costs" value={fmtUsd(preview.hypotheticalSimultaneousStopLossWithCostsUsd)}/>
     <Figure label="Modeled equity risk incl. costs" value={fmtPct(preview.accountStopRiskWithCostsPct)}/>
    </div>
    {typeof preview.maxAccountRiskPct==="number"?<div className={`mt-5 rounded-xl border p-4 text-sm ${over?"border-[#ff553d]/50 bg-[#ff553d]/[.08] text-[#ff997e]":"border-white/10 bg-white/[.02] text-white/70"}`}>
     {over?"Modeled risk exceeds your stated limit.":"Budget comparison is not an approval."} {preview.allRoundTripCostsProvided?"All position cost assumptions supplied.":"One or more cost assumptions missing; risk after costs is unknown."}
    </div>:null}
    <div className="mt-5 overflow-x-auto rounded-xl border border-white/10">
     <table className="w-full min-w-[330px] text-left text-xs">
      <thead className="bg-white/[.04] text-white/55"><tr><th className="p-3">Asset</th><th className="p-3">Side</th><th className="p-3">Notional</th><th className="p-3">Stop loss</th></tr></thead>
      <tbody>{preview.positions.map((row,index)=><tr key={index} className="border-t border-white/[.07]">
       <td className="p-3 font-semibold">{row.symbol}</td><td className="p-3">{row.side}</td>
       <td className="p-3 tabular-nums">{fmtUsd(row.positionUsd)}</td>
       <td className="p-3 tabular-nums">{fmtUsd(row.hypotheticalGrossStopLossUsd)}</td>
      </tr>)}</tbody>
     </table>
    </div>
    <Notice>Simultaneous stops are an accounting scenario, NOT portfolio VaR or a maximum possible loss. Correlation, gaps, funding and liquidation may invalidate modeled fills.</Notice>
    <CopyButton value={summary}/>
   </>}
  </div>
 </div>;
}
function JournalPanel(){
 const [pnl,setPnl]=useState("100, -50, 0, 150, -100");
 const [equity,setEquity]=useState("5000");
 const [risk,setRisk]=useState("");
 const preview=useMemo(()=>{
  if(pnl.trim()==="")return null;
  const values=pnl.split(/[\n,;]+/).map(v=>v.trim()).filter(Boolean);
  if(values.length<1||values.some(v=>!Number.isFinite(Number(v))))return null;
  const initialRisk=maybeNum(risk);
  return publicTradeJournalPreview({
   trades:values.map(v=>({netPnlUsd:Number(v),...(initialRisk===undefined?{}:{initialRiskUsd:initialRisk})})),
   initialEquityUsd:maybeNum(equity),
  });
 },[pnl,equity,risk]);
 const equityPoints=preview?.closeToCloseEquityPathUsd?.map((value,index)=>({trade:index+1,equity:value}))??[];
 const summary=preview?
  `VETO hypothetical closed-trade journal (USER INPUT, NOT VERIFIED HISTORY)\nNet PnLs: ${pnl}\n`+
  `N=${preview.tradeCount}, win rate=${preview.winRatePct}%, expectancy=${preview.expectancyUsdPerTrade} USD, profit factor=${preview.profitFactor??"unavailable"}, max close-to-close DD=${preview.closeToCloseMaxDrawdownPct??"unavailable"}%. No predictive edge proven.`:"";
 return <div className="grid gap-5 lg:grid-cols-[.8fr_1.2fr]">
  <div className="rounded-[22px] border border-white/10 bg-[#101217] p-5 sm:p-7">
   <h3 className="text-xl font-semibold">Analyze closed-trade outcomes</h3>
   <p className="mt-2 text-xs leading-6 text-white/45">Paste signed net USD realized P&amp;Ls, ordered by close time. Use fictional examples or anonymized amounts only.</p>
   <label className="mt-5 block"><span className="mb-2 block text-[11px] font-semibold text-white/65">Net realized P&amp;L per closed trade (comma/newline separated)</span>
    <textarea value={pnl} onChange={e=>setPnl(e.currentTarget.value)} rows={5} maxLength={4000}
      className="w-full rounded-xl border border-white/15 bg-[#090b0e] p-4 text-sm leading-7 text-white outline-none focus:border-[#ff7965]" />
   </label>
   <div className="mt-4 grid grid-cols-2 gap-3">
    <Input label="Initial equity ($, optional)" value={equity} onChange={setEquity} help="For close-to-close drawdown only."/>
    <Input label="Risk ($ each trade, optional)" value={risk} onChange={setRisk} help="Use only if the same original risk applied to every trade."/>
   </div>
   <Notice>Closed trades only; use NET realized P&amp;L inclusive of fees if known. Trade ordering matters. No client records are uploaded or stored.</Notice>
  </div>
  <div className="min-w-0 rounded-[22px] border border-white/10 bg-[#101217] p-5 sm:p-7">
   <div className="text-[10px] font-bold tracking-[.2em] text-[#ff7860]">DESCRIPTIVE STATISTICS / NOT ALPHA</div>
   <h3 className="mt-3 text-2xl font-semibold">Trade journal intelligence</h3>
   {!preview?<p role="alert" className="mt-6 rounded-xl border border-[#ff553d]/25 p-4 text-sm text-white/70">Enter 1–100 valid signed USD outcomes and, optionally, positive initial equity / initial risk.</p>:<>
    <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
     <Figure label="Net P&amp;L" value={fmtUsd(preview.netPnlUsd)} emphasis/>
     <Figure label="Win rate" value={fmtPct(preview.winRatePct)}/>
     <Figure label="Expectancy per trade" value={fmtUsd(preview.expectancyUsdPerTrade)}/>
     <Figure label="Profit factor" value={preview.profitFactor===null?"Unknown":preview.profitFactor.toFixed(2)+"×"}/>
     <Figure label="Close-to-close max DD" value={fmtPct(preview.closeToCloseMaxDrawdownPct)}/>
     <Figure label="Sample size" value={String(preview.tradeCount)+" trades"}/>
    </div>
    {equityPoints.length>0?<div className="mt-6 h-[220px] sm:h-[250px]" aria-label="Illustrative close-to-close equity path">
     <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={equityPoints} margin={{top:8,right:14,left:-10,bottom:5}}>
       <defs><linearGradient id="veto-journal-fill" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#ff553d" stopOpacity={0.2}/>
        <stop offset="100%" stopColor="#ff553d" stopOpacity={0.01}/>
       </linearGradient></defs>
       <CartesianGrid vertical={false} stroke="#34373d" strokeDasharray="4 6"/>
       <XAxis dataKey="trade" tick={{fill:"#999ca4",fontSize:10}} axisLine={false} tickLine={false}/>
       <YAxis tick={{fill:"#999ca4",fontSize:10}} width={65} axisLine={false} tickLine={false}/>
       <Tooltip contentStyle={{backgroundColor:"#13161b",border:"1px solid #383c44",borderRadius:12,color:"#f2f2f2"}}
        formatter={value=>[fmtUsd(Number(value)),"Modeled equity"]}/>
       <Area type="linear" dataKey="equity" stroke="#ff6b55" strokeWidth={2.5} fill="url(#veto-journal-fill)"/>
      </AreaChart>
     </ResponsiveContainer>
    </div>:null}
    <div className="mt-4 text-xs leading-6 text-white/60">Wins: {preview.wins} · Losses: {preview.losses} · Breakevens: {preview.breakevens} · Avg R: {preview.averageRMultiple??"Unknown"}</div>
    <Notice>History here is user-entered and unverified. This cannot establish a profitable strategy. Close-to-close drawdown excludes intratrade and open-position losses; small samples are especially unreliable.</Notice>
    <CopyButton value={summary}/>
   </>}
  </div>
 </div>;
}
export function VetoRiskDeskExtras() {
 const [panel,setPanel]=useState<Panel>("scenario");
 const tabs=[
  {id:"scenario" as const,label:"Price scenarios",icon:ChartNoAxesCombined},
  {id:"portfolio" as const,label:"Portfolio risk",icon:Layers3},
  {id:"journal" as const,label:"Trade journal",icon:BookOpen},
 ];
 return <section id="decision-desk" aria-labelledby="veto-extra-desk" className="mt-20 scroll-mt-24">
  <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
   <div className="max-w-3xl">
    <div className="text-[11px] font-bold uppercase tracking-[.19em] text-[#ff7965]">VETO / DECISION DESK</div>
    <h2 id="veto-extra-desk" className="mt-3 text-[clamp(2rem,5vw,3.9rem)] font-semibold leading-[1.05] tracking-[-.06em]">Go beyond one trade.</h2>
    <p className="mt-3 text-sm leading-7 text-white/55">Three more real, interactive analytical workspaces using the same deterministic calculations as our public MCP tools. Everything you enter stays in this browser.</p>
   </div>
   <a href="https://chatgpt.com/plugins/plugins_6accd8b07ef881918fa48749917949ad" target="_blank" rel="noopener noreferrer"
    className="inline-flex min-h-11 items-center gap-2 self-start rounded-xl border border-white/15 px-4 text-xs font-semibold text-white/70 hover:border-white/40">
    ChatGPT VETO plugin <ArrowUpRight aria-hidden className="h-4 w-4"/>
   </a>
  </div>
  <div role="tablist" aria-label="Decision desk mode" className="mt-8 flex flex-wrap gap-2 rounded-xl bg-[#101217] p-2">
   {tabs.map(t=><button key={t.id} type="button" role="tab" id={`veto-tab-${t.id}`} aria-controls={`veto-panel-${t.id}`}
    aria-selected={panel===t.id} onClick={()=>setPanel(t.id)}
    className={`inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg px-3 text-xs font-semibold transition-colors sm:text-sm ${panel===t.id?"bg-[#ff553d] text-[#0b0b0c]":"text-white/60 hover:bg-white/[.05] hover:text-white"}`}>
    <t.icon aria-hidden className="h-4 w-4"/>{t.label}
   </button>)}
  </div>
  <div role="tabpanel" id={`veto-panel-${panel}`} aria-labelledby={`veto-tab-${panel}`} className="mt-5">
   {panel==="scenario"?<ScenarioPanel/>:panel==="portfolio"?<PortfolioPanel/>:<JournalPanel/>}
  </div>
  <p className="mt-5 text-xs leading-6 text-white/40">Educational illustrations only; no live exchange prices, model probabilities, trade execution or trade authorization. All calculations run locally in your browser; nothing is saved to a server.</p>
 </section>;
}
