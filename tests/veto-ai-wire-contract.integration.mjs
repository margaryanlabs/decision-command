import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {microstructureRows} from '../src/domain/veto-ai-microstructure.ts';
import {parseCrossMarket} from '../src/domain/veto-ai-cross-market.ts';
import {parseBook} from '../src/domain/veto-ai-hypothesis.ts';
import {parseReasoning} from '../src/domain/veto-ai-reasoning.ts';

const root=fileURLToPath(new URL('../',import.meta.url));
const result=spawnSync(process.env.PYTHON??'python',['-m','veto_research.wire_contract_fixture'],{
  cwd:root,env:{...process.env,PYTHONPATH:fileURLToPath(new URL("../services/veto_research/",import.meta.url))},encoding:'utf8',timeout:15000,maxBuffer:262144,
});
assert.equal(result.status,0,result.stderr||String(result.error));
const f=JSON.parse(result.stdout),symbol='BTCUSDT';
const micro=(input=f.micro,now=f.now)=>microstructureRows(input,symbol,now);
const reasoning=(input=f.reasoning)=>parseReasoning(input,symbol,f.book.evidence_id,f.end,f.book.known_at_ms,[1,-1,2],f.now);

test('Python depth replay and quote walk parse in TypeScript',()=>{
  const depth=micro().find(r=>r.source==='depth');
  assert.equal(depth.value,2);assert.equal(depth.liquidity.length,6);assert.equal(depth.bands.length,3);
  assert.ok(depth.liquidity.filter(r=>r.target===10000).every(r=>!r.complete&&r.average===null));
});
test('Python OI and funding deltas parse with correct units',()=>{
  const oi=micro().find(r=>r.source==='open_interest'),funding=micro().find(r=>r.source==='funding');
  assert.equal(oi.derivatives.changePct,25);assert.equal(funding.derivatives.change,3);assert.equal(funding.derivatives.unit,'bps');
});
test('Python cross-market pairs retain full window coverage',()=>{
  const cross=parseCrossMarket(f.cross,symbol,f.end,f.now);assert.equal(cross.status,'READY');assert.equal(cross.pairs.length,2);
  assert.ok(cross.pairs.every(p=>p.windows.length===2));
});
test('Python hypothesis and conclusion retain scope and abstention',()=>{
  const book=parseBook(f.book,symbol);assert.equal(book.high,110);assert.equal(book.low,90);
  const r=reasoning();assert.equal(r.conclusion,'DIRECTION_CONFLICT');assert.equal(r.context.length,2);
});
test('expired depth and forged nested evidence are rejected',()=>{
  assert.ok(!micro(f.micro,f.end+15001).some(r=>r.source==='depth'));
  const forged=structuredClone(f.micro);forged.facts.depth.liquidity.evidence_id='0'.repeat(64);
  assert.equal(micro(forged).find(r=>r.source==='depth').liquidity.length,0);
});
test('mismatched hypothesis scope and unsupported reasoning rejected',()=>{
  assert.equal(parseBook(f.book,'ETHUSDT'),null);
  assert.equal(reasoning({...f.reasoning,independent_directional_sources:3}),null);
});
