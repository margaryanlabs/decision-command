import {createHash} from 'node:crypto';
// Offline evidence bridge, never grants execution or verifies external source authenticity.
function verifyFundingArtifacts(event, artifacts, policy, asOf, digest){
 const ok=(v,m)=>{if(!v)throw Error(m)},hex=x=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x),int=Number.isSafeInteger,num=x=>typeof x==="number"&&Number.isFinite(x),pos=x=>num(x)&&x>0,keys=(o,k)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).sort().join(",")===k.split(",").sort().join(",");
 const T=60000,roles=["price","schedule","funding"],hashes=roles.map(r=>event?.[r+"Hash"]);
 ok(event&&typeof event.symbol==="string"&&event.symbol.length>0&&int(event.t)&&int(event.exit)&&event.exit>event.t&&int(asOf)&&asOf>=event.exit&&pos(event.entryOpen)&&pos(event.exitOpen)&&hashes.every(hex)&&new Set(hashes).size===3,"EVENT");
 ok(typeof digest==="function"&&Array.isArray(artifacts)&&artifacts.length===3&&policy&&Array.isArray(policy.sources)&&policy.sources.length===3,"POLICY");
 const sources=roles.map(role=>{const a=policy.sources.filter(s=>s?.role===role);ok(a.length===1&&typeof a[0].provider==="string"&&a[0].provider.trim()&&typeof a[0].root==="string"&&a[0].root.trim(),"SOURCE_POLICY");return a[0]});
 ok(sources[1].provider!==sources[2].provider&&sources[1].root!==sources[2].root,"INDEPENDENCE_POLICY");
 const docs={};
 roles.forEach((role,i)=>{const a=artifacts.filter(x=>x?.hash===hashes[i]);ok(a.length===1&&typeof a[0].body==="string"&&digest(a[0].body)===hashes[i],"ARTIFACT_HASH "+role);const d=JSON.parse(a[0].body);
 ok(keys(d,"schema,role,provider,root,symbol,from,to,capturedAt,rows")&&d.schema==="helix.source.v1"&&d.role===role&&d.provider===sources[i].provider&&d.root===sources[i].root&&d.symbol===event.symbol&&int(d.from)&&int(d.to)&&int(d.capturedAt)&&d.capturedAt>=event.exit&&d.capturedAt<=asOf&&Array.isArray(d.rows),"ENVELOPE "+role);
 ok(d.from===event.t-(role==="price"?0:T)&&d.to===event.exit+(role==="price"?0:T),"COVERAGE "+role);docs[role]=d.rows;});
 const p=docs.price;ok(p.length===2&&p.every(x=>keys(x,"t,open")&&int(x.t)&&pos(x.open))&&p[0].t===event.t&&p[1].t===event.exit&&p[0].open===event.entryOpen&&p[1].open===event.exitOpen,"PRICE");
 const s=docs.schedule,f=docs.funding;
 ok(s.every((x,i)=>keys(x,"t")&&int(x.t)&&x.t>=event.t-T&&x.t<=event.exit+T&&(!i||x.t>s[i-1].t)),"SCHEDULE");
 ok(f.every((x,i)=>keys(x,"t,rate,mark")&&int(x.t)&&x.t>=event.t-T&&x.t<=event.exit+T&&num(x.rate)&&pos(x.mark)&&(!i||x.t>f[i-1].t)),"FUNDING");
 ok(s.length===f.length,"FUNDING_COUNT");
 const actual=[];
 for(let i=0;i<s.length;i++){const nominal=s[i].t,row=f[i];ok(Math.abs(nominal-row.t)<=T,"SETTLEMENT_ALIGNMENT");const a=nominal>event.t&&nominal<=event.exit,b=row.t>event.t&&row.t<=event.exit;ok(a===b,"BOUNDARY_CLOCK_AMBIGUITY");if(b)actual.push(row);}
 ok(Array.isArray(event.expectedTimes)&&event.expectedTimes.length===actual.length&&event.expectedTimes.every((t,i)=>t===actual[i].t)&&Array.isArray(event.funding)&&event.funding.length===actual.length&&event.funding.every((x,i)=>keys(x,"t,rate,mark")&&x.t===actual[i].t&&x.rate===actual[i].rate&&x.mark===actual[i].mark),"OUTCOME_BINDING");
 return {classification:"LOCAL_ARTIFACT_BINDING_PASS",symbol:event.symbol,settlements:actual.length,contentHashesMatch:true,declaredSourceRolesDistinct:true,sourceAuthenticityVerified:false,independentFundingCompletenessVerified:false,independentCustodyVerified:false,trustedTimeVerified:false,holdoutActivated:false,executionAuthorized:false};
}
export function verifyArtifacts(event,artifacts,policy,asOf){return verifyFundingArtifacts(event,artifacts,policy,asOf,body=>createHash('sha256').update(body,'utf8').digest('hex'));}
