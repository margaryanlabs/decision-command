import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
import {verifyTelegram,sha256} from "../supabase/functions/veto-charts-telegram/verify.ts";

const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const enc=new TextEncoder();
const botToken="123456789:TEST_TEST_NOT_A_REAL_BOT_TOKEN";
async function sign(key,data){
  const imported=await crypto.subtle.importKey("raw",key,
    {name:"HMAC",hash:"SHA-256"},false,["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC",imported,enc.encode(data)));
}
function hex(buf){return [...buf].map(n=>n.toString(16).padStart(2,"0")).join("");}
async function telegramData(changes={}){
  const user=JSON.stringify({id:720034569,first_name:"VETO QA",username:"marketqa"});
  const params=new URLSearchParams({
    auth_date:String(Math.floor(Date.now()/1000)),query_id:"test-A",
    user,...changes,
  });
  const check=[...params.entries()].sort(([a],[b])=>a.localeCompare(b))
    .map(([k,v])=>k+"="+v).join("\n");
  const key=await sign(enc.encode("WebAppData"),botToken);
  params.set("hash",hex(await sign(key,check)));
  return params.toString();
}
test("valid Telegram HMAC-SHA256 grants ONLY verified signed identity",async()=>{
  const data=await telegramData();
  const result=await verifyTelegram(data,botToken);
  assert.equal(result.id,720034569);
  assert.equal(result.first_name,"VETO QA");
  assert.equal(result.username,"marketqa");
  // Official bot-token hash includes Telegram third-party signature if present.
  const withSignature=await verifyTelegram(await telegramData({signature:"signed-by-telegram"}),botToken);
  assert.equal(withSignature?.id,720034569);
  assert.ok(/^[a-f0-9]{64}$/.test(await sha256("opaque-test-token")));
});
test("tampered user ID and repeated keys are rejected",async()=>{
  const raw=await telegramData();
  assert.equal(await verifyTelegram(raw.replace("720034569","720034568"),botToken),null);
  assert.equal(await verifyTelegram(raw+"&user=rogue",botToken),null);
  assert.equal(await verifyTelegram(raw,"wrong_bot_token"),null);
});
test("expired, future-dated and missing user are rejected",async()=>{
  const date=Math.floor(Date.now()/1000);
  assert.equal(await verifyTelegram(await telegramData({auth_date:String(date-700)}),botToken),null);
  assert.equal(await verifyTelegram(await telegramData({auth_date:String(date+120)}),botToken),null);
  assert.equal(await verifyTelegram(await telegramData({user:"{}"}),botToken),null);
});
test("no signed browser claims or client privileged secrets",()=>{
  const server=read("supabase/functions/veto-charts-telegram/index.ts");
  const verify=read("supabase/functions/veto-charts-telegram/verify.ts");
  const client=read("src/lib/veto-charts-identity.ts");
  const page=read("src/components/charts/veto-charts-account.tsx");
  assert.match(server,/VETO_CHARTS_ALLOWED_ORIGIN/);
  assert.match(server,/TELEGRAM_BOT_TOKEN/);
  assert.match(server,/SUPABASE_SERVICE_ROLE_KEY/);
  assert.match(server,/AUTH_REQUIRED/);
  assert.match(server,/SESSION_EXPIRED/);
  assert.match(server,/request\.action==="logout"/);
  assert.match(server,/from\("vc_tg_sessions"\)\.delete\(\)\.eq\("token_hash",hashed\)/);
  assert.match(page,/body:JSON\.stringify\(\{action:"logout"\}\)/);
  assert.match(server,/hash/);
  assert.match(verify,/authDate>now\+30\|\|now-authDate>300/);
  assert.doesNotMatch(page,/initDataUnsafe/);
  assert.doesNotMatch(client,/service_role|SECRET_KEY|SUPABASE_SERVICE_ROLE_KEY/);
  assert.match(client,/VITE_VETO_CHARTS_SUPABASE_PUBLISHABLE_KEY/);
  assert.match(page,/shouldCreateUser:mode==="register"/);
  assert.match(page,/emailRedirectTo:new URL\("\/account",window\.location\.origin\)\.toString\(\)/);
  assert.match(page,/type:"email"/);
  assert.match(page,/vc_watchlist/);
  assert.match(page,/from\("vc_watchlist"\)\.insert\(/);
  assert.doesNotMatch(page,/from\("vc_watchlist"\)\.upsert\(/);
  assert.match(page,/vc_entitlements/);
  assert.match(page,/data-v73-account/);
  assert.match(page,/disabled=\{busy\|\|!client\|\|otpSeconds>0\|\|!normalizeVetoMemberEmail\(email\)\}/);
  assert.match(page,/disabled=\{busy\|\|!client\|\|!isValidVetoEmailOtp\(code\)\}/);
  assert.match(page,/readTelegramInitData/);
});
test("V73 mobile account and isolated public release are routed, without changing parent VETO Auth",()=>{
  const router=read("review/charts/main.tsx");
  const chart=read("src/components/charts/veto-charts-experience.tsx");
  const render=read("render.yaml");
  const email=read("docs/charts-v73/emails/confirm-otp.html");
  const css=read("src/components/charts/veto-charts-account.css");
  assert.match(router,/path:"\/account"/);
  assert.match(chart,/standaloneReview \? <Link className="v18-signin vc86-terminal-signup"/);
  assert.match(chart,/to=\{memberSignedIn\?"\/account":"\/register"\} data-v73-account-link/);
  assert.match(read("src/components/charts/veto-charts-legal-links.tsx"),/VITE_CHARTS_REVIEW/);
  assert.match(read("src/components/charts/veto-charts-account.tsx"),/<Link to="\/terms"/);
  assert.match(render,/VITE_VETO_CHARTS_SUPABASE_URL/);
  assert.match(render,/sb_publishable_/);
  assert.doesNotMatch(render,/VITE_SUPABASE_URL:/);
  assert.match(email,/\{\{ \.Token \}\}/);
  assert.match(email,/\{\{ \.ConfirmationURL \}\}/);
  assert.match(email,/#ff553d/i);
  assert.match(email,/veto-email-mark\.png/);
  assert.match(css,/@media\(max-width:450px\)/);
  assert.doesNotMatch(css,/\.v10-chart\s*\{/);
});

test("email branding keeps OTP-only auth and avoids localhost confirmation links",()=>{
  const email=read("docs/charts-v73/emails/confirm-otp.html");
  const account=read("src/components/charts/veto-charts-account.tsx");
  assert.match(email,/\{\{ \.Token \}\}/);
  assert.doesNotMatch(email,/\{\{ \.ConfirmationURL \}\}|localhost|promptence\.tech/);
  assert.match(email,/href="https:\/\/vetointelligence\.com\/account"/);
  assert.match(email,/veto-email-mark\.png/);
  assert.match(account,/emailRedirectTo:/);
  assert.match(account,/type:"email"/);
});
