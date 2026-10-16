/**
 * VETO / PAPER AGENT INTELLIGENCE
 *
 * Audits the existing server-PAPER experiment ledger. No inference about
 * historical regimes from current AI state; no trading authority. Samples are
 * deliberately limited to the rows delivered by the owner-verified RPC.
 */
export type AgentMark = {
  slot: string;price: number;equity_usd: number;decision: string;reason: string;
};
export type AgentFill = {
  id: string;created_at: string;side: string;modeled_price: number;
  qty: number;notional_usd: number;fee_usd: number;realized_pnl_delta: number;reason: string;
};
export type AgentLedger = {
  id:string;symbol:string;strategy:string;
  initial:number;equity:number|null;last_tick:string|null;fees:number;
  marks:AgentMark[];fills:AgentFill[];
};
export type TraceState="LINKED"|"NO_MARK"|"DECISION_MISMATCH";
export type TraceFill=AgentFill&{state:TraceState;linkedMark:AgentMark|null};
export type AgentDossier={
  marks:number;fills:number;closes:number;wins:number;losses:number;
  currentFresh:boolean;currentEquity:number|null;
  runningDays:number|null;
  sampleDrawdownPct:number|null;
  outcomePnlUsd:number;
  sampleFeesUsd:number;
  reportedFeesUsd:number|null;
  winRatePct:number|null;
  avgClosePnlUsd:number|null;
  profitFactor:number|null;
  topWinConcentrationPct:number|null;
  traceLinked:number;traceUnlinked:number;
  observationsGapCount:number;
  latestEvidenceAt:number|null;
  evidenceVerdict:"NO_OBSERVATIONS"|"EARLY_SAMPLE"|"LIMITED_SAMPLE"|"RESEARCH_ONLY";
};

const numeric=(v:unknown):v is number=>typeof v==="number"&&Number.isFinite(v);
const stamp=(v:unknown):number|null=>{
  const n=typeof v==="string"?Date.parse(v):NaN;
  return Number.isFinite(n)&&n>0?n:null;
};
const recent=(at:number|null,now:number,maxAge:number)=>
  at!==null&&numeric(now)&&now-at>=-5000&&now-at<maxAge;
const safeCode=(reason:string)=>String(reason||"UNKNOWN").slice(0,80).toUpperCase()
  .replace(/[^A-Z0-9_]/g,"_");
export function paperAgentReason(code:string,ru:boolean){
 const reasons:Record<string,[string,string]>={
   WARMUP:["Недостаточно исторических наблюдений для сигнала.","Not enough prior observations to establish a signal."],
   NO_CONFIRMED_SIGNAL:["Условия выбранной стратегии пока не выполнены.","Strategy entry criteria were not met."],
   MOMENTUM_4_12:["Краткосрочный импульс подтвердил модельный вход.","Short-term momentum met the paper entry rule."],
   MEAN_BOUNCE:["Цена показала модельный отскок к среднему.","Observed price met the mean-reversion entry condition."],
   BREAKOUT_12:["Цена пересекла проверяемый уровень пробоя.","Observed price crossed the specified breakout threshold."],
   MOMENTUM_REVERSAL:["Импульс изменился; модель закрыла позицию.","Momentum reversed; modeled position was closed."],
   REVERSION_EXIT:["Достигнуто условие выхода к среднему.","Mean-reversion exit condition was reached."],
   BREAKOUT_INVALIDATED:["Условие пробоя больше не подтверждается.","Breakout condition was invalidated."],
   STOP_LOSS:["Модельный защитный уровень был достигнут.","Modeled stop-loss threshold was reached."],
   TAKE_PROFIT:["Модельная цель прибыли была достигнута.","Modeled take-profit threshold was reached."],
   HOLD_POSITION:["Открытая виртуальная позиция удерживается.","The existing virtual position is being held."],
   ENTRY_L2_UNVERIFIED:["Сервер не получил допустимое свежее L2-подтверждение.","Server did not have eligible fresh L2 entry evidence."],
   ENTRY_VOLUME_OR_FUNDING_VETO:["Объём или funding не прошёл ограничение для нового входа.","24h volume or funding breached the new-entry risk limit."],
   LIQUIDITY_OR_FUNDING_VETO:["Ликвидность либо funding не прошли защитную проверку.","Liquidity or funding failed the existing risk guard."],
   RISK_LIMIT:["Превышен лимит размера позиции или наличных средств.","Exposure or available-cash constraint blocked the fill."],
   MAX_12_FILLS_PER_DAY:["Достигнут дневной лимит виртуальных исполнений.","Daily simulated-fill count limit was reached."],
   COOLDOWN_90_SECONDS:["Период ожидания между виртуальными исполнениями.","Cooldown between modeled fills has not elapsed."],
   MAX_DRAWDOWN_HALT:["Превышен порог просадки; эксперимент остановлен.","Drawdown halt threshold was reached."],
   ZERO_EQUITY:["Защитная остановка из-за отсутствия капитала.","Zero-equity safety halt was triggered."],
  };
 return reasons[safeCode(code)]?.[ru?0:1]??(ru?"Серверная причина: ":"Server reason: ")+safeCode(code).replaceAll("_"," ");
}
export function paperAgentTrace(run:AgentLedger,now:number):TraceFill[]{
 const validMarks=new Map<number,AgentMark>();
 for(const m of run.marks){
   const at=stamp(m.slot);
   if(at===null||at>now+5000||!numeric(m.price)||m.price<=0||
      !numeric(m.equity_usd)||m.equity_usd<0)continue;
   validMarks.set(Math.floor(at/60000),m);
 }
 return run.fills.filter(f=>
   typeof f.id==="string"&&stamp(f.created_at)!==null&&
   (stamp(f.created_at)??Infinity)<=now+5000&&["BUY","CLOSE","SELL_SHORT","BUY_TO_COVER"].includes(f.side)
 ).slice(0,120).map(fill=>{
   const key=Math.floor(stamp(fill.created_at)!/60000);
   const mark=validMarks.get(key)??null;
   return {...fill,linkedMark:mark,state:(!mark?"NO_MARK":
     mark.decision===fill.side?"LINKED":"DECISION_MISMATCH") as TraceState};
 }).sort((a,b)=>Date.parse(b.created_at)-Date.parse(a.created_at));
}
export function paperAgentDossier(run:AgentLedger|null,now:number):AgentDossier|null{
 if(!run||!numeric(now))return null;
 const map=new Map<number,{time:number;equity:number}>();
 for(const m of run.marks){
  const time=stamp(m.slot);
  if(time===null||time>now+5000||!numeric(m.price)||m.price<=0||
     !numeric(m.equity_usd)||m.equity_usd<0)continue;
  map.set(time,{time,equity:m.equity_usd});
 }
 const rows=[...map.values()].sort((a,b)=>a.time-b.time);
 let peak:number|null=null,maxDD:number|null=null,gaps=0;
 for(let i=0;i<rows.length;i++){
  const row=rows[i]!;
  peak=peak===null?row.equity:Math.max(peak,row.equity);
  if(peak>0) maxDD=Math.max(maxDD??0,(peak-row.equity)/peak*100);
  if(i>0&&row.time-rows[i-1]!.time>60000)gaps++;
 }
 const fills=run.fills.filter(f=>["BUY","CLOSE","SELL_SHORT","BUY_TO_COVER"].includes(f.side)
   && stamp(f.created_at)!==null && (stamp(f.created_at)??Infinity)<=now+5000
   && numeric(f.modeled_price)&&f.modeled_price>0&&numeric(f.qty)&&f.qty>0
   && numeric(f.fee_usd)&&f.fee_usd>=0&&numeric(f.realized_pnl_delta));
 const closes=fills.filter(f=>f.side==="CLOSE"||f.side==="BUY_TO_COVER");
 const profits=closes.filter(f=>f.realized_pnl_delta>0);
 const losses=closes.filter(f=>f.realized_pnl_delta<0);
 const sumWin=profits.reduce((a,f)=>a+f.realized_pnl_delta,0);
 const sumLoss=losses.reduce((a,f)=>a+f.realized_pnl_delta,0);
 const trace=paperAgentTrace(run,now);
 const tick=stamp(run.last_tick);
 const fresh=recent(tick,now,180000);
 const latest=rows.at(-1)?.time??null;
 const days=rows.length>=2?(rows.at(-1)!.time-rows[0]!.time)/86400000:null;
 const verdict=rows.length===0?"NO_OBSERVATIONS":
   closes.length<10?"EARLY_SAMPLE":
   closes.length<30||days===null||days<7||gaps>0?"LIMITED_SAMPLE":"RESEARCH_ONLY";
 return {
  marks:rows.length,fills:fills.length,closes:closes.length,
  wins:profits.length,losses:losses.length,
  currentFresh:fresh,
  currentEquity:fresh&&numeric(run.equity)&&run.equity>=0?run.equity:null,
  runningDays:days,sampleDrawdownPct:maxDD,
  outcomePnlUsd:closes.reduce((a,f)=>a+f.realized_pnl_delta,0),
  sampleFeesUsd:fills.reduce((a,f)=>a+f.fee_usd,0),
  reportedFeesUsd:numeric(run.fees)&&run.fees>=0?run.fees:null,
  winRatePct:closes.length>=5?profits.length/closes.length*100:null,
  avgClosePnlUsd:closes.length>=5?closes.reduce((a,f)=>a+f.realized_pnl_delta,0)/closes.length:null,
  profitFactor:closes.length>=10&&sumLoss<0?sumWin/Math.abs(sumLoss):null,
  topWinConcentrationPct:profits.length>=3&&sumWin>0?
   Math.max(...profits.map(f=>f.realized_pnl_delta))/sumWin*100:null,
  traceLinked:trace.filter(f=>f.state==="LINKED").length,
  traceUnlinked:trace.filter(f=>f.state!=="LINKED").length,
  observationsGapCount:gaps,latestEvidenceAt:latest,evidenceVerdict:verdict
 };
}
