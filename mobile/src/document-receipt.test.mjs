import test from 'node:test';
import assert from 'node:assert/strict';
import {decodeDocumentReceipt as decode} from './document-receipt.mjs';
const sha256='a'.repeat(64);
const expected={type:'text/csv',sha256,bytes:100};
const base={sha256,bytes:100,source:'USER_SUPPLIED',verification:'UNVERIFIED_CONTENT',archive_state:'NOT_PERSISTED',authorizes_trade:false,forecast:null};
const fact={metric:'REVENUE',value_decimal:'1234567890123456.12345678',unit:'USD',period_end:'2024-02-29',source_row:2};
const csv={...base,version:'document-intake-v1',kind:'FINANCIAL_CSV',state:'EXTRACTED_UNVERIFIED',facts:[fact],instrument:null};
const png={...base,version:'png-scanline-validation-v1',kind:'PNG',state:'SCANLINES_VALIDATED',facts:[],width:2,height:3,channels:4,inflated_bytes:27,pixels_decoded:false,content_analyzed:false};
const pngExpected={...expected,type:'image/png'};
test('CSV retains exact decimal and provenance, not trade or invocation authority',()=>{
 const r=decode(csv,expected);assert.equal(r.observations[0].value_decimal,fact.value_decimal);assert.equal(r.verification,'UNVERIFIED_CONTENT');assert.equal(r.instrument,null);assert.equal(r.canInvoke,false);assert.equal(r.authorizes_trade,false);assert.notEqual(r.observations[0],fact);
});
test('receipt must match current local digest, length and type',()=>{
 for(const e of [{...expected,sha256:'b'.repeat(64)},{...expected,bytes:101},pngExpected,{...expected,type:'application/pdf'},{...expected,extra:true},null])assert.equal(decode(csv,e),null);
});
test('rejects claims of verification, storage, forecasting and extra fields',()=>{
 for(const change of [{verification:'VERIFIED'},{archive_state:'STORED'},{authorizes_trade:true},{forecast:{}},{instrument:'AAPL'},{canInvoke:true},{version:'unknown'}])assert.equal(decode({...csv,...change},expected),null);
});
test('rejects malformed or ambiguous CSV observations',()=>{
 for(const f of [{...fact,value_decimal:'1\n'},{...fact,value_decimal:'1e5'},{...fact,value_decimal:'=1+1'},{...fact,value_decimal:'01'},{...fact,period_end:'2025-02-29'},{...fact,period_end:'0000-01-01'},{...fact,unit:'EUR'},{...fact,source_row:3},{...fact,metric:'constructor'},{...fact,extra:true},{...fact,metric:'CLOSE',value_decimal:'-0.1'},{...fact,metric:'CLOSE',value_decimal:'0.00000000'}])assert.equal(decode({...csv,facts:[f]},expected),null);
 assert.equal(decode({...csv,facts:[fact,{...fact,source_row:3}]},expected),null);
 assert.equal(decode({...csv,facts:[]},expected),null);
});
test('PNG receipt is structural only',()=>{
 const r=decode(png,pngExpected);assert.equal(r.content_analyzed,false);assert.deepEqual(r.observations,[]);assert.equal(r.canInvoke,false);
});
test('rejects old envelope-only PNG and false semantic claims or invalid dimensions',()=>{
 for(const change of [{state:'STRUCTURE_ONLY'},{version:'document-intake-v1'},{facts:[fact]},{pixels_decoded:true},{content_analyzed:true},{width:4097},{width:4096,height:4096},{channels:1},{inflated_bytes:26}])assert.equal(decode({...png,...change},pngExpected),null);
});
