import test from "node:test";
import assert from "node:assert/strict";
import {readGenesisClose,genesisCaseHref,genesisMembershipStatus,GENESIS_CREDIT_TARGETS,GENESIS_MEMBERSHIP_TIERS,GENESIS_PRICE_TARGETS,GENESIS_HELIX_TARGET_MONTHLY_USD} from "../src/domain/veto-genesis-public-continuity.ts";
test("public replay cutoff accepts only exact three states",()=>{
 for(const n of [0,1,2]){assert.equal(readGenesisClose(n),n);assert.equal(readGenesisClose(String(n)),n);}
 for(const x of [null,undefined,false,true,3,-1,"02","2&token=x",["2"],{}])assert.equal(readGenesisClose(x),undefined);
});
test("public share includes only cutoff and locale",()=>{
 assert.equal(genesisCaseHref(2,true),"/?case=2&lang=ru#capabilities");
 assert.equal(genesisCaseHref(0,false),"/?case=0&lang=en#capabilities");
});
test("membership does not treat merchant status as entitlement",()=>{
 assert.equal(genesisMembershipStatus("FREE",null),"PUBLIC");
 assert.equal(genesisMembershipStatus("PLUS",null),"UNCONFIRMED");
 assert.equal(genesisMembershipStatus("PLUS",["HELIX"]),"CLOSED");
 assert.equal(genesisMembershipStatus("PRO",["PRO"]),"CHECKOUT_REPORTED");
 assert.equal(genesisMembershipStatus("RESEARCH",["RESEARCH"]),"CLOSED");
 assert.deepEqual(GENESIS_MEMBERSHIP_TIERS.map(t=>GENESIS_CREDIT_TARGETS[t]),[50,3000,9000,35000]);
});

test("approved pricing targets remain distinct from runtime availability",()=>{
 assert.deepEqual(GENESIS_PRICE_TARGETS,{FREE:0,PLUS:19,PRO:49,RESEARCH:149});
 assert.equal(GENESIS_HELIX_TARGET_MONTHLY_USD,499);
 assert.equal(genesisMembershipStatus("RESEARCH",["RESEARCH","HELIX"]),"CLOSED");
 assert.equal(genesisMembershipStatus("PLUS",null),"UNCONFIRMED");
 assert.equal(Object.isFrozen(GENESIS_PRICE_TARGETS),true);
});
