import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {audit} from './integrity.mjs';
const read=p=>JSON.parse(readFileSync(p,'utf8'));
const result=audit(read('research/helix/q004b/data/manifest.json'),read,s=>createHash('sha256').update(s,'utf8').digest('hex'));
console.log(JSON.stringify(result,null,2));
if(result.failed)process.exitCode=1;
