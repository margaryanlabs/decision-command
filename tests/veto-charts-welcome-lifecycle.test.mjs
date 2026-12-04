import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
const read=(name)=>readFileSync(new URL("../"+name,import.meta.url),"utf8");
const sql=read("supabase/charts-migrations/20261112174105_vc_charts_founder_welcome_idempotent_delivery_log.sql");
const mail=read("src/lib/veto-charts-welcome.server.ts");
const route=read("src/routes/api.vc-communications.welcome.ts");
const account=read("src/components/charts/veto-charts-account.tsx");

test("founder welcome is opt-in operationally but is transactional once per owner",()=>{
 assert.match(mail,/chartsWelcomeMailConfigured/);
 assert.match(mail,/VETO_CHARTS_EMAIL_SENDING_ENABLED/);
 assert.match(mail,/VETO_CHARTS_REPLY_INBOX_VERIFIED/);
 assert.match(mail,/VETO_CHARTS_RESEND_API_KEY/);
 assert.match(mail,/senderAddress\(e\("VETO_CHARTS_EMAIL_FROM"\)\)/);
 assert.match(mail,/senderAddress\(e\("VETO_CHARTS_EMAIL_REPLY_TO"\)\)/);
 assert.match(mail,/Idempotency-Key/);
});
test("mail sender requires verified Charts identity not browser-supplied user ID",()=>{
 assert.match(mail,/verifyChartsOwner\(request\)/);
 assert.match(mail,/user\.email/);
 assert.match(mail,/user\.createdAt/);
 assert.doesNotMatch(mail,/request\.json\(\)/);
 assert.match(mail,/vc_claim_founder_welcome/);
 assert.match(mail,/client\.from\("vc_profiles"\)/);
});
test("once-only claim in the isolated Charts database is guarded by RLS",()=>{
 assert.match(sql,/primary key \(user_id,kind\)/);
 assert.match(sql,/on conflict do nothing/);
 assert.match(sql,/vc_claim_founder_welcome/);
 assert.match(sql,/alter table public\.vc_mail_deliveries enable row level security/);
 assert.match(sql,/revoke all on table public\.vc_mail_deliveries from public,anon,authenticated/);
 assert.match(sql,/grant execute on function public\.vc_claim_founder_welcome\(uuid\) to service_role/);
});
test("new member welcome request originates only after verified session",()=>{
 assert.match(account,/member\.user\.email_confirmed_at/);
 assert.match(account,/data\.session\?\.user\.id!==member\.user\.id/);
 assert.match(account,/api\/vc-communications\/welcome/);
 assert.match(route,/permittedBillingWrite\(request\)/);
 assert.match(route,/sendChartsWelcomeFromVerifiedSession\(request\)/);
});
test("uncertain Resend delivery is never blindly retried or double-sent",()=>{
 assert.match(mail,/let result:"sent"\|"uncertain"="uncertain"/);
 assert.match(mail,/ALREADY_CLAIMED/);
 assert.match(mail,/status:result/);
 assert.doesNotMatch(mail,/while\s*\(/);
});
