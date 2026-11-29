import {readFileSync} from 'node:fs';
import {shock} from './shock.mjs';
const out=[];
for(const [id,start,end] of [['W1',Date.UTC(2026,0,1),Date.UTC(2026,6,1)],['W2',Date.UTC(2026,6,1),Date.UTC(2026,10,1)]])for(const symbol of ['BCHUSDT','DOGEUSDT','NEARUSDT']){
 const x=JSON.parse(readFileSync('research/helix/q018b/data/'+symbol+'-2026-'+id+'.json','utf8'));
 out.push({id,symbol,...shock(symbol,x.klines.rows,x.funding.rows,start,end)});
}
console.log(JSON.stringify(out,null,2));
