import test from "node:test";
import assert from "node:assert/strict";
import {projectCurrentEnergy} from "../src/domain/veto-financial-energy-research.ts";
import {v3RightsAdmission} from "../src/domain/veto-ai-v3-data-rights.ts";
const now=Date.parse("2026-12-02T12:00:00Z"),hash="a".repeat(64),instrument={symbol:"WTI",kind:"commodity_reference",id:"commodity_reference:WTI",venue:"",currency:null,baseCurrency:null,timezone:null,mic:null};
const csv="observation_date,DCOILWTICO\n2026-11-30,70\n2026-12-01,71";
test("energy bridge reuses current official spot parser and never invents futures or fundamentals",()=>{
 const p=projectCurrentEnergy(instrument,csv,now,hash,now);
 assert.equal(p.spot.spot,71);assert.equal(p.spot.date,"2026-12-01");assert.equal(p.spot.unit,"USD/barrel");assert.equal(p.receiptId,hash);assert.equal(p.archiveState,"NOT_PERSISTED");assert.equal(p.futuresCurve,null);assert.equal(p.fundamentals.state,"UNAVAILABLE");assert.equal(p.authorizesTrade,false);
});
test("identity, source header, timestamp and stale capture fail closed",()=>{
 for(const [i,s,c,h,n] of [[{...instrument,symbol:"BRENT"},csv,now,hash,now],[instrument,csv.replace("DCOILWTICO","DCOILBRENTEU"),now,hash,now],[instrument,csv,now+1,hash,now],[instrument,csv,now-900001,hash,now],[instrument,csv,now,"bad",now],[instrument,csv.replace("2026-12-01","2027-01-01"),now,hash,now]])assert.equal(projectCurrentEnergy(i,s,c,h,n),null);
});
test("energy rights are separate, explicitly approved, scoped and expiring",()=>{
 const review={version:"v3-rights-review-v1",scope:"EIA_FRED_SPOT",purpose:"OPERATOR_CURRENT_RESEARCH",reviewId:"energy-review",expiresMs:now+86400000};
 const env={VETO_AI_V3_ENERGY_CONTEXT_ENABLED:"true",VETO_AI_V3_ENERGY_METADATA_APPROVED:"true",VETO_AI_V3_ENERGY_RIGHTS_REVIEW:JSON.stringify(review)};
 assert.equal(v3RightsAdmission("EIA_FRED_SPOT",{},now).allowed,false);assert.equal(v3RightsAdmission("EIA_FRED_SPOT",env,now).allowed,true);assert.equal(v3RightsAdmission("SEC_NUMERIC_FACTS",env,now).allowed,false);assert.equal(v3RightsAdmission("EIA_FRED_SPOT",env,review.expiresMs).allowed,false);assert.equal(v3RightsAdmission("EIA_FRED_SPOT",{...env,VETO_AI_V3_ENERGY_RIGHTS_REVIEW:JSON.stringify({...review,scope:"SEC_NUMERIC_FACTS"})},now).allowed,false);
});
