import {test} from "node:test";
import assert from "node:assert/strict";
import {route} from "./operator-preview-server.mjs";
test("only AI route and server gateway",()=>{
 for(const [m,p] of [["GET","/veto-ai?lang=ru"],["GET","/assets/app-a.js"],["POST","/api/veto-synapse"],["GET","/api/veto-synapse?access=1"]])assert.equal(route(m,p),"forward");
 for(const [m,p] of [["GET","/charts"],["GET","/helix"],["GET","/api/vc-billing/membership"],["GET","/assets/../api/a.js"],["GET","/assets/%2e%2e/x.js"],["POST","/veto-ai"],["GET","//veto-ai"]])assert.equal(route(m,p),"deny");
 assert.equal(route("GET","/"),"redirect");
});
