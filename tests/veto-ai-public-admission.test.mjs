import test from "node:test";
import assert from "node:assert/strict";
import {parseSynapseEnvelope,publicDialogueAdmission} from "../src/domain/veto-synapse-request.ts";
const id="11111111-1111-4111-8111-111111111111",q={symbol:"BTCUSDT",locale:"ru",question:"Проверь рынок"};
const saved={...q,conversation_id:id,request_id:id,consent_to_store:true};
const admit=(action,payload)=>{const e=parseSynapseEnvelope({action,payload});return e?publicDialogueAdmission(e):"INVALID_REQUEST"};
test("valid public calls retain existing contract",()=>{
 for(const [a,p] of [["contextual_ask",{...q,external_planner:false}],["dialogue_list",{}],["dialogue_read",{conversation_id:id}],["dialogue_delete",{conversation_id:id}],["dialogue_ask",saved],["dialogue_ask",{...saved,include_previous:false}]])assert.equal(admit(a,p),"ALLOW");
});
test("private scope and malformed consent cannot cross public boundary",()=>{
 for(const [a,p] of [["dialogue_ask",{...saved,consent_to_store:1}],["dialogue_ask",{...saved,consent_to_store:false}],["dialogue_ask",{...saved,consent_to_store:"true"}],["dialogue_ask",{...saved,include_previous:0}],["dialogue_ask",{...saved,actor:id}],["dialogue_ask",{...saved,reply:{}}],["dialogue_ask",{...saved,request_id:"bad"}],["dialogue_list",{actor:id}],["dialogue_read",{conversation_id:id,actor:id}],["dialogue_delete",{conversation_id:123}],["contextual_ask",{...q,external_planner:true}],["contextual_ask",q],["contextual_ask",{...q,external_planner:false,question:" ".repeat(5)}],["contextual_ask",{...q,external_planner:false,question:"x".repeat(1601)}],["contextual_ask",{...q,external_planner:false,symbol:"DOGEUSDT"}],["contextual_ask",{...q,external_planner:false,locale:"fr"}]])assert.equal(admit(a,p),"INVALID_REQUEST");
 for(const a of ["ask","queue","council","council_history","sentinel_create","sentinel_cancel","chart_intelligence","microstructure_refresh"])assert.equal(admit(a,{}),"OPERATOR_REQUIRED");
});
