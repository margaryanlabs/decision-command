import test from "node:test";
import assert from "node:assert/strict";
import { handleVetoPublicMcpRpc, VETO_PUBLIC_TOOLS } from "../src/domain/veto-public-mcp.ts";
const loader=async target=>target==="wire"?{
  schemaVersion:1,generatedAt:"2026-10-11T11:54:11Z",
  entries:[{id:"x",asOf:"2026-10-11T11:54:11Z",topic:"DATA",status:"OBSERVED_SNAPSHOT",titleRu:"Срез",titleEn:"Snapshot",bodyRu:"Только исторический",bodyEn:"Historical only",sourceLabel:"VETO",sourcePath:"/data",token:"SECRET_NOT_ALLOWED"}]
}:{schemaVersion:1,capturedAt:"2026-10-11T11:24:00Z",rows:[{component_id:"clickhouse",implementation_state:"LIVE",truth:"100 active rows",updated_at:"2026-10-11T11:24:00Z",privateKey:"HIDDEN"}]};
const rpc=(method,params={},id=1)=>({jsonrpc:"2.0",id,method,params});

test("initialize and tool catalog are read-only and have no trading commands",async()=>{
 const init=await handleVetoPublicMcpRpc(rpc("initialize"),loader);
 assert.equal(init.result.serverInfo.name,"veto-public-intelligence");
 const list=await handleVetoPublicMcpRpc(rpc("tools/list"),loader);
 assert.equal(list.result.tools.length,2);
 assert.ok(VETO_PUBLIC_TOOLS.every(t=>t.annotations.readOnlyHint===true));
 assert.doesNotMatch(JSON.stringify(list),/place_order|trade_execution|private_wallet/i);
});
test("wire returns historical editorial content without untrusted extra fields",async()=>{
 const response=await handleVetoPublicMcpRpc(rpc("tools/call",{name:"veto_public_briefings",arguments:{limit:1}}),loader);
 const packet=JSON.parse(response.result.content[0].text);
 assert.equal(packet.isLive,false);
 assert.equal(packet.entries.length,1);
 assert.doesNotMatch(JSON.stringify(packet),/SECRET_NOT_ALLOWED/);
});
test("snapshot remains explicitly historical and omits private keys",async()=>{
 const response=await handleVetoPublicMcpRpc(rpc("tools/call",{name:"veto_historical_data_archive"}),loader);
 const packet=JSON.parse(response.result.content[0].text);
 assert.equal(packet.isLive,false);assert.equal(packet.provesTradingReturns,false);
 assert.doesNotMatch(JSON.stringify(packet),/HIDDEN/);
});
test("invalid calls are denied, notifications are not given an ID",async()=>{
 assert.equal(await handleVetoPublicMcpRpc({jsonrpc:"2.0",method:"notifications/initialized"},loader),null);
 const fail=await handleVetoPublicMcpRpc(rpc("tools/call",{name:"veto_trade"}),loader);
 assert.equal(fail.error.code,-32602);
 const param=await handleVetoPublicMcpRpc(rpc("tools/call",{name:"veto_public_briefings",arguments:{limit:100}}),loader);
 assert.equal(param.error.code,-32602);
});
