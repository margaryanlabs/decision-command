import test from "node:test";
import assert from "node:assert/strict";
import {browserLibraryRepair} from "../scripts/charts-browser-host-policy.mjs";
const host={platform:"linux",vercel:"1",osRelease:'ID="amzn"\nVERSION_ID="2023"\n',diagnostic:"error while loading shared libraries: libnspr4.so",uid:1000};
test("AL2023 Vercel missing library selects bounded noninteractive OS repair",()=>{
 const repair=browserLibraryRepair(host);
 assert.equal(repair.command,"sudo");
 assert.deepEqual(repair.args.slice(0,4),["-n","dnf","-y","install"]);
 assert.ok(repair.args.includes("nspr"));
 assert.ok(repair.args.includes("nss"));
 assert.equal(browserLibraryRepair({...host,uid:0}).command,"dnf");
});
test("no repair outside exact supported host or without a loader failure",()=>{
 for(const patch of [{platform:"darwin"},{vercel:undefined},{osRelease:'ID=ubuntu\nVERSION_ID=24.04'},{osRelease:'ID=amzn\nVERSION_ID=2'},{diagnostic:"browser assertion failed"},{diagnostic:"timeout"}])
  assert.equal(browserLibraryRepair({...host,...patch}),null);
});
