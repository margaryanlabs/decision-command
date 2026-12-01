/** Owner-bound, read-only explanation of the true VETO governed PAPER chain. */
export type PaperBlockerCode =
  |"BOT_CONTROL_NOT_PAPER"|"PAPER_PORTFOLIO_NOT_BOUND"
  |"TRADE_ADMISSION_STALE"|"TRADE_ADMISSION_WAIT"
  |"PAPER_ALLOCATION_MISSING"|"PAPER_ALLOCATION_VETO"
  |"PAPER_ROUTE_MISSING"|"PAPER_ROUTE_NOT_EXECUTABLE"
  |"PAPER_GOVERNOR_STALE"|"PAPER_GOVERNOR_WAIT"
  |"PAPER_EXECUTION_GATE_STILL_REQUIRED";
export type PaperAssetDiagnostic={
  symbol:string;direction:string|null;admission_action:string|null;
  candidate_action:string|null;admission_at:string|null;admission_expires_at:string|null;
  net_edge_bps:number|null;required_edge_bps:number|null;
  hard_vetoes:string[];review_reasons:string[];
  governor_state:string|null;governor_at:string|null;
  allocation_state:string|null;allocation_at:string|null;
  route_state:string|null;route_at:string|null;
  blocker:PaperBlockerCode;
};
export type GovernedPaperBlockers={
 protocol:"GOVERNED_PAPER_BLOCKERS_V1";
 observed_at:string;status:"NO_ACTIVE_PORTFOLIO"|"GOVERNOR_STALE"|"GOVERNOR_CYCLES_FRESH";
 global_blocker:"NO_ACTIVE_PORTFOLIO"|"BOT_CONTROL_NOT_PAPER"|"PAPER_PORTFOLIO_NOT_BOUND"|"PAPER_GOVERNOR_STALE"|"NO_GLOBAL_VETO_CONFIRMED";
 mode:string|null;kill_switch:boolean|null;paper_binding_active:boolean;
 binding_issue:"NO_ACTIVE_PORTFOLIO"|"MISSING"|"DISABLED"|"NOT_BOUND_TO_ACCOUNT"|"STALE_PORTFOLIO_EPOCH"|"AUTHORITY_INVALID"|"ACTIVE";
 last_governed_cycle_at:string|null;
 allocation_count:number;route_count:number;assets:PaperAssetDiagnostic[];
 execution_authority:false;live_execution_authority:false;
};
const obj=(v:unknown):v is Record<string,unknown>=>typeof v==="object"&&v!==null&&!Array.isArray(v);
const dateOrNull=(v:unknown)=>v===null||typeof v==="string"&&Number.isFinite(Date.parse(v));
const isNumberOrNull=(v:unknown)=>v===null||typeof v==="number"&&Number.isFinite(v);
const names=new Set<PaperBlockerCode>([
 "BOT_CONTROL_NOT_PAPER","PAPER_PORTFOLIO_NOT_BOUND",
 "TRADE_ADMISSION_STALE","TRADE_ADMISSION_WAIT","PAPER_ALLOCATION_MISSING",
 "PAPER_ALLOCATION_VETO","PAPER_ROUTE_MISSING","PAPER_ROUTE_NOT_EXECUTABLE",
 "PAPER_GOVERNOR_STALE","PAPER_GOVERNOR_WAIT","PAPER_EXECUTION_GATE_STILL_REQUIRED"
]);
export function parseGovernedBlockers(value:unknown):GovernedPaperBlockers|null{
 if(!obj(value))return null;
 const v=value as unknown as GovernedPaperBlockers;
 if(v.protocol!=="GOVERNED_PAPER_BLOCKERS_V1"||
   v.execution_authority!==false||v.live_execution_authority!==false||
   !dateOrNull(v.observed_at)||v.observed_at===null||
   !["NO_ACTIVE_PORTFOLIO","GOVERNOR_STALE","GOVERNOR_CYCLES_FRESH"].includes(v.status)||
   !["NO_ACTIVE_PORTFOLIO","BOT_CONTROL_NOT_PAPER","PAPER_PORTFOLIO_NOT_BOUND","PAPER_GOVERNOR_STALE","NO_GLOBAL_VETO_CONFIRMED"].includes(v.global_blocker)||
   typeof v.paper_binding_active!=="boolean"||
   !["NO_ACTIVE_PORTFOLIO","MISSING","DISABLED","NOT_BOUND_TO_ACCOUNT","STALE_PORTFOLIO_EPOCH","AUTHORITY_INVALID","ACTIVE"].includes(v.binding_issue)||
   !(v.kill_switch===null||typeof v.kill_switch==="boolean")||
   !(v.mode===null||typeof v.mode==="string")||
   !dateOrNull(v.last_governed_cycle_at)||
   !Number.isInteger(v.allocation_count)||v.allocation_count<0||
   !Number.isInteger(v.route_count)||v.route_count<0||
   !Array.isArray(v.assets)||v.assets.length>24)return null;
 for(const x of v.assets){
  if(!obj(x)||typeof x["symbol"]!=="string"||
     typeof x["blocker"]!=="string"||!names.has(x["blocker"] as PaperBlockerCode)||
     !dateOrNull(x["admission_at"])||!dateOrNull(x["admission_expires_at"])||
     !dateOrNull(x["governor_at"])||!dateOrNull(x["allocation_at"])||
     !dateOrNull(x["route_at"])||
     !Array.isArray(x["hard_vetoes"])||!Array.isArray(x["review_reasons"])||
     !x["hard_vetoes"].every(y=>typeof y==="string")||
     !x["review_reasons"].every(y=>typeof y==="string")||
     !isNumberOrNull(x["net_edge_bps"])||!isNumberOrNull(x["required_edge_bps"])
  )return null;
 }
 if(v.status==="NO_ACTIVE_PORTFOLIO"&&(
    v.global_blocker!=="NO_ACTIVE_PORTFOLIO"||v.binding_issue!=="NO_ACTIVE_PORTFOLIO"||v.assets.length>0||
    v.allocation_count!==0||v.route_count!==0
 ))return null;
 return v;
}
/** Fail closed on stale readback even if RPC's database timestamp was fresh. */
export function evaluatePaperBlockerFreshness(v:GovernedPaperBlockers,now=Date.now()){
 const age=now-Date.parse(v.observed_at);
 return Number.isFinite(age)&&age>=-5000&&age<=90000;
}
export function paperBlockerCopy(code:string,ru:boolean){
 const labels:Record<string,[string,string]>={
  NO_ACTIVE_PORTFOLIO:["Нет активного Governed Portfolio","No active governed portfolio"],
  BOT_CONTROL_NOT_PAPER:["Режим VETO или kill switch блокирует исполнение","VETO mode or kill switch blocks execution"],
  PAPER_PORTFOLIO_NOT_BOUND:["Портфель не связан с Governed Engine","Paper portfolio is not bound to governed engine"],
  STALE_PORTFOLIO_EPOCH:["Привязка к старому Paper-счёту: нужна отдельная авторизованная перепривязка","Binding points to a reset paper epoch; an explicit authorized rebind is required"],
  NOT_BOUND_TO_ACCOUNT:["Governed-счёт не привязан к этому аккаунту","Governed portfolio is not bound to this account"],
  AUTHORITY_INVALID:["Неверные ограничения капитала PAPER","Invalid PAPER capital authority flags"],
  MISSING:["Серверная привязка ещё не создана","Server-side paper binding does not exist"],
  DISABLED:["Серверная привязка выключена","Server-side paper binding is disabled"],
  TRADE_ADMISSION_STALE:["Нет свежего допуска рынка","No fresh market admission"],
  TRADE_ADMISSION_WAIT:["VETO отклонил вход — WAIT","VETO rejected entry — WAIT"],
  PAPER_ALLOCATION_MISSING:["Нет расчёта капитала для этого допуска","No risk allocation for this admission"],
  PAPER_ALLOCATION_VETO:["Risk Engine ограничил капитал","Risk engine vetoed allocation"],
  PAPER_ROUTE_MISSING:["Нет маршрута исполнения","Execution route is missing"],
  PAPER_ROUTE_NOT_EXECUTABLE:["Нет подходящего маршрута исполнения","Execution route is not executable"],
  PAPER_GOVERNOR_STALE:["Основной VETO Governor не обновляется","VETO Governor is not writing fresh decisions"],
  PAPER_GOVERNOR_WAIT:["Решение основного VETO — WAIT","Main VETO decision is WAIT"],
  PAPER_EXECUTION_GATE_STILL_REQUIRED:["Нужна независимая проверка Execution Gate","Independent execution gate still required"],
  NO_GLOBAL_VETO_CONFIRMED:["Общего стоп-фактора не выявлено; каждую сделку проверять отдельно",
    "No global blocker detected; each trade still requires its own gate"],
 };
 return labels[code]?.[ru?0:1]??(ru?"Причина не определена":"Unknown blocker");
}
