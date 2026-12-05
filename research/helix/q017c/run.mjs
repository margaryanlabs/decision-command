// Offline replay of frozen Q017C. Run from repository root, no network.
import {readFileSync} from 'node:fs';
import {leadLag} from './lead-lag.mjs';
const out=[];
for(const [id,start,end] of [['Q1',Date.UTC(2026,0,1),Date.UTC(2026,3,1)],['Q3',Date.UTC(2026,6,1),Date.UTC(2026,9,1)]]){
 const data=Object.fromEntries(['BTCUSDT','LINKUSDT','AVAXUSDT'].map(symbol=>{const r=JSON.parse(readFileSync('research/helix/q017c/data/'+symbol+'-2026-'+id+'.json','utf8'));return [symbol,{klines:r.klines.rows,funding:r.funding.rows}];}));
 out.push({id,start,end,...leadLag(data,start,end)});
}
console.log(JSON.stringify(out,null,2));
