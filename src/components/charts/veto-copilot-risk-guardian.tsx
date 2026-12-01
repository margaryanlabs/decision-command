import {useState} from "react";
import type {reviewChartPositionDraft,tradeRiskPreview} from "@/domain/veto-trade-risk-preview";
import {reviewGuardian,type GuardianFinding} from "@/domain/veto-copilot-risk-guardian.mjs";
const labels:Record<GuardianFinding,[string,string]>={
 SOURCE_UNAVAILABLE:["Verified market source unavailable","Проверенный источник недоступен"],
 INVALID_DRAFT:["Invalid entry, stop, target or capital inputs","Некорректные вход, стоп, цель или капитал"],
 COSTS_UNSPECIFIED:["Round-trip costs not supplied","Издержки полного цикла не указаны"],
 BUYING_POWER_UNKNOWN:["Buying-power cap unknown","Лимит капитала неизвестен"],
 BUYING_POWER_EXCEEDED:["Notional exceeds illustrative cap","Номинал превышает модельный лимит"],
 RISK_LIMIT_EXCEEDED:["Stated risk limit exceeded","Превышен указанный лимит риска"],
 NET_TARGET_NONPOSITIVE:["Target does not cover assumed costs","Цель не покрывает заданные издержки"],
 MODEL_UNAVAILABLE:["Local risk calculation unavailable","Локальный расчёт риска недоступен"],
 TARGET_MISSING:["Target missing","Цель не указана"],
 HIGH_LEVERAGE_REVIEW:["High leverage requires additional review","Высокое плечо требует дополнительной проверки"],
 INVALID_RR_POLICY:["Enter a valid positive minimum net R:R (up to 100)","Укажите положительный минимум чистого R:R (до 100)"],
 NET_RR_UNAVAILABLE:["Net R:R unavailable; gross ratio is not a substitute","Чистый R:R недоступен; валовой не заменяет его"],
 NET_RR_BELOW_POLICY:["Net R:R is below your chosen minimum","Чистый R:R ниже выбранного минимума"]
};
export function VetoCopilotRiskGuardian({review,preview,ru}:{review:ReturnType<typeof reviewChartPositionDraft>;preview:ReturnType<typeof tradeRiskPreview>;ru:boolean}){
 const [minimum,setMinimum]=useState("");
 const floor=minimum.trim()===""?null:/^[0-9]+(?:[.,][0-9]+)?$/.test(minimum.trim())?Number(minimum.trim().replace(",",".")):NaN;
 const result=reviewGuardian(review,preview,floor);
 const tr=(en:string,r:string)=>ru?r:en;
 return <section className="vcp-action-preview" data-veto-risk-guardian data-guardian-state={result.state} data-trade-authorized="false">
  <strong>VETO Risk Guardian</strong>
  <small>{tr("Local review of the existing hypothetical position. Uses your assumptions, not account balances or venue quotes.","Локальная проверка существующего черновика позиции. Использует ваши допущения, а не баланс счёта или биржевые котировки.")}</small>
  <label>{tr("Optional minimum net reward/risk","Необязательный минимум чистого доход/риск")}<input inputMode="decimal" value={minimum} maxLength={12} onChange={e=>setMinimum(e.target.value)} placeholder={tr("No threshold selected","Порог не задан")}/></label>
  <p role="status"><strong>{result.state==="WAIT"?"WAIT":"MODEL REVIEW ONLY"}</strong></p>
  {preview&&<small>{tr("Model net reward/risk","Модельный чистый доход/риск")}: {preview.netRiskRewardRatio??"—"}</small>}
  {result.findings.map(code=><div key={code} data-guardian-finding={code}>{labels[code][ru?1:0]}</div>)}
  {!result.findings.length&&<small>{tr("No finding in these model checks. Not clearance to trade.","В рамках модельных проверок замечаний нет. Это не разрешение на сделку.")}</small>}
  <small>{tr("Not evaluated: actual margin, liquidation, funding, slippage, gaps, portfolio exposure, validated edge. Risk Firewall admission not requested.","Не проверены фактическая маржа, ликвидация, funding, проскальзывание, гэпы, портфельный риск, доказанное преимущество. Допуск Risk Firewall не запрошен.")}</small>
 </section>;
}
