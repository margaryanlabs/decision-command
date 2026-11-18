import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {test} from "node:test";
const native=readFileSync(new URL("../src/components/charts/veto-charts-experience.tsx",import.meta.url),"utf8");
const paper=readFileSync(new URL("../src/components/charts/veto-auto-paper-live.tsx",import.meta.url),"utf8");
const worker=readFileSync(new URL("../supabase/functions/veto-chart-paper-worker/index.ts",import.meta.url),"utf8");
const sql=readFileSync(new URL("../supabase/migrations/20261108174000_veto_chart_forward_paper_agents.sql",import.meta.url),"utf8");
const schedule=readFileSync(new URL("../supabase/migrations/20261108175500_veto_chart_forward_paper_scheduler.sql",import.meta.url),"utf8");

test("Chart Auto Trade loads forward server bot, never its old backdated replay",()=>{
 assert.match(native,/import\("\.\/veto-auto-paper-live"\)/);
 assert.match(native,/VetoAutoPaperLive/);
 assert.doesNotMatch(native,/import\("\.\/veto-autotrade-experience"\)/);
 assert.match(paper,/rpc\("veto_chart_paper_observer"\)/);
 assert.match(paper,/rpc\("veto_chart_paper_dashboard"\)/);
 assert.match(paper,/rpc\("veto_chart_paper_control"/);
 assert.match(paper,/getUser\(\)/);
 assert.match(paper,/SIGN_IN_REQUIRED|account sign-in|Вход в Paper-аккаунт/);
});
test("paper fills are prospective with authenticated owner-scoped runs and explicit fees",()=>{
 assert.match(sql,/owner_user_id uuid references auth\.users/);
 assert.match(sql,/alter table public\.veto_chart_paper_agents enable row level security/);
 assert.match(sql,/revoke all on public\.veto_chart_paper_agents,public\.veto_chart_paper_ticks/);
 assert.match(sql,/if p_at<r\.created_at then/);
 assert.match(sql,/if r\.last_slot is not null and slot<=r\.last_slot/);
 assert.match(sql,/p_at<v_now-interval '40 seconds'/);
 assert.match(sql,/modeled_price/);
 assert.match(sql,/fee_usd/);
 assert.match(sql,/v_fee:=v_notional\*\.0007/);
 assert.match(sql,/p_price\*\(1\+\.0002\)/);
 assert.match(sql,/p_price\*\(1-\.0002\)/);
 assert.match(sql,/where id=p_run_id and owner_user_id=u/);
 assert.match(sql,/v_status:='RISK_HALTED'/);
 assert.doesNotMatch(sql,/(insert into|update|delete from)\s+veto\.paper_lab_(fills|runs)/i);
});
test("worker authenticates scheduler and never writes exchange orders or historical fills",()=>{
 assert.match(worker,/veto_chart_paper_scheduler_ok/);
 assert.match(worker,/x-veto-paper-scheduler/);
 // The forward worker now consumes observed L2 books independently of candle bars.
 // Preserve proof of the verified public evidence path, never historical fills.
 assert.match(worker,/async function getL2\(symbol:string\)/);
 assert.match(worker,/type:"l2Book",coin:symbol/);
 assert.match(worker,/bid>=ask/);
 assert.match(worker,/now-observedAt>20000/);
 assert.match(worker,/candleSnapshot/);
 assert.match(worker,/end > now - 1500/);
 assert.match(worker,/veto_chart_paper_worker_record/);
 assert.doesNotMatch(worker,/placeOrder|exchangeOrder|signTransaction|sendTransaction|orderApi/);
 assert.match(schedule,/vault\.decrypted_secrets/);
 assert.match(schedule,/cron\.schedule/);
 assert.match(schedule,/veto-chart-paper-worker/);
});
test("paper UI reports stale state honestly and never animates fake ledger entries",()=>{
 assert.match(paper,/WAITING FOR SERVER/);
 assert.match(paper,/No recorded Paper fills yet/);
 assert.match(paper,/run\.fills\.map/);
 assert.match(paper,/run\?\.ticks\.slice/);
 // Verified server valuation distinguishes historical equity, risk-halted open
 // positions and genuinely fresh Paper marks rather than guessing by UI clock.
 assert.match(paper,/assessVetoPaperValuation\(run,valuationNow\)/);
 assert.match(paper,/const alive=valuation\.isCurrent&&!readUnavailable/);
 assert.match(paper,/data-paper-valuation=\{displayValuationState\}/);
 assert.match(paper,/data-v175-valuation-state=\{displayValuationState\}/);
 assert.match(paper,/valuation\.hasRecordedMark/);
});


test("network failures cannot be presented as a verified live Paper heartbeat",()=>{
 assert.match(paper,/const \[readUnavailable,setReadUnavailable\]=useState\(false\)/);
 assert.match(paper,/setReadUnavailable\(false\)/);
 assert.match(paper,/setReadUnavailable\(true\)/);
 assert.match(paper,/const alive=valuation\.isCurrent&&!readUnavailable/);
 assert.match(paper,/readUnavailable&&valuation\.isCurrent\?/);
 assert.match(paper,/"UNVERIFIED_SNAPSHOT":valuation\.state/);
 assert.match(paper,/data-paper-valuation=\{displayValuationState\}/);
 assert.match(paper,/data-v175-valuation-state=\{displayValuationState\}/);
 assert.match(paper,/run&&\(!valuation\.isCurrent\|\|readUnavailable\)/);
 assert.match(paper,/readUnavailable\?"SERVER NOT VERIFIED"/);
 assert.match(paper,/if\(readUnavailable\|\|controlNeedsReviewRef\.current\)\{\s*setError\(ru\?/);
 assert.match(paper,/no command was sent/);
 assert.match(paper,/disabled=\{busy\|\|readUnavailable\|\|!\["RUNNING","PAUSED"\]\.includes\(run\.status\)\}/);
 assert.match(paper,/disabled=\{!validAmount\|\|busy\|\|\(Boolean\(owner\)&&readUnavailable\)\}/);
 assert.match(paper,/readUnavailable\?"UNVERIFIED"/);
 assert.match(paper,/alive\?"SERVER HEARTBEAT"/);
 // A failed START/PAUSE command never masquerades as a server-read error.
 assert.match(paper,/setError\(e instanceof Error&&e\.message==="PAPER_READ_TIMED_OUT"/);
 assert.match(paper,/:formatV180PaperControlError\(e instanceof Error\?e\.message:e,ru\?"ru":"en"\)\)/);
 assert.match(paper,/setReadUnavailable\(false\);\s*setError\(""\);/);
});
