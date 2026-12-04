import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");

test("V151 visual QA targets only isolated Charts QA or loopback and never production",()=>{
 const s=read("tests/veto-charts-v151-unified-browser.mjs");
 assert.match(s,/veto-charts-v151-ssr-qa\.onrender\.com/);
 assert.match(s,/assert\.equal\(origin\.protocol,"https:"/);
 assert.match(s,/origin\.hostname==="localhost"/);
 assert.match(s,/origin\.hostname==="127\.0\.0\.1"/);
 assert.match(s,/V151 browser QA must never target a production\/merchant origin/);
 assert.doesNotMatch(s,/vetointelligence\.com/);
});

test("browser matrix covers real consumer sections, desktop, phone, Fold and merchant OFF",()=>{
 const s=read("tests/veto-charts-v151-unified-browser.mjs");
 const pack=JSON.parse(read("package.json"));
 assert.match(pack.scripts["test:charts-v151-browser"],/veto-charts-v151-unified-browser\.mjs/);
 for(const route of ["/veto-charts/","/eye-lite/","/community/","/academy/","/pricing/","/billing/","/account/"])
  assert.ok(s.includes('"'+route+'"'),"Missing route "+route);
 assert.match(s,/widths=\[390,829,1440\]/);
 assert.match(s,/hasTouch:mobile/);
 assert.match(s,/reducedMotion:"reduce"/);
 assert.match(s,/Horizontal overflow/);
 assert.match(s,/pageerror/);
 assert.match(s,/page\.screenshot/);
 assert.match(s,/assert\.equal\(status\.ready,false/);
});

test("browser QA is guest-read-only and not silently inserted into the server build",()=>{
 const s=read("tests/veto-charts-v151-unified-browser.mjs");
 const pack=JSON.parse(read("package.json"));
 assert.doesNotMatch(s,/signInWithOtp|signUp|signInWithPassword|createUser|\.fill\(|\.click\(|POST|paper_control|nowpayments\/payment/);
 assert.doesNotMatch(pack.scripts["qa:charts-v151-ssr"],/test:charts-v151-browser/);
});
