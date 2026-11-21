import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=(path)=>readFileSync(new URL("../"+path,import.meta.url),"utf8");

test("Charts OTP registration retains same-origin redirect and server-backed identity",()=>{
 const source=read("src/components/charts/veto-charts-account.tsx");
 assert.match(source,/shouldCreateUser:!existingUserOnly&&mode==="register"/);
 assert.match(source,/emailRedirectTo:new URL\(safeAuthReturn\(window\.location\.pathname,window\.location\.search\),window\.location\.origin\)\.toString\(\)/);
 assert.match(source,/email:emailValue,options:/);
 assert.match(source,/token:code\.trim\(\),type:"email"/);
 assert.match(source,/const verified=await client\.auth\.getUser\(\)\.catch\(\(\)=>null\)/);
 assert.match(source,/isCurrentChartsMember\(generation,authGenerationRef\.current,/);
 assert.match(source,/plan:"FREE",activeUntil:null,helix:false/);
 assert.match(source,/checkConfirmedEmail/);
 assert.match(source,/setCodeSent\(false\);setCode\(""\)/);
});

test("single canonical Charts auth template offers both link and code for Confirm sign up and Magic Link",()=>{
 const html=read("supabase/templates/charts-access.html");
 assert.match(html,/\{\{ \.ConfirmationURL \}\}/);
 assert.match(html,/\{\{ \.Token \}\}/);
 assert.match(html,/#681a2b/i);
 assert.match(html,/Confirm email/);
 assert.doesNotMatch(html,/localhost|veto-charts-v109-paper-rc/);
});
