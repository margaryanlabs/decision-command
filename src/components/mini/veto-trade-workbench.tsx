import { useMemo, useState } from "react";
import { ArrowDownLeft, ArrowRight, ArrowUpRight, Calculator, ChevronDown, Info, ShieldAlert, ShieldCheck, Sparkles, TrendingDown, TrendingUp } from "lucide-react";
import { commandSourceQuote } from "@/domain/command-live-projection";
import { classifyOpportunity } from "@/domain/live-opportunity-radar";
import { sizeCommandManualTrade } from "@/domain/command-trade-workbench";
import type { VetoLiveSnapshot } from "@/data/intelligence/use-veto-live";
import "./veto-trade-workbench.css";

const fmt=(n:number,decimals=2)=>new Intl.NumberFormat("en-US",{style:"currency",currency:"USD",maximumFractionDigits:decimals}).format(n);
const phrase=(ru:boolean,a:string,b:string)=>ru?a:b;
const numeric=(s:string)=>s.trim()===""?NaN:Number(s);

function Field({ label, value, onChange, help, placeholder }: {
  label:string;value:string;onChange:(value:string)=>void;help?:string;placeholder?:string;
}) {
  return <label className="vc-workbench__field">
    <span>{label}</span>
    <input type="number" inputMode="decimal" step="any" value={value}
      placeholder={placeholder ?? "—"} onChange={e=>onChange(e.currentTarget.value)}/>
    {help?<small>{help}</small>:null}
  </label>;
}

/** Web-only read-only calculation. This is neither a VETO-generated trade plan
 * nor an order request; price, stop and target remain caller assumptions. */
export function VetoTradeWorkbench({ snapshot, now, ru }: {
  snapshot:VetoLiveSnapshot;now:number;ru:boolean;
}) {
  const [expanded,setExpanded]=useState(false);
  const [side,setSide]=useState<"LONG"|"SHORT">("LONG");
  const [equity,setEquity]=useState("");
  const [riskPct,setRiskPct]=useState("1");
  const [entry,setEntry]=useState("");
  const [stop,setStop]=useState("");
  const [target,setTarget]=useState("");
  const [costPct,setCostPct]=useState("");
  const [leverage,setLeverage]=useState("1");
  const quote=commandSourceQuote(snapshot,now);
  const admitted=classifyOpportunity(snapshot,now)==="ENTRY";
  const selectedSideMatches = admitted &&
    (snapshot.state === (side==="LONG"?"ENTER_LONG":"ENTER_SHORT"));
  const result=useMemo(()=>sizeCommandManualTrade({
    symbol:snapshot.symbol,side,
    entry:numeric(entry),stop:numeric(stop),target:numeric(target),
    equityUsd:numeric(equity),budgetPct:numeric(riskPct),
    roundTripCostPct:numeric(costPct),leverageCap:numeric(leverage),
  }),[snapshot.symbol,side,entry,stop,target,equity,riskPct,costPct,leverage]);

  return <section className="vc-workbench" aria-label={phrase(ru,"Калькулятор риска VETO","VETO Risk Calculator")}>
    <button className="vc-workbench__heading" type="button" aria-expanded={expanded} onClick={()=>setExpanded(v=>!v)}>
      <span className="vc-workbench__symbol"><Calculator size={22}/></span>
      <span className="vc-workbench__heading-text"><small>VETO / PRE-TRADE LAB</small>
        <b>{phrase(ru,"План сделки без самообмана","Plan a trade without guesswork")}</b>
        <em>{phrase(ru,"Расчёт позиции, стопа, цели и риска","Position size · Stop · Target · Risk")}</em></span>
      <ChevronDown size={20} className={expanded?"open":""}/>
    </button>
    {expanded ? <div className="vc-workbench__body">
      <div className="vc-workbench__intro"><ShieldCheck size={15}/>
        <p>{phrase(ru,
          "Вы сами задаёте сценарий. VETO рассчитывает его по исходным формулам Risk Desk. Эти уровни НЕ являются сигналом движка.",
          "You supply the scenario. VETO computes it using the original Risk Desk formulas. These levels are NOT engine-generated signals.")}</p>
      </div>
      <div className="vc-workbench__direction">
        {(["LONG","SHORT"] as const).map(dir=><button type="button" aria-pressed={side===dir}
          key={dir} onClick={()=>setSide(dir)} className={side===dir?"active":""}>
          {dir==="LONG"?<TrendingUp size={16}/>:<TrendingDown size={16}/>}
          {phrase(ru,"Сценарий ","Scenario ")}{dir}
        </button>)}
      </div>
      <div className="vc-workbench__gate" data-kind={selectedSideMatches?"admitted":"scenario"}>
        {selectedSideMatches?<ShieldCheck size={17}/>:<ShieldAlert size={17}/>}
        <span>{selectedSideMatches
          ? phrase(ru,"В оригинальном VETO есть актуальный направленный допуск. Калькулятор всё равно не разрешает ордера.","Original VETO has a current directional admission. The calculator still cannot authorize orders.")
          : phrase(ru,"Это только ваш гипотетический сценарий. Действительного допуска VETO в выбранном направлении нет.","This is your hypothetical scenario. There is no verified VETO admission in the chosen direction.")}</span>
      </div>
      <div className="vc-workbench__fields">
        <Field label={phrase(ru,"Капитал счёта, $","Account equity, $")} value={equity}
          onChange={setEquity} placeholder="1000"/>
        <Field label={phrase(ru,"Макс. риск на сценарий, %","Scenario risk budget, %")} value={riskPct}
          onChange={setRiskPct} help={phrase(ru,"Ваш лимит · 0,01–10%","Your limit · 0.01–10%")}/>
        <div className="vc-workbench__field">
          <span>{phrase(ru,"Гипотетическая цена входа, $","Assumed entry price, $")}</span>
          <input type="number" inputMode="decimal" step="any" value={entry} placeholder="—" onChange={e=>setEntry(e.currentTarget.value)}/>
          {quote.state==="LIVE"?<button type="button" className="vc-workbench__use-quote"
            onClick={()=>setEntry(String(quote.price))}>
              <ArrowDownLeft size={13}/>{phrase(ru,"Подставить свежую цену","Use observed quote")} {fmt(quote.price!,5)}
            </button>:<small>{phrase(ru,"Свежей цены нет — введите собственную","No current quote. Enter your own assumption.")}</small>}
        </div>
        <Field label={phrase(ru,"Ваш Stop Loss, $","Your Stop Loss, $")} value={stop} onChange={setStop}/>
        <Field label={phrase(ru,"Ваша цель Take Profit, $","Your Take Profit, $")} value={target} onChange={setTarget}/>
        <Field label={phrase(ru,"Предполагаемые издержки, %","Assumed round-trip fees, %")} value={costPct} onChange={setCostPct}
          placeholder="—" help={phrase(ru,"Комиссии за вход и выход вместе","Total entry and exit fees")}/>
        <label className="vc-workbench__field">
          <span>{phrase(ru,"Ограничение плеча","Leverage limit")}</span>
          <select value={leverage} onChange={e=>setLeverage(e.target.value)}>
            {[1,2,3,5,10].map(n=><option value={n} key={n}>{n}×</option>)}
          </select>
          <small>{phrase(ru,"Не расчёт ликвидации","Not a liquidation calculation")}</small>
        </label>
      </div>
      {!result?<div className="vc-workbench__not-ready" role="status"><Info size={20}/>
        <div><b>{phrase(ru,"Введите параметры своей сделки","Enter your scenario")}</b>
          <span>{phrase(ru,
            "Для LONG стоп ниже входа, цель выше; для SHORT — наоборот. Укажите комиссии и капитал. VETO ничего не подставляет за вас.",
            "For LONG, stop below entry and target above; reverse for SHORT. Add fees and equity. VETO does not invent assumptions.")}</span></div>
      </div>:<>
        <div className="vc-workbench__results" aria-live="polite">
          <div className="vc-workbench__stat primary"><span>{phrase(ru,"Рассчитанный объём","Calculated notional")}</span><strong>{fmt(result.notionalUsd)}</strong>
            <small>{phrase(ru,"Позиция по вашему лимиту","Sized to your assumptions")}</small></div>
          <div className="vc-workbench__stat"><span>{phrase(ru,"Убыток при стопе + комиссии","Modeled loss at stop + fees")}</span>
            <strong className="negative">−{fmt(result.worstStopLossUsd)}</strong><small>{result.modeledLossPctEquity.toFixed(2)}% {phrase(ru,"капитала","of equity")}</small></div>
          <div className="vc-workbench__stat"><span>{phrase(ru,"Результат при цели − комиссии","Modeled target profit − fees")}</span>
            <strong className={result.netTargetGainUsd>=0?"positive":"negative"}>{result.netTargetGainUsd>=0?"+":"−"}{fmt(Math.abs(result.netTargetGainUsd))}</strong>
            <small>{phrase(ru,"Это не вероятность достижения цели","Target is not a probability")}</small></div>
          <div className="vc-workbench__stat"><span>{phrase(ru,"Соотношение прибыль / риск","Net reward / risk")}</span>
            <strong>{result.rrAfterAssumedCosts.toFixed(2)} : 1</strong>
            <small>{phrase(ru,"После предполагаемых издержек","After assumed costs")}</small></div>
        </div>
        <div className="vc-workbench__detail">
          <span>{phrase(ru,"Ваш лимит","User risk budget")}: <b>{fmt(result.budgetUsd)}</b></span>
          <span>{phrase(ru,"Объём актива","Asset quantity")}: <b>{result.quantity.toLocaleString("en-US",{maximumFractionDigits:8})} {snapshot.symbol}</b></span>
          <span>{phrase(ru,"Условная начальная маржа","Indicative margin")}: <b>{fmt(result.indicativeMarginUsd)}</b></span>
          <span>{phrase(ru,"Ограничение размера","Sizing bound")}: <b>{result.limitedBy==="RISK_BUDGET"?"RISK BUDGET":"LEVERAGE CAP"}</b></span>
        </div>
        <p className="vc-workbench__assessment" data-over={result.budgetExceeded}>
          {result.budgetExceeded?<ShieldAlert size={17}/>:<ShieldCheck size={17}/>}
          {result.budgetExceeded
            ? phrase(ru,"По расчёту лимит риска превышен: проверьте параметры.","Modeled risk exceeds the user budget; review assumptions.")
            : phrase(ru,"Модельный риск в вашем лимите, но это не одобрение сделки.","Modeled risk is within your budget, but this is NOT a trade approval.")}</p>
      </>}
      <p className="vc-workbench__foot"><ShieldAlert size={15}/>{phrase(ru,
        "Реальное исполнение стопа не гарантируется. Проскальзывание, funding, ликвидация, гэпы и корреляции не рассчитаны. Никаких биржевых ордеров.",
        "Stop execution is not guaranteed. Slippage, funding, liquidation, gaps and correlations are not modeled. No exchange orders.")}</p>
    </div> : null}
  </section>;
}
