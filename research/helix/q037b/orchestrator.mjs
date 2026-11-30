// Offline research governance only. No network, execution, or authorization.
export function fingerprint(p){
 const key=x=>typeof x==="string"?x.trim().toLowerCase().replace(/\s+/g," "):"";
 const list=a=>Array.isArray(a)?[...new Set(a.map(key))].sort():[];
 return JSON.stringify([key(p.mechanism),list(p.features),list(p.universe),key(p.schedule),list(p.controls),key(p.costModel),key(p.dataset)]);
}
export function evaluate(registry,p,context){
 const reasons=[],finish=(status)=>({id:p.id??null,status,reasons,executionAuthorized:false,paperAuthorized:false,holdoutActivated:false});
 const bad=m=>{reasons.push(m);return finish("REJECTED")};
 if(!registry||registry.schema!=="helix-alpha-genome-v1"||!Array.isArray(registry.entries)||registry.entries.some(e=>e.authorized!==false)||!context||typeof p!=="object"||p===null)return {id:null,status:"REJECTED",reasons:["INVALID_CONTEXT"],executionAuthorized:false,paperAuthorized:false,holdoutActivated:false};
 if(p.executionAuthorized||p.paperAuthorized||p.holdoutActivated||p.liveAuthorized||p.action==="execute"||p.action==="activate_holdout")return bad("NO_EXECUTION_AUTHORITY");
 if(!["registry_recovery","source_recovery","diagnostic","development"].includes(p.action)||typeof p.id!=="string"||!p.id.trim())return bad("INVALID_PROPOSAL");
 if(p.action!=="development"){
  const entry=registry.entries.find(e=>e.id===p.target);
  if(p.action==="registry_recovery"&&p.target==="COVERAGE_GAPS"){reasons.push("RECOVER_MISSING_RESEARCH_EVIDENCE");return finish("RECOVERY_REVIEW");}
  if(!entry)return bad("UNKNOWN_TARGET");
  if(p.action==="registry_recovery"&&entry.status==="UNKNOWN"||p.action==="source_recovery"&&entry.status==="BLOCKED"){reasons.push("RECOVER_WITHOUT_CHANGING_TRADE_PERMISSIONS");return finish("RECOVERY_REVIEW");}
  if(p.action==="diagnostic"){reasons.push("DESCRIPTIVE_ONLY_NO_NEW_SIGNAL");return finish("DIAGNOSTIC_REVIEW");}
  return bad("RECOVERY_NOT_APPLICABLE");
 }
 const strings=["family","mechanism","schedule","costModel","dataset","noveltyRationale"],arrays=["features","universe","controls"];
 if(strings.some(k=>typeof p[k]!=="string"||!p[k].trim())||arrays.some(k=>!Array.isArray(p[k])||!p[k].length||p[k].some(x=>typeof x!=="string"||!x.trim())))return bad("INCOMPLETE_SPEC");
 if(!Array.isArray(context.frozenFingerprints)||!Array.isArray(context.aliases)||context.frozenFingerprints.some(x=>typeof x!=="string")||context.aliases.some(x=>!x||typeof x.alias!=="string"||typeof x.family!=="string"))return bad("INVALID_NOVELTY_CONTEXT");
 const family=p.family.trim().toLowerCase(),alias=context.aliases.find(a=>a.alias===family)?.family??family,prior=registry.entries.find(e=>e.family===alias);
 if(prior){reasons.push("KNOWN_FAMILY:"+prior.id+":"+prior.status);return finish(prior.status==="BLOCKED"||prior.status==="UNKNOWN"?"BLOCKED_PRIOR_EVIDENCE":"REJECTED_DUPLICATE_FAMILY");}
 if(context.frozenFingerprints.includes(fingerprint(p)))return bad("DUPLICATE_FINGERPRINT");
 if(context.registryComplete!==true)reasons.push("REGISTRY_INCOMPLETE");
 if(context.semanticNoveltyReviewed!==true)reasons.push("SEMANTIC_NOVELTY_NOT_REVIEWED");
 if(!/^[a-f0-9]{40}$/.test(p.sourceBlob??"")||context.sourceVerified!==true)reasons.push("SOURCE_UNVERIFIED");
 if(context.causalAvailabilityVerified!==true)reasons.push("CAUSAL_AVAILABILITY_UNVERIFIED");
 if(p.fundingBearing!==true&&p.fundingBearing!==false)reasons.push("FUNDING_SCOPE_UNKNOWN");
 if(p.fundingBearing===true&&context.independentFundingVerified!==true)reasons.push("FUNDING_UNVERIFIED");
 const s=p.sample;
 if(!s||![s.capacity,s.minimum,s.groupCapacity,s.minimumGroups].every(Number.isSafeInteger)||s.minimum<=0||s.minimumGroups<=0||s.capacity<s.minimum||s.groupCapacity<s.minimumGroups||s.groupCapacity>s.capacity||s.minimumGroups>s.minimum)reasons.push("INSUFFICIENT_SAMPLE_CAPACITY");
 if(!p.controls.some(c=>c.trim().toLowerCase()==="cash")||new Set(p.controls.map(c=>c.trim().toLowerCase())).size<3)reasons.push("INSUFFICIENT_CONTROLS");
 if(!Array.isArray(p.costsBps)||p.costsBps.length<2||p.costsBps.some(x=>!Number.isFinite(x)||x<=0)||Math.max(...p.costsBps)<25||Math.min(...p.costsBps)>10)reasons.push("COST_STRESS_MISSING");
 if(p.usesHoldout!==false)reasons.push("HOLDOUT_NOT_EXCLUDED");
 return finish(reasons.length?"BLOCKED_PREREQUISITES":"HUMAN_REVIEW_ONLY");
}
export function queue(registry){
 const p=[{id:"R01",action:"registry_recovery",target:"COVERAGE_GAPS"},{id:"R02",action:"registry_recovery",target:"Q036G"},{id:"R03",action:"source_recovery",target:"Q035H"},{id:"R04",action:"source_recovery",target:"Q035N"},{id:"R05",action:"source_recovery",target:"Q036K"},{id:"R06",action:"source_recovery",target:"Q021C"}];
 return p.map(x=>({...x,...evaluate(registry,x,{})}));
}
