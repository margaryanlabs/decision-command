import type { DecisionMemoryRecord } from "@/domain/decision-memory";
import { hasVerifiedDecisionOutcome } from "@/domain/decision-memory";

export type PatternConfidence = "INSUFFICIENT" | "EARLY" | "ESTABLISHED";
export type DecisionPattern = {
  id: string;
  title: string;
  detail: string;
  confidence: PatternConfidence;
  sampleSize: number;
  severity: "INFO" | "CAUTION" | "HIGH";
};
export type RuleSuggestion = {
  id: string;
  title: string;
  detail: string;
  confidence: PatternConfidence;
  suggestedRule: "maxLeverage" | "maxPositionRisk" | "maxTradesPerDay" | "cooldownAfterLoss" | "reviewBelowDecisionScore";
  value: number;
};

const resolved=hasVerifiedDecisionOutcome;
const net=(r:DecisionMemoryRecord)=>(r.realizedPnlUsd??0)+(r.fundingUsd??0)-(r.feesUsd??0);
const conf=(n:number):PatternConfidence=>n>=30?"ESTABLISHED":n>=10?"EARLY":"INSUFFICIENT";
const pct=(n:number)=>`${n.toFixed(0)}%`;

export function analyzeDecisionPatterns(records:DecisionMemoryRecord[]){
  const closed=records.filter(resolved);
  const patterns:DecisionPattern[]=[];
  const ruleSuggestions:RuleSuggestion[]=[];

  const buckets=[
    {id:"low",label:"Decision Score <50",rows:closed.filter(r=>(r.decisionScore??100)<50)},
    {id:"mid",label:"Decision Score 50–69",rows:closed.filter(r=>(r.decisionScore??0)>=50&&(r.decisionScore??100)<70)},
    {id:"high",label:"Decision Score ≥70",rows:closed.filter(r=>(r.decisionScore??0)>=70)},
  ];
  for(const b of buckets){
    if(!b.rows.length)continue;
    const losses=b.rows.filter(r=>r.outcome==="LOSS").length;
    const avg=b.rows.reduce((s,r)=>s+net(r),0)/b.rows.length;
    patterns.push({id:`score-${b.id}`,title:b.label,detail:`${b.rows.length} resolved decisions · loss rate ${pct(losses/b.rows.length*100)} · avg net ${avg.toFixed(0)} USD`,confidence:conf(b.rows.length),sampleSize:b.rows.length,severity:b.id==="low"&&losses/b.rows.length>=0.6?"HIGH":b.id==="mid"?"CAUTION":"INFO"});
  }

  const reviewed=closed.filter(r=>r.verdict==="REVIEW");
  if(reviewed.length){const losses=reviewed.filter(r=>r.outcome==="LOSS").length;patterns.push({id:"review-outcomes",title:"REVIEW outcomes",detail:`${reviewed.length} resolved REVIEW decisions · loss rate ${pct(losses/reviewed.length*100)}`,confidence:conf(reviewed.length),sampleSize:reviewed.length,severity:losses/reviewed.length>=0.6?"HIGH":"CAUTION"});}

  const vetoOverrides=closed.filter(r=>r.verdict==="VETO"&&r.executedAt);
  if(vetoOverrides.length){const losses=vetoOverrides.filter(r=>r.outcome==="LOSS").length;patterns.push({id:"veto-overrides",title:"VETO override outcomes",detail:`${vetoOverrides.length} confirmed overrides · loss rate ${pct(losses/vetoOverrides.length*100)}`,confidence:conf(vetoOverrides.length),sampleSize:vetoOverrides.length,severity:losses/vetoOverrides.length>=0.6?"HIGH":"CAUTION"});}

  const repeatedReasons=new Map<string,DecisionMemoryRecord[]>();
  for(const r of records)for(const reason of r.reasons){const key=reason.trim();if(!key)continue;repeatedReasons.set(key,[...(repeatedReasons.get(key)??[]),r]);}
  for(const [reason,rows] of [...repeatedReasons.entries()].sort((a,b)=>b[1].length-a[1].length).slice(0,5)){
    if(rows.length<3)continue;patterns.push({id:`reason-${reason}`,title:"Repeated warning",detail:`“${reason}” appeared in ${rows.length} decisions.`,confidence:conf(rows.length),sampleSize:rows.length,severity:rows.length>=10?"CAUTION":"INFO"});
  }

  const lowScore=closed.filter(r=>(r.decisionScore??100)<55);
  if(lowScore.length>=10){const lossRate=lowScore.filter(r=>r.outcome==="LOSS").length/lowScore.length;if(lossRate>=0.55)ruleSuggestions.push({id:"rule-score-review",title:"Require review below Decision Score 55",detail:`Low-score sample ${lowScore.length}; observed loss rate ${pct(lossRate*100)}.`,confidence:conf(lowScore.length),suggestedRule:"reviewBelowDecisionScore",value:55});}

  const oversized=closed.filter(r=>(r.plannedRiskUsd??0)>0&&(r.plannedNotionalUsd??0)>0);
  if(oversized.length>=10){const risks=oversized.map(r=>(r.plannedRiskUsd??0)/(r.plannedNotionalUsd??1)*100).sort((a,b)=>a-b);const median=risks[Math.floor(risks.length/2)]??0;const high=oversized.filter(r=>(r.plannedRiskUsd??0)/(r.plannedNotionalUsd??1)*100>median*1.5);if(high.length>=5&&high.filter(r=>r.outcome==="LOSS").length/high.length>=0.6)ruleSuggestions.push({id:"rule-position-risk",title:"Tighten position-risk boundary",detail:`High-risk subset shows elevated loss rate. Suggested cap ${Math.max(.5,median*1.25).toFixed(2)}%.`,confidence:conf(high.length),suggestedRule:"maxPositionRisk",value:Number(Math.max(.5,median*1.25).toFixed(2))});}

  return {patterns,ruleSuggestions,confidence:conf(closed.length),resolvedCount:closed.length};
}
