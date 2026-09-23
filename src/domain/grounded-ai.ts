import type { UnifiedAccountSnapshot } from "@/domain/unified-account";
import type { LedgerSummary, ConsolidatedLedgerEvent } from "@/domain/consolidated-ledger";
import type { VenueRoutingDecision } from "@/domain/venue-routing";
import type { DecisionMemoryRecord } from "@/domain/decision-memory";
import { calculateDecisionBaseline, decisionMemoryEvidence } from "@/domain/decision-memory";
import { aggregateAssetExposure, simulateVenueOutages } from "@/domain/cross-venue-risk";
import { calculateConsolidatedRisk } from "@/domain/consolidated-risk";
import { PRODUCTION_DECISION_SYMBOLS } from "@/domain/instrument-identity";

export type GroundedDecisionSnapshot = {
  symbol: string;
  state: string;
  confidence: number | null;
  price: number | null;
  updatedAt: number;
  isLive: boolean;
  evidenceCoverage: number | null;
  safetyScore: number | null;
  nextTrigger: string | null;
  modelVersion: string | null;
  consensusState?: string | null;
  consensusFresh?: boolean;
  disagreementScore?: number | null;
  activeProviders?: string[];
};
export type GroundedAIContext = {
  accounts: UnifiedAccountSnapshot[];
  ledgerSummary: LedgerSummary;
  events: ConsolidatedLedgerEvent[];
  routing?: VenueRoutingDecision;
  decisionMemory?: DecisionMemoryRecord[];
  currentDecisions?: GroundedDecisionSnapshot[];
  locale: "en" | "ru" | string;
};
export type GroundedAIAnswer = { answer: string; sources: string[]; confidence: "HIGH" | "MEDIUM" | "LIMITED" };
const usd=(v:number)=>new Intl.NumberFormat("en-US",{style:"currency",currency:"USD",maximumFractionDigits:0}).format(v||0); const pct=(v:number)=>`${v.toFixed(1)}%`; const source=(...i:string[])=>[...new Set(i)].filter(Boolean); const ru=(c:GroundedAIContext)=>c.locale==="ru";
const decisionLabel=(state:string,isRu:boolean)=>state==="ENTER_LONG"?(isRu?"Допуск Long":"Long admitted"):state==="ENTER_SHORT"?(isRu?"Допуск Short":"Short admitted"):state==="WAIT"?(isRu?"Ждать":"Wait"):state==="VETO"?(isRu?"Не входить":"Do not enter"):(isRu?"Решение формируется":"Decision forming");
const consensusLabel=(decision:GroundedDecisionSnapshot,isRu:boolean)=>{
 if(!decision.consensusFresh) return isRu?"модельный consensus обновляется":"model consensus is refreshing";
 if(decision.consensusState!=="READY") return isRu?"уверенность моделей ещё формируется":"model confidence is still forming";
 const score=decision.disagreementScore;
 const disagreement=score==null
   ? (isRu?"разногласие не оценено":"disagreement not scored")
   : score<25
     ? (isRu?"низкое разногласие":"low disagreement")
     : score<50
       ? (isRu?"умеренное разногласие":"moderate disagreement")
       : (isRu?"высокое разногласие":"high disagreement");
 const providers=(decision.activeProviders??[]).join(" + ");
 return isRu?`consensus подтверждён (${providers||"активные модели"}, ${disagreement})`:`consensus verified (${providers||"active models"}, ${disagreement})`;
};
const mentionedDecisionSymbol=(question:string)=>{
 const upper=question.toUpperCase();
 return PRODUCTION_DECISION_SYMBOLS.find(symbol=>new RegExp(`(^|[^A-Z0-9])${symbol}([^A-Z0-9]|$)`).test(upper))??null;
};
const venueStatusLabel=(status:string,isRu:boolean)=>{
 const key=status.toUpperCase();
 if(key==="HEALTHY") return isRu?"стабильно":"healthy";
 if(key==="DEGRADED") return isRu?"частично":"partial";
 if(key==="STALE") return isRu?"обновляется":"refreshing";
 return isRu?"нет данных":"unavailable";
};
export function groundedSuggestions(locale:string){return locale==="ru"?["Что VETO сейчас говорит по XRP?","Где сейчас самый большой риск в моём портфеле?","Есть ли дублированная экспозиция между биржами?","Какая биржа сейчас предпочтительнее для BTC и почему?","Что Decision Memory уже доказала о моих решениях?"]:["What is VETO saying about XRP right now?","Where is the largest risk in my portfolio right now?","Do I have duplicated exposure across venues?","Which venue is currently preferred for BTC and why?","What has Decision Memory actually proven about my decisions?"]}
export function answerGroundedQuestion(question:string,ctx:GroundedAIContext):GroundedAIAnswer{
 const q=question.toLowerCase(), risk=calculateConsolidatedRisk(ctx.accounts), assets=aggregateAssetExposure(ctx.accounts), outages=simulateVenueOutages(ctx.accounts), duplicates=assets.filter(a=>a.duplicateExposure), largest=assets[0], worst=outages[0], isRu=ru(ctx), memory=ctx.decisionMemory??[], baseline=calculateDecisionBaseline(memory),decisionSymbol=mentionedDecisionSymbol(question),decision=decisionSymbol?(ctx.currentDecisions??[]).find(row=>row.symbol===decisionSymbol):undefined;
 if(decisionSymbol&&!/venue|route|routing|бирж|маршрут|исполн/.test(q)){
  if(!decision)return{answer:isRu?`По ${decisionSymbol} текущий VETO decision ещё не загружен. Я не буду подменять его прогнозом.`:`The current VETO decision for ${decisionSymbol} is not loaded yet. I will not replace it with a forecast.`,sources:["VETO Decision Radar"],confidence:"LIMITED"};
  const confidence=decision.confidence==null?"—":`${decision.confidence.toFixed(0)}%`,coverage=decision.evidenceCoverage==null?"—":`${decision.evidenceCoverage.toFixed(0)}%`,safety=decision.safetyScore==null?"—":`${decision.safetyScore.toFixed(0)}/100`,price=decision.price==null?"—":usd(decision.price),freshness=decision.isLive?(isRu?"текущее":"current"):(isRu?"последнее подтверждённое, обновляется":"last verified, refreshing");
  const consensus=consensusLabel(decision,isRu);
  return{answer:isRu?`${decisionSymbol}: ${decisionLabel(decision.state,true)}. Цена ${price}; уверенность ${confidence}; покрытие evidence ${coverage}; Market Safety ${safety}; ${consensus}. Это ${freshness} решение VETO.${decision.nextTrigger?` Пересмотр: ${decision.nextTrigger}`:""}`:`${decisionSymbol}: ${decisionLabel(decision.state,false)}. Price ${price}; confidence ${confidence}; evidence coverage ${coverage}; Market Safety ${safety}; ${consensus}. This is the ${freshness} VETO decision.${decision.nextTrigger?` Re-evaluate when: ${decision.nextTrigger}`:""}`,sources:source("VETO Decision Radar","Trade Admission","Market Safety",decision.consensusFresh?"God’s Eye multimodel consensus":"",decision.modelVersion?`Model ${decision.modelVersion}`:""),confidence:decision.isLive?"HIGH":"MEDIUM"};
 }
 if(/decision memory|baseline|решени|поведен|behavior|overtrad|override|veto/.test(q)){
  const evidence=decisionMemoryEvidence(memory);
  if(baseline.confidence==="INSUFFICIENT")return{answer:isRu?`Decision Memory пока не имеет права делать персональные поведенческие выводы: записано ${baseline.sampleSize} решений, подтверждённых исходов ${baseline.resolvedDecisions}. Для EARLY baseline нужно минимум 10 resolved decisions; до этого VETO только сохраняет контекст и не выдумывает паттерны.`:evidence.summary,sources:["Decision Memory","Evidence threshold"],confidence:"LIMITED"};
  const respect=baseline.vetoRespectRate==null?"—":pct(baseline.vetoRespectRate), overrideLoss=baseline.overrideLossRate==null?"—":pct(baseline.overrideLossRate);
  return{answer:isRu?`Персональный baseline: ${baseline.confidence}. Resolved decisions ${baseline.resolvedDecisions}; VETO ${baseline.vetoCount}; overrides ${baseline.overrideCount}; VETO respect ${respect}; loss rate среди подтверждённых overrides ${overrideLoss}. Это описывает наблюдаемую историю решений, а не психологический диагноз.`: `${evidence.summary} VETO respect ${respect}; confirmed override loss rate ${overrideLoss}. This describes observed decision history, not a psychological diagnosis.`,sources:["Decision Memory","Confirmed execution outcomes"],confidence:evidence.confidence};
 }
 if(!ctx.accounts.length)return{answer:isRu?"У меня пока нет подключённого account state, поэтому я не буду придумывать портфельные выводы. Подключите read-only аккаунт хотя бы одной площадки.":"I do not have connected account state yet, so I will not invent portfolio conclusions. Connect at least one read-only venue account.",sources:["Connected accounts: none"],confidence:"LIMITED"};
 if(/risk|риск|concentration|концентрац|portfolio/.test(q)){const flags=risk.flags.length?risk.flags.join(", "):(isRu?"критических флагов нет":"no active critical flags"),extra=largest?(isRu?`Крупнейшая агрегированная экспозиция — ${largest.symbol}: ${usd(largest.grossUsd)} gross на ${largest.venues.length} площадках.`:`Largest aggregated exposure is ${largest.symbol}: ${usd(largest.grossUsd)} gross across ${largest.venues.length} venue(s).`):"";return{answer:isRu?`Consolidated risk ${risk.riskLevel}. Equity ${usd(risk.equityUsd)}, gross exposure ${usd(risk.grossExposureUsd)}, leverage ${risk.grossLeverage.toFixed(2)}x, margin ${pct(risk.marginUtilizationPct)}, venue concentration ${pct(risk.venueConcentrationPct)}. Флаги: ${flags}. ${extra}`:`Consolidated risk is ${risk.riskLevel}. Equity ${usd(risk.equityUsd)}, gross exposure ${usd(risk.grossExposureUsd)}, leverage ${risk.grossLeverage.toFixed(2)}x, margin ${pct(risk.marginUtilizationPct)}, venue concentration ${pct(risk.venueConcentrationPct)}. Flags: ${flags}. ${extra}`,sources:source("Consolidated accounts","Consolidated Risk",largest?"Cross-venue asset exposure":""),confidence:"HIGH"}}
 if(/duplicate|дубли|same.direction|экспоз/.test(q)){if(!duplicates.length)return{answer:isRu?"Материальной дублированной экспозиции между подключёнными площадками не обнаружено.":"No material duplicated exposure is detected across connected venues.",sources:["Cross-venue asset exposure"],confidence:"HIGH"};return{answer:(isRu?"Cross-venue экспозиция:\n":"Cross-venue exposure:\n")+duplicates.slice(0,5).map(a=>`${a.symbol}: ${usd(a.grossUsd)} · ${a.venues.join(" / ")} · ${a.sameDirectionDuplicate?"same-direction":"hedged/opposed"}`).join("\n"),sources:["Cross-venue asset exposure"],confidence:"HIGH"}}
 if(/venue|бирж|route|routing|исполн/.test(q)&&ctx.routing){
  if(decisionSymbol&&ctx.routing.symbol.toUpperCase()!==decisionSymbol){
   return{answer:isRu?`Routing для ${decisionSymbol} ещё не загружен в текущем AI-контексте. Выберите ${decisionSymbol} в панели активов и повторите вопрос — VETO не будет подставлять routing другого рынка.`:`Routing for ${decisionSymbol} is not loaded in the current AI context yet. Select ${decisionSymbol} in the asset rail and ask again; VETO will not substitute routing from another market.`,sources:["Venue routing context"],confidence:"LIMITED"};
  }
  const top=ctx.routing.ranked.slice(0,4).map(r=>`${r.venue}: ${r.score}/100 · spread ${r.spreadBps.toFixed(1)}bps · latency ${r.latencyMs}ms · ${venueStatusLabel(r.status,isRu)}`);
  return{answer:isRu?`Для ${ctx.routing.symbol}: основная площадка ${ctx.routing.primary??"не определена"}, резервная ${ctx.routing.backup??"не определена"}. Маршрутизация ${ctx.routing.degraded?"частичная":"готова"}.\n${top.join("\n")}`:`For ${ctx.routing.symbol}: primary ${ctx.routing.primary??"not determined"}, backup ${ctx.routing.backup??"not determined"}. Routing is ${ctx.routing.degraded?"partial":"ready"}.\n${top.join("\n")}`,sources:["Live venue quotes","Venue routing","Connector health"],confidence:ctx.routing.ranked.length>=2?"HIGH":"MEDIUM"};
 }
 if(/p&l|pnl|profit|loss|убыт|прибыл|fee|комисс|funding/.test(q)){const s=ctx.ledgerSummary;if(!s.eventCount)return{answer:isRu?"В consolidated ledger пока нет подтверждённых событий, поэтому P&L/fees/funding я не оцениваю.":"The consolidated ledger has no confirmed events yet, so I will not estimate P&L, fees or funding.",sources:["Consolidated Ledger"],confidence:"LIMITED"};return{answer:isRu?`Подтверждённый ledger: net ${usd(s.netPnlUsd)}, realized ${usd(s.realizedPnlUsd)}, fees ${usd(s.feesUsd)}, funding ${usd(s.fundingUsd)}, events ${s.eventCount}.`:`Confirmed ledger: net ${usd(s.netPnlUsd)}, realized ${usd(s.realizedPnlUsd)}, fees ${usd(s.feesUsd)}, funding ${usd(s.fundingUsd)}, events ${s.eventCount}.`,sources:["Consolidated Ledger","Venue execution history"],confidence:"HIGH"}}
 if(/outage|недоступ|откаж|инфраструкт/.test(q))return{answer:worst?(isRu?`${worst.venue}: outage затронет ${pct(worst.trappedExposurePct)} gross exposure (${usd(worst.trappedExposureUsd)}), severity ${worst.severity}.`:`${worst.venue}: outage would affect ${pct(worst.trappedExposurePct)} gross exposure (${usd(worst.trappedExposureUsd)}), severity ${worst.severity}.`):(isRu?"Нет позиции для outage-модели.":"No position data for outage simulation."),sources:["Venue outage simulation"],confidence:worst?"HIGH":"LIMITED"};
 if(/sharpe|expectancy|edge|эмоц/.test(q))return{answer:isRu?"Этого VETO сейчас не может доказать. Sharpe, expectancy, эмоциональное состояние и edge decay не генерируются без достаточной подтверждённой истории.":"VETO cannot prove that now. Sharpe, expectancy, emotional state and edge decay are not generated without sufficient confirmed history.",sources:["Data confidence boundary"],confidence:"LIMITED"};
 return{answer:isRu?`Сейчас доказуемы consolidated risk (${risk.riskLevel}), cross-venue exposure, outage concentration, routing, ledger и Decision Memory. Для «${question}» структурированного evidence недостаточно.`:`Current evidence covers consolidated risk (${risk.riskLevel}), cross-venue exposure, outage concentration, routing, ledger and Decision Memory. There is not enough structured evidence for “${question}”.`,sources:["Evidence boundary"],confidence:"LIMITED"};
}
