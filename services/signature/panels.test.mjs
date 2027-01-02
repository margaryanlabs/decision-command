import {test} from "node:test";
import assert from "node:assert/strict";
import {embedPanel} from "./panels.mjs";
const sample='<head><script defer src="/assets/panels/system.js"></script><link rel="stylesheet" href="/assets/panels/signature.css"></head><body><script src="/assets/panels/lucide.js"></script></body>';
test("opaque panel loads styles, font and JS without session cookies",async()=>{
  const result=await embedPanel(sample,async path=>new Response(path.endsWith(".css")
    ? "src:url('/assets/genesis/manrope-latin.woff2')" : path.split("/").pop()));
  assert.ok(!result.includes("/assets/"));
  assert.ok(result.includes("data:font/woff2;base64,"));
  assert.ok(result.indexOf("lucide.js")<result.indexOf("system.js"));
});
test("only fixed assets may be embedded and failures stop rendering",async()=>{
  await assert.rejects(embedPanel(sample.replace("lucide.js","external.js"),()=>assert.fail()));
  await assert.rejects(embedPanel(sample,async()=>new Response(null,{status:503})));
  await assert.rejects(embedPanel(sample,async()=>new Response("</script>")));
});
