import {usable} from "./eye-narrative-evolution.ts";
import type {EyeNarrativeSnapshot} from "./eye-narrative-tracker.ts";
import type {EyeSourceId,EyeTopic} from "./eye-lite-context.ts";

const TOPICS:readonly EyeTopic[]=["MACRO","CRYPTO","ENERGY","GEOPOLITICS","EQUITIES","GENERAL"];
const families:Partial<Record<EyeSourceId,string>>={BBC_BUSINESS:"BBC",COINDESK:"COINDESK",FORKLOG:"FORKLOG",VEDOMOSTI_GLOBAL:"VEDOMOSTI",VEDOMOSTI_MARKETS:"VEDOMOSTI"};
export type EyeInformationDivergence={asOf:number;snapshotAt:number|null;state:"NO_CAPTURE"|"STALE"|"NO_COMPARABLE_PAIR"|"OBSERVED";
  pairs:{left:EyeSourceId;right:EyeSourceId;leftSize:number;rightSize:number;totalVariation:number;topics:{topic:EyeTopic;leftCount:number;rightCount:number;deltaPercentagePoints:number}[]}[];
  method:"EDITORIAL_SAMPLE_TOTAL_VARIATION";misinformationEstablished:false;independenceEstablished:false;publicOpinionMeasured:false};
/** Descriptive difference between topic distributions, not factual conflict.
 * Different editorial beats and overlapping stories may explain differences. */
export function buildEyeInformationDivergence(history:readonly EyeNarrativeSnapshot[],asOf:number):EyeInformationDivergence|null{
  if(!Number.isSafeInteger(asOf)||asOf<=0||history.length>256)return null;
  const visible=history.filter(s=>s.asOf<=asOf);
  if(visible.some((s,i)=>!Number.isSafeInteger(s.asOf)||s.asOf<=0||s.sampling!=="BOUNDED_ADAPTER_OUTPUT"||(i>0&&visible[i-1]!.asOf>=s.asOf)||new Set(s.sources.map(x=>x.id)).size!==s.sources.length))return null;
  const latest=visible.at(-1);
  const report:EyeInformationDivergence={asOf,snapshotAt:latest?.asOf??null,state:"NO_CAPTURE",pairs:[],method:"EDITORIAL_SAMPLE_TOTAL_VARIATION",misinformationEstablished:false,independenceEstablished:false,publicOpinionMeasured:false};
  if(!latest)return report;
  if(asOf-latest.asOf>15*60000){report.state="STALE";return report;}
  report.state="NO_COMPARABLE_PAIR";
  const samples=latest.sources.filter(s=>Object.hasOwn(families,s.id)&&usable(s,latest.asOf)).sort((a,b)=>a.id.localeCompare(b.id));
  for(let i=0;i<samples.length;i++)for(let j=i+1;j<samples.length;j++){
    const a=samples[i]!,b=samples[j]!;
    if(families[a.id]===families[b.id]||Math.abs(a.checkedAt-b.checkedAt)>60000||!usable(a,latest.asOf)||!usable(b,latest.asOf))continue;
    const topics=TOPICS.map(topic=>({topic,leftCount:a.topics[topic],rightCount:b.topics[topic],deltaPercentagePoints:100*(a.topics[topic]/a.uniqueCount-b.topics[topic]/b.uniqueCount)}));
    const totalVariation=Math.min(1,topics.reduce((sum,x)=>sum+Math.abs(x.deltaPercentagePoints),0)/200);
    report.pairs.push({left:a.id,right:b.id,leftSize:a.uniqueCount,rightSize:b.uniqueCount,totalVariation,topics});
  }
  if(report.pairs.length)report.state="OBSERVED";
  return report;
}
