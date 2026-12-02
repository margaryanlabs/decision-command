import {inspectWorldSnapshot} from "./world.mjs";
function knowledgeProject(registry){
 const ids=["knowledge-graph","market-memory","historical-parallels","regime","evidence"];
 if(!Array.isArray(registry?.technologies))throw Error("KNOWLEDGE_REGISTRY_INVALID");
 const dependencies=ids.map(id=>{const x=registry.technologies.find(t=>t.id===id);if(!x||x.executionAuthority!==false||!Array.isArray(x.evidence)||!x.evidence.length)throw Error("KNOWLEDGE_DEPENDENCY_MISSING");return {id,evidence:x.evidence,status:x.upstreamStatus};});
 return {version:"market-dna-knowledge-contract-v1",status:"HOLD",dependencies,dimensions:["RETURN_4H_PCT","RETURN_24H_PCT","REALIZED_VOL_24H_PCT"],graphContract:"financial-world-model-contract-v1",blockers:["CANONICAL_ADAPTERS_NOT_CONNECTED","PROFILE_SOURCE_AUTHENTICITY_NOT_VERIFIED","ENTITY_RESOLUTION_NOT_VERIFIED","INDEPENDENT_ANALOGUE_VALIDATION_REQUIRED","DURABLE_STORAGE_NOT_CONFIGURED"],observedProfiles:null,personalFinancialDnaIncluded:false,live:false,writeAuthority:false,executionAuthority:false,promotionAuthority:false};
}

function inspectMarketProfiles(bundle){
 const exact=(x,k)=>!!x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===k.length&&k.every(a=>Object.hasOwn(x,a));
 const id=x=>typeof x==="string"&&/^[a-zA-Z0-9][a-zA-Z0-9_.:-]{0,127}$/.test(x);
 const hash=x=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x);
 const stamp=x=>Number.isSafeInteger(x)&&x>=1000000000000&&x<=4102444800000;
 const finite=x=>typeof x==="number"&&Number.isFinite(x)&&Math.abs(x)<=1000000;
 const hour=3600000;
 const result=(state,reasons,summary=null)=>({state,reasons,summary,sourceAuthenticity:"NOT_VERIFIED",predictiveSkill:"NOT_ESTABLISHED",executionAuthority:false,promotionAuthority:false});
 if(!exact(bundle,["asOfMs","instrumentId","venueId","marketType","methodologyId","profiles"])||!stamp(bundle.asOfMs)||![bundle.instrumentId,bundle.venueId,bundle.methodologyId].every(id)||!["SPOT","PERPETUAL","EQUITY","INDEX","FX","COMMODITY"].includes(bundle.marketType)||!Array.isArray(bundle.profiles)||bundle.profiles.length>1000)return result("INVALID",["BUNDLE_SCHEMA_INVALID"]);
 const seen=new Set(),digests=new Set();let last=-1;
 for(const p of bundle.profiles){
  if(!exact(p,["profileId","instrumentId","venueId","marketType","methodologyId","anchorMs","windowStartMs","availableMs","sourceDigest","return4hPct","return24hPct","realizedVol24hPct","regime"])||!id(p.profileId)||seen.has(p.profileId)||!hash(p.sourceDigest)||digests.has(p.sourceDigest)||p.instrumentId!==bundle.instrumentId||p.venueId!==bundle.venueId||p.marketType!==bundle.marketType||p.methodologyId!==bundle.methodologyId)return result("INVALID",["PROFILE_IDENTITY_OR_SCOPE_INVALID"]);
  if(![p.anchorMs,p.windowStartMs,p.availableMs].every(stamp)||p.anchorMs%hour!==0||p.windowStartMs!==p.anchorMs-24*hour||p.availableMs<p.anchorMs||p.availableMs>bundle.asOfMs||p.anchorMs<=last)return result("INVALID",["PROFILE_CHRONOLOGY_INVALID"]);
  if(![p.return4hPct,p.return24hPct,p.realizedVol24hPct].every(finite)||p.return4hPct<=-100||p.return24hPct<=-100||p.realizedVol24hPct<0||!["TREND","RANGE","VOLATILITY_EXPANSION","CRISIS","EVENT","LIQUIDITY_STRESS","TRANSITION","UNKNOWN"].includes(p.regime))return result("INVALID",["PROFILE_FEATURE_INVALID"]);
  seen.add(p.profileId);digests.add(p.sourceDigest);last=p.anchorMs;
 }
 const summary={profiles:seen.size,firstAnchorMs:bundle.profiles[0]?.anchorMs??null,lastAnchorMs:bundle.profiles.at(-1)?.anchorMs??null,unknownRegimes:bundle.profiles.filter(x=>x.regime==="UNKNOWN").length,overlappingLookbacksPossible:bundle.profiles.some((x,i)=>i>0&&x.windowStartMs<bundle.profiles[i-1].anchorMs)};
 return result(seen.size?"REVIEW_REQUIRED":"INSUFFICIENT",["SOURCE_AND_FEATURE_RECOMPUTATION_REQUIRED","ANALOGUE_VALIDATION_REQUIRED","NO_PREDICTIVE_CLAIM"],summary);
}

function queryKnowledgeNeighborhood(graph,entityId,inspect){
 const reviewed=inspect(graph);
 if(reviewed.state!=="REVIEW_REQUIRED")return {state:reviewed.state,reasons:reviewed.reasons,relations:[],causalIdentification:"NOT_ESTABLISHED",executionAuthority:false};
 if(typeof entityId!=="string"||!graph.entities.some(n=>n.id===entityId))return {state:"NOT_FOUND",relations:[],causalIdentification:"NOT_ESTABLISHED",executionAuthority:false};
 const relations=graph.relations.filter(e=>(e.from===entityId||e.to===entityId)&&e.validFromMs<=graph.validAtMs&&(e.validToMs===null||e.validToMs>graph.validAtMs)).map(e=>({id:e.id,from:e.from,to:e.to,kind:e.kind,classification:e.classification,evidenceDigest:e.evidenceDigest,methodologyId:e.methodologyId,validFromMs:e.validFromMs,validToMs:e.validToMs,availableMs:e.availableMs,value:e.value,unit:e.unit}));
 return {state:relations.length?"REVIEW_REQUIRED":"INSUFFICIENT",relations,sourceAuthenticity:"NOT_VERIFIED",causalIdentification:"NOT_ESTABLISHED",executionAuthority:false};
}

function renderKnowledge(m,ru){
 const e=x=>String(x).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
 return '<nav><a href="/?lang='+(ru?"ru":"en")+'">'+(ru?"Обзор":"Overview")+'</a></nav><h1>Financial Knowledge Graph &amp; Market DNA</h1><p>HOLD · '+(ru?"Рыночные профили, не персональные данные; прогноз не доказан":"Market profiles, not personal data; predictive skill not established")+'</p><section><h2>Market DNA</h2><p>'+m.dimensions.map(e).join(" · ")+'</p><h2>Knowledge Graph</h2><p>'+e(m.graphContract)+'</p></section><div class="grid">'+m.dependencies.map(x=>'<section><h2>'+e(x.id)+'</h2>'+x.evidence.map(y=>'<p><code>'+e(y.path)+'</code> · '+e(y.revision)+'</p>').join("")+'</section>').join("")+'</div><h2>Blockers</h2>'+m.blockers.map(x=>'<p>'+e(x)+'</p>').join("");
}
function queryKnowledgeGraph(graph,entityId){return queryKnowledgeNeighborhood(graph,entityId,inspectWorldSnapshot)}
export {knowledgeProject,inspectMarketProfiles,queryKnowledgeGraph,renderKnowledge};
