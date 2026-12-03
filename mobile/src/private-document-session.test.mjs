import {test} from 'node:test';
import assert from 'node:assert/strict';
import {documentExpectation} from './document-binding.mjs';
import {parseLocalFinancialCsv} from './local-financial-csv.mjs';
import {submitPrivateDocument} from './private-document-session.mjs';
const csv='metric,value,unit,period_end\nCLOSE,12.3400,USD,2025-12-31';
async function fixture(){
 const bytes=new TextEncoder().encode(csv),type='text/csv',name='market.csv';
 const expectation=await documentExpectation(bytes.buffer,type);
 const inspection={...parseLocalFinancialCsv(csv),name,type,size:bytes.length,expectation};
 const file={name,type,size:bytes.length,slice:()=>({arrayBuffer:async()=>bytes.slice().buffer})};
 const raw={version:'document-intake-v1',kind:'FINANCIAL_CSV',state:'EXTRACTED_UNVERIFIED',sha256:expectation.sha256,bytes:expectation.bytes,source:'USER_SUPPLIED',verification:'UNVERIFIED_CONTENT',archive_state:'NOT_PERSISTED',authorizes_trade:false,forecast:null,instrument:null,facts:inspection.observations};
 return {file,inspection,raw,consent:true,operatorAdmitted:()=>true,isCurrent:()=>true,send:async()=>raw};
}
test('explicit consent and private admission are required before reading or sending',async()=>{
 const f=await fixture();const file={...f.file,slice:()=>assert.fail('read without admission')};
 for(const patch of [{consent:false},{operatorAdmitted:()=>false},{isCurrent:()=>false},{send:null}])assert.notEqual((await submitPrivateDocument({...f,file,...patch})).state,'received');
});
test('exact CSV bytes and receipt reconcile; body is not returned or retained by adapter',async()=>{
 const f=await fixture();let body;const result=await submitPrivateDocument({...f,send:async request=>{body=request.body;assert.equal(new TextDecoder().decode(body),csv);assert.deepEqual(request.headers,{'Content-Type':'text/csv','X-Veto-Document-Consent':'true'});return f.raw;}});
 assert.equal(result.state,'received');assert.equal(result.receipt.observations[0].value_decimal,'12.3400');assert.equal(result.receipt.canInvoke,false);assert.ok(new Uint8Array(body).every(n=>n===0));assert.equal(Object.hasOwn(result,'body'),false);
});
test('same-size file substitution and changed local rows fail before transport',async()=>{
 const f=await fixture(),changed=new TextEncoder().encode(csv.replace('12.3400','13.3400'));
 const send=async()=>assert.fail('unexpected transport');
 assert.equal((await submitPrivateDocument({...f,send,file:{...f.file,slice:()=>({arrayBuffer:async()=>changed.slice().buffer})}})).state,'file-changed');
 assert.equal((await submitPrivateDocument({...f,send,inspection:{...f.inspection,observations:[]}})).state,'file-changed');
});
test('actor change and cancellation suppress late results',async()=>{
 const f=await fixture();let active=true;assert.equal((await submitPrivateDocument({...f,isCurrent:()=>active,send:async()=>{active=false;return f.raw}})).state,'superseded');
 const controller=new AbortController();assert.equal((await submitPrivateDocument({...f,signal:controller.signal,send:async()=>{controller.abort();return f.raw}})).state,'cancelled');
});
test('mismatched or overstated receipt cannot enter the evidence view',async()=>{
 const f=await fixture();for(const raw of [{...f.raw,verification:'VERIFIED'},{...f.raw,sha256:'0'.repeat(64)},{...f.raw,facts:[{...f.raw.facts[0],value_decimal:'12.34'}]}])assert.equal((await submitPrivateDocument({...f,send:async()=>raw})).state,'invalid-receipt');
});
test('PNG receives structure-only receipt and never semantic observations',async()=>{
 const bytes=new Uint8Array(64);bytes.set([137,80,78,71,13,10,26,10]);const type='image/png',name='chart.png';const expectation=await documentExpectation(bytes.buffer,type);
 const raw={version:'png-scanline-validation-v1',kind:'PNG',state:'SCANLINES_VALIDATED',sha256:expectation.sha256,bytes:64,source:'USER_SUPPLIED',verification:'UNVERIFIED_CONTENT',archive_state:'NOT_PERSISTED',authorizes_trade:false,forecast:null,facts:[],width:1,height:1,pixels_decoded:false,inflated_bytes:4,channels:3,content_analyzed:false};
 const result=await submitPrivateDocument({file:{name,type,size:64,slice:()=>({arrayBuffer:async()=>bytes.slice().buffer})},inspection:{name,type,size:64,state:'selected',expectation},consent:true,isCurrent:()=>true,operatorAdmitted:()=>true,send:async()=>raw});assert.equal(result.state,'received');assert.deepEqual(result.receipt.observations,[]);assert.equal(result.receipt.content_analyzed,false);
});
