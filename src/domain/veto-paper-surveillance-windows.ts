/** Validate the exact fixed UTC windows returned by the read-only V116 RPC. */
const DAY=86400000;
const object=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==="object"&&!Array.isArray(v);
const time=(v:unknown)=>typeof v==="string"?Date.parse(v):NaN;
const count=(v:unknown):v is number=>typeof v==="number"&&Number.isSafeInteger(v)&&v>=0;
const numeric=(v:unknown):v is number=>typeof v==="number"&&Number.isFinite(v);
export function validPaperSurveillanceWindows(value:unknown):boolean{
 if(!object(value)||!Array.isArray(value["windows"])||value["windows"].length!==2)return false;
 const end=time(value["as_of"]);
 if(!Number.isFinite(end))return false;
 let total=0;
 for(let i=0;i<2;i++){
  const w=value["windows"][i];
  if(!object(w)||w["label"]!==(i===0?"LATEST_24H":"PRIOR_24H"))return false;
  const finish=end-i*DAY,start=finish-DAY;
  if(time(w["start_at"])!==start||time(w["end_at"])!==finish||
   !count(w["observed_ticks"])||w["observed_ticks"]>1440||
   !numeric(w["coverage_pct"])||Math.abs(w["coverage_pct"]-w["observed_ticks"]*100/1440)>0.005000001||
   !count(w["closed_trades"])||!numeric(w["max_drawdown_pct"])||w["max_drawdown_pct"]<0||
   !numeric(w["largest_missing_minutes"])||w["largest_missing_minutes"]<0||
   (w["return_pct"]!==null&&!numeric(w["return_pct"])))return false;
  total+=w["observed_ticks"];
  if(w["observed_ticks"]===0){
   if(w["first_observed_at"]!==null||w["last_observed_at"]!==null||
      w["first_equity"]!==null||w["last_equity"]!==null||w["return_pct"]!==null)return false;
  }else{
   const first=time(w["first_observed_at"]),last=time(w["last_observed_at"]);
   if(!Number.isFinite(first)||!Number.isFinite(last)||first<start||last>=finish||first>last||
      !numeric(w["first_equity"])||w["first_equity"]<0||!numeric(w["last_equity"])||w["last_equity"]<0)return false;
  }
 }
 const tagged=value["versioned_ticks_48h"],untagged=value["unversioned_ticks_48h"],versions=value["distinct_evaluator_versions_48h"];
 if(!count(tagged)||!count(untagged)||!count(versions)||tagged+untagged!==total||
    versions>tagged||(tagged>0&&versions===0))return false;
 const expected=tagged===0?"UNATTESTED_HISTORY":versions>1?"MULTIPLE_EVALUATOR_VERSIONS":
   untagged>0?"PARTIALLY_TAGGED_HISTORY":"SINGLE_EVALUATOR_SOURCE_TAG";
 return value["evaluator_source_version_status"]===expected;
}
