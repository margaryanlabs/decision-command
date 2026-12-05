import assert from "node:assert/strict";
import test from "node:test";
import {readChartsMembershipView as read,UHI_PACK_PREVIEW} from "../src/domain/veto-uhi-membership.ts";
const now=Date.parse("2026-12-03T12:00:00Z");
const member={tier:"PRO",cycle:"monthly",status:"active",activeFrom:"2026-12-01T00:00:00Z",activeUntil:"2027-01-01T00:00:00Z",cancelAtPeriodEnd:false};
const body={ok:true,ready:true,tier:"PRO",active:true,membership:member,orders:[{payAddress:"private"}]};
test("confirmed membership is projected without order details or AI grants",()=>{
 assert.deepEqual(read(body,now),{tier:"PRO",active:true,activeUntil:member.activeUntil,cycle:"monthly",cancelAtPeriodEnd:false});
});
test("unknown is distinct from confirmed FREE",()=>{
 assert.equal(read({ok:true,ready:false},now),null);
 assert.deepEqual(read({ok:true,ready:true,tier:"FREE",active:false,membership:null},now),{tier:"FREE",active:false,activeUntil:null,cycle:null,cancelAtPeriodEnd:false});
 assert.equal(read({...body,tier:"FREE"},now),null);
});
test("reject stale, future, mismatched or contradictory membership",()=>{
 for(const m of [{...member,activeUntil:"2026-12-03T00:00:00Z"},{...member,activeFrom:"2026-12-04T00:00:00Z"},{...member,tier:"PLUS"},{...member,status:"revoked"},{...member,cancelAtPeriodEnd:true},{...member,cycle:"unknown"}])assert.equal(read({...body,membership:m},now),null);
});
test("cancel at period end retains current access",()=>{
 assert.equal(read({...body,membership:{...member,status:"cancel_at_period_end",cancelAtPeriodEnd:true}},now)?.active,true);
});
test("legacy, Stars and HELIX remain Charts-only labels",()=>{
 assert.equal(read({...body,membership:{...member,cycle:"legacy",status:"legacy"}},now)?.cycle,"legacy");
 assert.equal(read({...body,membership:{...member,cycle:"stars"}},now)?.cycle,"stars");
 assert.equal(read({...body,tier:"HELIX",membership:{...member,tier:"HELIX"}},now)?.tier,"HELIX");
});
test("proposed pack values are integer cents, not checkout grants",()=>{
 assert.deepEqual(UHI_PACK_PREVIEW,[[1000,399],[5000,1500],[10000,2900],[25000,6900]]);
});
