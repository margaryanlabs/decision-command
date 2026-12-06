import {test} from 'node:test';
import assert from 'node:assert/strict';
import {documentWorkspaceRows} from './document-workspace.mjs';
const rows=[{metric:'REVENUE',period_end:'2025-12-31',value_decimal:'100.00000001',unit:'USD',source_row:2},{metric:'NET_INCOME',period_end:'2024-12-31',value_decimal:'-3.00',unit:'USD',source_row:3},{metric:'REVENUE',period_end:'2024-12-31',value_decimal:'98',unit:'USD',source_row:4}];
const input={state:'csv-inspected',source:'USER_SUPPLIED',verification:'UNVERIFIED_CONTENT',instrument:null,observations:rows};
test('local inspection keeps exact decimal strings, row identity and source order',()=>{
 const r=documentWorkspaceRows(input);assert.equal(r.total,3);assert.deepEqual(r.rows,rows);assert.equal(r.rows[0].value_decimal,'100.00000001');assert.deepEqual(r.periods,['2025-12-31','2024-12-31']);
});
test('metric and period filters preserve original row number',()=>{
 const r=documentWorkspaceRows(input,{metric:'REVENUE',period:'2024-12-31'});assert.deepEqual(r.rows,[rows[2]]);assert.equal(r.total,3);assert.equal(documentWorkspaceRows(input,{metric:'absent'}).selectedMetric,'all');assert.equal(documentWorkspaceRows(input,{period:'absent'}).selectedPeriod,'all');
 assert.deepEqual(documentWorkspaceRows(input,{metric:'NET_INCOME',period:'2025-12-31'}).rows,[]);
});
test('non-CSV or promoted claims do not enter the local document table',()=>{
 for(const patch of [{state:'selected'},{source:'SEC_EDGAR'},{verification:'VERIFIED'},{instrument:'AAPL'},{observations:null},{observations:Array(129).fill(rows[0])}])assert.equal(documentWorkspaceRows({...input,...patch}),null);
});
