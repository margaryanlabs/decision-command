import test from "node:test";
import assert from "node:assert/strict";
import {parseRiskPreferences,riskPreferencesFromFields,decodeRiskPreferenceSnapshot,riskPreferenceWrite} from "../src/domain/veto-pcc-risk-preferences.ts";
const owner="11111111-1111-4111-8111-111111111111",rev="22222222-2222-4222-8222-222222222222";
const limits={positionLimitPct:1,dailyLimitPct:3,drawdownLimitPct:10,concentrationLimitPct:50,grossLimitMultiple:2};
test("exact five bounded preferences, no capital or authority",()=>{
 assert.deepEqual(parseRiskPreferences(limits),limits);
 for(const x of [{...limits,equity:1000},{...limits,positionLimitPct:0},{...limits,grossLimitMultiple:126},{...limits,dailyLimitPct:"3"},{...limits,drawdownLimitPct:NaN}])assert.equal(parseRiskPreferences(x),null);
});
test("explicit projection never saves scenario fields",()=>{
 const fields={...Object.fromEntries(Object.entries(limits).map(([k,v])=>[k,String(v)])),equity:"5000",entry:"100"};
 assert.deepEqual(riskPreferencesFromFields(fields),limits);
 assert.equal(riskPreferencesFromFields({...fields,positionLimitPct:""}),null);
});
test("snapshot is bound to the exact owner and revision",()=>{
 const row=riskPreferenceWrite(limits,owner,rev);
 assert.deepEqual(decodeRiskPreferenceSnapshot(row,owner),{revision:rev,limits});
 assert.equal(decodeRiskPreferenceSnapshot(row,rev),null);
 assert.equal(decodeRiskPreferenceSnapshot({...row,revision:"bad"},owner),null);
 assert.equal(riskPreferenceWrite({...limits,authorizesTrade:true},owner,rev),null);
});
