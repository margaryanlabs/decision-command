import {readFileSync} from 'node:fs';
import {breakout} from './breakout.mjs';
const out=[];
for(const [id,start,end] of [['H1',Date.UTC(2025,0,1),Date.UTC(2025,6,1)],['H2',Date.UTC(2025,6,1),Date.UTC(2026,0,1)]])for(const symbol of ['ETCUSDT','FILUSDT','AAVEUSDT']){const x=JSON.parse(readFileSync('research/helix/q019a/data/'+symbol+'-2025-'+id+'.json','utf8'));out.push({id,symbol,...breakout(symbol,x.klines.rows,x.funding.rows,start,end)});}
console.log(JSON.stringify(out,null,2));
