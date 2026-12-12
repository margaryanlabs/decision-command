import {readFileSync} from 'node:fs';
import {shock} from '../q018b/shock.mjs';
const out=[];
for(const [id,start,end] of [['H1',Date.UTC(2024,0,1),Date.UTC(2024,6,1)],['H2',Date.UTC(2024,6,1),Date.UTC(2025,0,1)]])for(const symbol of ['BCHUSDT','DOGEUSDT','NEARUSDT']){const x=JSON.parse(readFileSync('research/helix/q018c/data/'+symbol+'-2024-'+id+'.json','utf8'));out.push({id,symbol,...shock(symbol,x.klines.rows,x.funding.rows,start,end)});}
console.log(JSON.stringify(out,null,2));
