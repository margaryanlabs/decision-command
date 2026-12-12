import {readFileSync} from 'node:fs';
import {isDeepStrictEqual} from 'node:util';
import {describeObservation} from './observation.mjs';
const e=JSON.parse(readFileSync('docs/helix/HELIX_Q012C_REST_OBSERVATION_RESULTS_20261128.json','utf8'));
const results=e.samples.map(s=>({symbol:s.symbol,ok:!s.error&&isDeepStrictEqual(describeObservation(s.symbol,s.book,s.tradeResponse.result),s.description)&&s.description.status==='DESCRIPTIVE_ONLY'}));
console.log(JSON.stringify(results,null,2));if(results.some(x=>!x.ok))process.exitCode=1;
