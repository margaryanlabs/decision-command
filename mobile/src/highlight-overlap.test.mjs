import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mobileHighlightOverlap} from './highlight-overlap.ts';
// Original overlap policy, retained as a differential test oracle.
function original(items,atr,asOf){
 const result=new Set();
 if(atr==null||!Number.isFinite(atr)||atr<=0||!Number.isFinite(asOf))return result;
 const eligible=items.filter(o=>o.id&&(o.state==="ACTIVE"||o.state==="CONFIRMED")&&(o.side==="support"||o.side==="resistance")&&Number.isFinite(o.price)&&o.price>0&&Number.isFinite(o.confirmedAt)&&o.confirmedAt<=asOf&&o.anchors.length>0&&o.anchors.every(a=>Number.isFinite(a.time)&&Number.isFinite(a.confirmedAt)&&a.time<=a.confirmedAt&&a.confirmedAt<=asOf));
 const zones=eligible.filter(o=>o.kind==="support_zone"||o.kind==="resistance_zone");
 const lines=eligible.filter(o=>o.kind==="trendline");
 for(const z of zones)for(const l of lines){
  if(z.id===l.id||z.side!==l.side||z.source!==l.source||z.symbol!==l.symbol||z.interval!==l.interval||Math.abs(z.price-l.price)>atr*.25)continue;
  const times=new Set(z.anchors.map(a=>a.time));
  if(l.anchors.some(a=>times.has(a.time)))continue;
  result.add(z.id);result.add(l.id);
 }
 return result;
}
const row=(id,kind,patch={})=>({id,kind,state:'ACTIVE',side:'support',source:'A',symbol:'BTC',interval:'4h',price:100,confirmedAt:10,anchors:[{time:kind==='trendline'?2:1,confirmedAt:4}],...patch});
const compare=(rows,atr=4,asOf=10)=>assert.deepEqual([...mobileHighlightOverlap(rows,atr,asOf)],[...original(rows,atr,asOf)]);
test('exact original overlap, ordering, duplicate IDs, and identity boundaries',()=>{
 const z=row('z','support_zone'), l=row('l','trendline',{price:101});
 const rows=[z,l,row('different-source','trendline',{source:'B'}),row('different-symbol','trendline',{symbol:'ETH'}),row('different-interval','trendline',{interval:'1h'}),row('different-side','trendline',{side:'resistance'}),row('shared-anchor','trendline',{anchors:[{time:1,confirmedAt:4}]}),row('future','trendline',{confirmedAt:11}),row('far','trendline',{price:101.01}),row('z','trendline'),row('l','trendline')];
 assert.deepEqual([...mobileHighlightOverlap(rows,4,10)],['z','l']);compare(rows);
});
test('invalid inputs and point-in-time admission match the original',()=>{
 const rows=[row('z','support_zone'),row('l','trendline'),row('bad','trendline',{price:NaN}),row('later','trendline',{anchors:[{time:8,confirmedAt:11}]}),row('broken','trendline',{state:'BROKEN'}),row('blank','trendline',{anchors:[]})];
 for(const atr of [null,0,-1,NaN,Infinity,4])for(const asOf of [NaN,5,10,100])compare(rows,atr,asOf);
});
test('deterministic mixed-market fixtures preserve original result and insertion order',()=>{
 let seed=123456;const next=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed%n;};
 for(let k=0;k<80;k++){
  const rows=Array.from({length:120},(_,i)=>row('id'+next(100),['support_zone','resistance_zone','trendline','swing'][next(4)],{source:['a','b','a|b'][next(3)],symbol:['BTC','ETH','SOL'][next(3)],interval:['1h','4h'][next(2)],side:['support','resistance'][next(2)],state:['ACTIVE','CONFIRMED','BROKEN'][next(3)],price:90+next(40)/2,confirmedAt:next(14),anchors:[{time:next(6),confirmedAt:6}]}));
  compare(rows,1+next(20),10);
 }
});
test('large mixed-identity fixture does not require cross-market pairing',()=>{
 const rows=Array.from({length:3000},(_,i)=>row('id'+i,i%2?'trendline':'support_zone',{symbol:'market'+Math.floor(i/2)}));
 compare(rows);assert.equal(mobileHighlightOverlap(rows,4,10).size,3000);
});
