/** Published Frontier E0–E2 publication: conservative STATIC editorial study scrutiny.
 * A returned descriptive interval NEVER establishes externally replicated alpha.
 * No assumptions about the sign/direction of its reported CI.
 */
export type HistoricalStudyStatus="NOT_CONFIRMED"|"INCONCLUSIVE"|"AWAITING_DATA"|"EXPLORATORY";
export type HistoricalStudyClass="REAL_HISTORICAL"|"NO_DIRECT_L2_TEST";
export type PublishedHistoricalStudy={
  id:string;title_ru:string;title_en:string;
  status:HistoricalStudyStatus;
  type:"HISTORICAL_TEST"|"DIRECT_L2_HYPOTHESIS";
  observations:number|null;
  data_class:HistoricalStudyClass;
  baseline_brier:number|null;challenger_brier:number|null;
  delta_ci_95:[number,number]|null;
  result_ru:string;result_en:string;source:string;
};
export type HistoricalReview={
 id:string;titleRu:string;titleEn:string;status:HistoricalStudyStatus;
 review:"MISSING_DIRECT_DATA"|"DESCRIPTIVE_INTERVAL_INCLUDES_ZERO"|"DESCRIPTIVE_NONZERO_NOT_REPLICATED";
 studyClass:HistoricalStudyClass;
 observationCount:number|null;
 baselineBrier:number|null;challengerBrier:number|null;
 brierDelta:number|null;ci95:[number,number]|null;
 provenance:string;
 independentReplication:false;validated:false;
};
export type FrontierEditorialReview={
  protocol:"veto-frontier-editorial-review-021";
  publicationMode:"VERSIONED_EDITORIAL_LEDGER";
  publicationAt:string;
  totalStudies:number;
  awaitingDirectData:number;
  withHistoricalObservations:number;
  intervalsIncludingZero:number;
  descriptiveIntervalsExcludingZero:number;
  independentlyValidated:0;
  studies:HistoricalReview[];
};
const obj=(x:unknown):x is Record<string,unknown>=>x!==null&&typeof x==="object"&&!Array.isArray(x);
const num=(x:unknown):x is number=>typeof x==="number"&&Number.isFinite(x);
const nonNeg=(x:unknown):x is number=>num(x)&&x>=0;
const kind=(x:unknown)=>["NOT_CONFIRMED","INCONCLUSIVE","AWAITING_DATA","EXPLORATORY"].includes(String(x));
const legit=(s:string)=>s.length>0&&s.length<=2000;
export function reviewPublishedFrontierLedger(data:unknown):FrontierEditorialReview{
 if(!obj(data)||data["schema_version"]!=="frontier-public-v1"||
   data["publication_mode"]!=="VERSIONED_EDITORIAL_LEDGER"||
   typeof data["published_at"]!=="string"||!Number.isFinite(Date.parse(data["published_at"]))||
   !Array.isArray(data["studies"])||data["studies"].length>60||data["studies"].length<1)
   throw new Error("UNRECOGNIZED_FRONTIER_EDITION");
 const ids=new Set<string>(),studies:HistoricalReview[]=[];
 for(const raw of data["studies"]){
   if(!obj(raw)||typeof raw["id"]!=="string"||!/^[A-Z0-9]{1,8}$/.test(raw["id"])||
     ids.has(raw["id"])||
     !kind(raw["status"])||
     typeof raw["title_ru"]!=="string"||!legit(raw["title_ru"])||
     typeof raw["title_en"]!=="string"||!legit(raw["title_en"])||
     typeof raw["result_ru"]!=="string"||!legit(raw["result_ru"])||
     typeof raw["result_en"]!=="string"||!legit(raw["result_en"])||
     typeof raw["source"]!=="string"||
     !/^https:\/\/github\.com\/margaryanlabs\/decision-command\/pull\/\d+$/.test(raw["source"])||
     !["REAL_HISTORICAL","NO_DIRECT_L2_TEST"].includes(String(raw["data_class"]))||
     !["HISTORICAL_TEST","DIRECT_L2_HYPOTHESIS"].includes(String(raw["type"]))||
     (raw["observations"]!==null&&(typeof raw["observations"]!=="number"||!Number.isSafeInteger(raw["observations"])||raw["observations"]<=0))||
     (raw["baseline_brier"]!==null&&(!nonNeg(raw["baseline_brier"])||raw["baseline_brier"]>1))||
     (raw["challenger_brier"]!==null&&(!nonNeg(raw["challenger_brier"])||raw["challenger_brier"]>1))||
     (raw["delta_ci_95"]!==null&&(!Array.isArray(raw["delta_ci_95"])||raw["delta_ci_95"].length!==2||
       !num(raw["delta_ci_95"][0])||!num(raw["delta_ci_95"][1])||
       raw["delta_ci_95"][0]>raw["delta_ci_95"][1])))
     throw new Error("UNTRUSTED_FRONTIER_STUDY");
   const recorded=raw["data_class"]==="REAL_HISTORICAL";
   if(recorded&&(raw["observations"]===null||raw["baseline_brier"]===null||
        raw["challenger_brier"]===null||raw["delta_ci_95"]===null))
     throw new Error("HISTORICAL_STUDY_MISSING_NUMBERS");
   if(!recorded&&(raw["observations"]!==null||raw["delta_ci_95"]!==null||
      raw["baseline_brier"]!==null||raw["challenger_brier"]!==null))
     throw new Error("MISSING_DIRECT_TEST_CANNOT_CLAIM_METRICS");
   ids.add(raw["id"]);
   const ci=raw["delta_ci_95"] as [number,number]|null;
   const includesZero=ci!==null&&ci[0]<=0&&ci[1]>=0;
   const review:HistoricalReview["review"]=!recorded?"MISSING_DIRECT_DATA":
     includesZero?"DESCRIPTIVE_INTERVAL_INCLUDES_ZERO":
     "DESCRIPTIVE_NONZERO_NOT_REPLICATED";
   studies.push({
     id:raw["id"],titleRu:raw["title_ru"],titleEn:raw["title_en"],
     status:raw["status"] as HistoricalStudyStatus,
     review,studyClass:raw["data_class"] as HistoricalStudyClass,
     observationCount:raw["observations"] as number|null,
     baselineBrier:raw["baseline_brier"] as number|null,
     challengerBrier:raw["challenger_brier"] as number|null,
     brierDelta:recorded?
       (raw["challenger_brier"] as number)-(raw["baseline_brier"] as number):null,
     ci95:ci,provenance:raw["source"],independentReplication:false,validated:false,
   });
 }
 return {
   protocol:"veto-frontier-editorial-review-021",
   publicationMode:"VERSIONED_EDITORIAL_LEDGER",
   publicationAt:data["published_at"] as string,
   totalStudies:studies.length,
   awaitingDirectData:studies.filter(x=>x.review==="MISSING_DIRECT_DATA").length,
   withHistoricalObservations:studies.filter(x=>x.studyClass==="REAL_HISTORICAL").length,
   intervalsIncludingZero:studies.filter(x=>x.review==="DESCRIPTIVE_INTERVAL_INCLUDES_ZERO").length,
   descriptiveIntervalsExcludingZero:studies.filter(x=>x.review==="DESCRIPTIVE_NONZERO_NOT_REPLICATED").length,
   independentlyValidated:0,
   studies,
 };
}
