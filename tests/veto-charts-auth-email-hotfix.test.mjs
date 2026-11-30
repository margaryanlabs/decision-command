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
 assert.match(source,/plan:"FREE",membershipVerified:false,activeUntil:null,helix:false/);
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


test("Google OAuth uses real Supabase redirect with premium branded access control",()=>{
 const page=read("src/components/charts/veto-charts-account.tsx");
 const guard=read("src/domain/veto-charts-oauth-guard.ts");
 const css=read("src/components/charts/veto-charts-v92-access.css");
 assert.match(page,/client\.auth\.signInWithOAuth\(\{/);
 assert.match(page,/provider, options:\{redirectTo\}/);
 assert.match(page,/VITE_VETO_CHARTS_GOOGLE_OAUTH_READY/);
 assert.match(page,/chartsOAuthEnabled\("google",oauthConfig\)/);
 assert.match(page,/data-charts-oauth="google"/);
 assert.match(page,/aria-busy=\{oauthBusy\}/);
 const labels=read("src/lib/veto-account-auth-copy.ts");
 assert.match(page,/auth\.google/);
 assert.match(labels,/Continue with Google/);
 assert.match(page,/auth\.googleHint/);
 assert.match(labels,/Без пароля и кода из письма/);
 assert.match(page,/fill="#4285F4"/);
 assert.match(page,/fill="#34A853"/);
 assert.match(page,/fill="#FBBC05"/);
 assert.match(page,/fill="#EA4335"/);
 assert.match(guard,/return url\.origin\+"\/account"/);
 assert.match(guard,/input\.existingUserOnly/);
 assert.match(css,/\.vc-oauth-google:focus-visible/);
 assert.match(css,/#681a2b/i);
 assert.match(css,/prefers-reduced-motion/);
});
