import type {EyeNarrativeSnapshot,EyeNarrativeSourceSample} from "./eye-narrative-tracker.ts";
import type {EyeTopic,EyeSourceId} from "./eye-lite-context.ts";

const TOPICS:readonly EyeTopic[]=["MACRO","CRYPTO","ENERGY","GEOPOLITICS","EQUITIES","GENERAL"];
const MIN_SAMPLE=5,MIN_GAP=3*60000,MAX_GAP=15*60000,MAX_RECEIPT_LAG=2*60000;
export type EyeTopicShift={topic:EyeTopic;beforeCount:number;afterCount:number;beforeShare:number;afterShare:number;deltaPercentagePoints:number;direction:"INCREASED"|"DECREASED"|"UNCHANGED"};
export type EyeNarrativeEvolution={asOf:number;baselineAt:number|null;currentAt:number|null;state:"NO_BASELINE"|"STALE"|"NO_COMPARABLE_SOURCE"|"OBSERVED";
  sources:{id:EyeSourceId;beforeSize:number;afterSize:number;shifts:EyeTopicShift[]}[];
  sampling:"BOUNDED_ADAPTER_OUTPUT";statisticalSignificanceEstablished:false;publicOpinionMeasured:false;marketImpactVerified:false};
export function usable(s:EyeNarrativeSourceSample,at:number):s is EyeNarrativeSourceSample&{uniqueCount:number;topics:Record<EyeTopic,number>}{
  if(s.status!=="READY"||!Number.isSafeInteger(s.checkedAt)||s.checkedAt>at||at-s.checkedAt>MAX_RECEIPT_LAG||
    s.uniqueCount===null||!Number.isSafeInteger(s.uniqueCount)||s.uniqueCount<MIN_SAMPLE||
    s.acceptedCount===null||!Number.isSafeInteger(s.acceptedCount)||s.acceptedCount<s.uniqueCount||!s.topics)return false;
  return TOPICS.every(k=>Number.isSafeInteger(s.topics![k])&&s.topics![k]>=0)&&TOPICS.reduce((n,k)=>n+s.topics![k],0)===s.uniqueCount;
}
/** Adjacent retained snapshots only. Shares describe adapter samples, not
 * publication rates. Overlapping rolling feeds are not independent samples. */
export function buildEyeNarrativeEvolution(history:readonly EyeNarrativeSnapshot[],asOf:number):EyeNarrativeEvolution|null{
  if(!Number.isSafeInteger(asOf)||asOf<=0||history.length>256)return null;
  const visible=history.filter(s=>s.asOf<=asOf);
  if(visible.some((s,i)=>!Number.isSafeInteger(s.asOf)||s.asOf<=0||s.sampling!=="BOUNDED_ADAPTER_OUTPUT"||
    (i>0&&visible[i-1]!.asOf>=s.asOf)||new Set(s.sources.map(x=>x.id)).size!==s.sources.length))return null;
  const current=visible.at(-1),baseline=visible.at(-2);
  const report:EyeNarrativeEvolution={asOf,baselineAt:baseline?.asOf??null,currentAt:current?.asOf??null,state:"NO_BASELINE",sources:[],sampling:"BOUNDED_ADAPTER_OUTPUT",statisticalSignificanceEstablished:false,publicOpinionMeasured:false,marketImpactVerified:false};
  if(!current)return report;
  if(asOf-current.asOf>MAX_GAP){report.state="STALE";return report;}
  if(!baseline)return report;
  report.state="NO_COMPARABLE_SOURCE";
  if(current.asOf-baseline.asOf<MIN_GAP||current.asOf-baseline.asOf>MAX_GAP)return report;
  for(const after of current.sources){
    const before=baseline.sources.find(s=>s.id===after.id);
    if(!before||!usable(before,baseline.asOf)||!usable(after,current.asOf))continue;
    const gap=after.checkedAt-before.checkedAt;
    if(gap<MIN_GAP||gap>MAX_GAP)continue;
    const shifts:EyeTopicShift[]=TOPICS.map(topic=>{
      const beforeCount=before.topics[topic],afterCount=after.topics[topic];
      const beforeShare=beforeCount/before.uniqueCount,afterShare=afterCount/after.uniqueCount;
      const numerator=afterCount*before.uniqueCount-beforeCount*after.uniqueCount;
      return {topic,beforeCount,afterCount,beforeShare,afterShare,
        deltaPercentagePoints:100*numerator/(before.uniqueCount*after.uniqueCount),
        direction:numerator>0?"INCREASED":numerator<0?"DECREASED":"UNCHANGED"};
    });
    report.sources.push({id:after.id,beforeSize:before.uniqueCount,afterSize:after.uniqueCount,shifts});
  }
  report.sources.sort((a,b)=>a.id.localeCompare(b.id));
  if(report.sources.length)report.state="OBSERVED";
  return report;
}
