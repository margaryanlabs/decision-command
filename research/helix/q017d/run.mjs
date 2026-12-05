import {readFileSync} from 'node:fs';
import {regimeStudy} from './regime.mjs';
const out=[];
for(const [id,start,end] of [['W1',Date.UTC(2026,0,1),Date.UTC(2026,5,1)],['W2',Date.UTC(2026,5,1),Date.UTC(2026,10,1)]])for(const symbol of ['DOTUSDT','LTCUSDT','ATOMUSDT']){const x=JSON.parse(readFileSync('research/helix/q017d/data/'+symbol+'-2026-'+id+'.json','utf8'));out.push({id,symbol,...regimeStudy(symbol,x.klines.rows,x.funding.rows,start,end)});}
console.log(JSON.stringify(out,null,2));
