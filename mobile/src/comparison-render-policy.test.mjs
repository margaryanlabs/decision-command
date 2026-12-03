import {test} from 'node:test';
import assert from 'node:assert/strict';
import {comparisonMiniDemand,comparisonEvidenceDemand} from './comparison-render-policy.ts';
test('optional mini geometry is computed only for the opened active research pane',()=>{
 for(const active of [false,true])for(const selected of [false,true])for(const open of [false,true]){
  assert.equal(comparisonMiniDemand(true,active,selected,open),active&&selected&&open);
  assert.equal(comparisonMiniDemand(false,active,selected,open),active);
 }
});
test('active evidence overlays survive selection changes without hidden-pane analysis',()=>{
 for(const active of [false,true])for(const selected of [false,true])for(const overlay of [false,true]){
  assert.equal(comparisonEvidenceDemand(true,active,selected,overlay),active&&(selected||overlay));
  assert.equal(comparisonEvidenceDemand(false,active,selected,overlay),active);
 }
});
