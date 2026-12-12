import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {stripTypeScriptTypes} from 'node:module';
const raw=readFileSync(process.argv[2]||new URL('./route.ts',import.meta.url));
const blob=createHash('sha1').update(`blob ${raw.length}\0`).update(raw).digest('hex');
assert.equal(blob,'732ba0b20cca5b1ea9087a8e56997257ff8d5239');
// Replace only framework registration and downstream storage/dispatch imports.
const source=raw.toString().replace(/^import \{createFileRoute\}[^\n]+\n/m,'const createFileRoute=()=>x=>x;\n').replace(/^import \{inspectChartsPerpetualWorker,tickChartsPerpetualWorker\}[^\n]+\n/m,'let inspections=0,ticks=0; const inspectChartsPerpetualWorker=async()=>{inspections++;return "SYNTHETIC_READY"}; const tickChartsPerpetualWorker=async()=>{ticks++;throw Error("dispatch stub");}; export const counters=()=>({inspections,ticks});\n');
const {Route,counters}=await import('data:text/javascript;base64,'+Buffer.from(stripTypeScriptTypes(source)).toString('base64'));
const shadow='s'.repeat(64),live='l'.repeat(64),url='https://vetointelligence.com/api/charts-perpetual-worker';
const keys=['NODE_ENV','VETO_HELIX_SHADOW_TOKEN','VETO_CHARTS_PERPETUAL_WORKER_TOKEN','VETO_CHARTS_PERPETUAL_WORKER_ENABLED','RENDER','RENDER_SERVICE_ID','RENDER_EXTERNAL_HOSTNAME'];
async function check({method='GET',token=shadow,headers={},env={},target=url,status,read=0}){
 const saved=Object.fromEntries(keys.map(k=>[k,process.env[k]]));
 try{for(const k of keys)delete process.env[k];Object.assign(process.env,{NODE_ENV:'production',VETO_HELIX_SHADOW_TOKEN:shadow,VETO_CHARTS_PERPETUAL_WORKER_TOKEN:live,VETO_CHARTS_PERPETUAL_WORKER_ENABLED:'false'},env);
 const before=counters();const h=new Headers(headers);if(token!==null)h.set('authorization','Bearer '+token);
 const r=await Route.server.handlers[method]({request:new Request(target,{method,headers:h})});assert.equal(r.status,status);assert.equal(counters().inspections-before.inspections,read);assert.equal(counters().ticks,before.ticks);assert.equal(r.headers.get('Cache-Control'),'private, no-store');
 }finally{for(const k of keys){if(saved[k]===undefined)delete process.env[k];else process.env[k]=saved[k];}}
}
for(const [name,c] of [
 ['shadow GET permitted with execution disabled',{status:200,read:1}],
 ['missing bearer denied',{token:null,status:404}],
 ['mismatched bearer denied',{token:'x'.repeat(64),status:404}],
 ['live bearer cannot inspect',{token:live,status:404}],
 ['missing shadow configuration denied',{env:{VETO_HELIX_SHADOW_TOKEN:''},status:404}],
 ['shared credentials denied',{env:{VETO_CHARTS_PERPETUAL_WORKER_TOKEN:shadow},status:404}],
 ['browser origin denied',{headers:{origin:'https://vetointelligence.com'},status:404}],
 ['cookie denied',{headers:{cookie:'synthetic=1'},status:404}],
 ['plain HTTP denied',{target:url.replace('https:','http:'),status:404}],
 ['trusted Render proxy GET permitted',{target:url.replace('https:','http:'),headers:{'x-forwarded-proto':'https'},env:{RENDER_SERVICE_ID:'srv-dbqctpl6e07s73eri20g'},status:200,read:1}],
 ['shadow POST denied even if worker enabled',{method:'POST',env:{VETO_CHARTS_PERPETUAL_WORKER_ENABLED:'true'},status:404}],
 ['live POST denied with worker disabled',{method:'POST',token:live,status:404}]
])test(name,()=>check(c));
