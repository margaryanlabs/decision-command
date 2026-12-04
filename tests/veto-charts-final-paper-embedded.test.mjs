import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {stripTypeScriptTypes} from "node:module";
import {dirname,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {withPaperReadDeadline} from "../src/domain/veto-charts-paper-read-deadline.ts";
import {confirmPaperVirtualControl} from "../src/domain/veto-charts-paper-control-confirmation.ts";
import {parseVerifiedPrivatePaperPulse} from "../src/domain/veto-charts-v129-paper-dock.ts";

const root=resolve(dirname(fileURLToPath(import.meta.url)),"..");
const source=(path)=>readFileSync(resolve(root,path),"utf8");
const css=source("src/components/charts/veto-auto-paper-live.css");
const base=source("src/components/charts/veto-autotrade.css");
const mobile=source("src/components/charts/veto-auto-paper-v194-mobile-ledger.css");
const selectorBlock=(selector)=>{
 const index=css.indexOf(selector+"{");
 assert.ok(index>=0,"Missing scoped selector: "+selector);
 return css.slice(index+selector.length+1,css.indexOf("}",index));
};

test("account embeds the existing server Paper Bot, not another trading engine",()=>{
 const account=source("src/components/charts/veto-charts-account.tsx");
 const paper=source("src/components/charts/veto-auto-paper-live.tsx");
 assert.match(account,/<VetoAutoPaperLive\b[^>]*\bembedded\b/);
 assert.match(paper,/embedded\?"v74-at-overlay v75-embedded":"v74-at-overlay"/);
 assert.match(paper,/import "\.\/veto-auto-paper-live\.css"/);
 assert.match(paper,/import "\.\/veto-auto-paper-v194-mobile-ledger\.css"/);
});

test("embedded Paper is in account document flow and is not the fixed viewport modal",()=>{
 const rootRule=selectorBlock(".vc73-auth.vc111-auth .v74-at-overlay.v75-embedded");
 assert.match(rootRule,/position:relative/);
 assert.match(rootRule,/inset:auto/);
 assert.match(rootRule,/width:100%;max-width:100%;min-width:0/);
 assert.doesNotMatch(rootRule,/position:fixed/);
 const panelRule=selectorBlock(".vc73-auth.vc111-auth .v75-embedded>.v74-at-panel");
 assert.match(panelRule,/height:auto;max-height:none/);
 assert.match(panelRule,/margin:0;overflow:visible/);
 const scrollRule=selectorBlock(".vc73-auth.vc111-auth .v75-embedded .v74-at-scroll");
 assert.match(scrollRule,/overflow:visible/);
 // The standalone chart terminal still uses its original accessible modal.
 assert.match(base,/\.v74-at-overlay\s*\{\s*position:fixed/);
 assert.match(base,/\.v74-at-scroll\s*\{[^}]*overflow-y:auto/);
});

test("account Paper constrains wide content without discarding server ledger cells",()=>{
 const runs=selectorBlock(".vc73-auth.vc111-auth .v75-embedded .v75-select-run");
 assert.match(runs,/max-width:100%;overflow-x:auto/);
 const table=selectorBlock(".vc73-auth.vc111-auth .v75-embedded .v75-scroll-x");
 assert.match(table,/max-width:100%;min-width:0/);
 assert.match(mobile,/@media \(max-width:660px\)/);
 assert.match(mobile,/content:attr\(data-label\)/);
 assert.match(mobile,/\.v75-scroll-x tbody\s*\{\s*display:grid/);
 assert.match(css,/@media\(max-width:360px\)/);
 assert.match(css,/\.v75-embedded \.v75-engine-metrics,\s*\n\s*\.vc73-auth\.vc111-auth \.v75-embedded \.v75-stat-grid/);
});

test("Paper does not claim structured confidence from free-text server reason",()=>{
 const paper=source("src/components/charts/veto-auto-paper-live.tsx");
 assert.doesNotMatch(paper,/const evidenceQuality=Number\(/);
 assert.doesNotMatch(paper,/const evidenceConfidence=Number\(/);
 assert.doesNotMatch(paper,/evidenceQuality\+"\/100"/);
 assert.doesNotMatch(paper,/evidenceConfidence\+"\/100"/);
 assert.match(paper,/Нет структурированного доказательства/);
 assert.match(paper,/Недостаточно данных/);
 assert.match(paper,/No verified scoring method/);
 assert.match(paper,/run\?\.last_reason/);
});

test("Paper settings and auth close controls meet mobile 44px minimum",()=>{
 const rule=selectorBlock(".v75-drawer-header button,.v75-login .close");
 assert.match(rule,/width:44px;height:44px/);
 assert.match(rule,/min-width:44px;min-height:44px/);
});

test("Paper discloses unknown venue and separate 5m visualization instead of invented execution provenance",()=>{
 const paper=source("src/components/charts/veto-auto-paper-live.tsx");
 assert.match(paper,/fetchCandles\(asset,"5m"/);
 assert.match(paper,/data-veto-paper-market-identity/);
 assert.match(paper,/Spot или perpetual не подтверждены/);
 assert.match(paper,/Independent 5m candles/);
 assert.match(paper,/Виртуальный Paper · без биржевых ордеров/);
 assert.match(css,/\.veto-final-paper-market-identity\{/);
 assert.match(css,/@media\(max-width:900px\)\{\.veto-final-paper-market-identity\{grid-template-columns:minmax\(0,1fr\)/);
});

test("Paper modal traps keyboard focus within the active dialog and restores trigger",()=>{
 const paper=source("src/components/charts/veto-auto-paper-live.tsx");
 assert.match(paper,/paperPanelRef=useRef<HTMLElement\|null>/);
 assert.match(paper,/settingsDialogRef=useRef<HTMLElement\|null>/);
 assert.match(paper,/authDialogRef=useRef<HTMLElement\|null>/);
 assert.match(paper,/event\.key!=="Tab"/);
 assert.match(paper,/event\.shiftKey/);
 assert.match(paper,/last\.focus\(\)/);
 assert.match(paper,/first\.focus\(\)/);
 assert.match(paper,/document\.addEventListener\("keydown",trap\)/);
 assert.match(paper,/document\.removeEventListener\("keydown",trap\)/);
 assert.match(paper,/previouslyFocused\?\.isConnected/);
 assert.match(paper,/aria-label=\{ru\?"Закрыть настройки":"Close settings"\}/);
 assert.match(paper,/aria-label=\{ru\?"Закрыть вход":"Close sign-in"\}/);
 assert.match(css,/\.v75-drawer :is\(button,input,select,textarea\):focus-visible/);
});

test("Paper exposes virtual-only status and removes technical release labels",()=>{
 const paper=source("src/components/charts/veto-auto-paper-live.tsx");
 assert.match(paper,/<h1 id="v75-title">PAPER BOT <small>\{ru\?" · без реальных ордеров":" · no live orders"\}<\/small><\/h1>/);
 assert.match(paper,/ВИРТУАЛЬНО · PAPER ONLY/);
 assert.match(paper,/VIRTUAL · PAPER ONLY/);
 assert.match(paper,/LIVE ORDERS/);
 assert.match(paper,/DISABLED/);
 assert.match(paper,/VETO Fusion · исследование/);
 assert.match(paper,/Refresh Paper ledger/);
 assert.doesNotMatch(paper,/SERVER PAPER \/ V75/);
 assert.doesNotMatch(paper,/LIVE PAPER/);
 assert.doesNotMatch(paper,/VETO \/ PAPER ENGINE 01/);
});


test("no verified Paper run cannot fabricate a private bot, cash P&L, flat position or drawdown",()=>{
 const paper=source("src/components/charts/veto-auto-paper-live.tsx");
 assert.match(paper,/run\?"VETO PERSONAL PAPER AGENT":"PAPER \/ NO VERIFIED RUN"/);
 assert.match(paper,/!run\?\(ru\?"Нет подтверждённой оценки сервера"/);
 assert.match(paper,/run\?run\.symbol\+" \/ USD":"—"/);
 assert.match(paper,/run&&hypothesis\?\(ru\?hypothesis\.ru:hypothesis\.en\):"—"/);
 assert.match(paper,/<code>\{run&&hypothesis\?hypothesis\.id:"—"\}<\/code>/);
 assert.match(paper,/run&&riskProfile\?\(ru\?riskProfile\.ru:riskProfile\.en\)/);
 assert.match(paper,/run&&hasPaperNumber\(run\.realized\)\?fmt\(run\.realized\):"—"/);
 assert.match(paper,/run&&hasPaperNumber\(run\.qty\)/);
 assert.match(paper,/run&&hasPaperNumber\(run\.high_water\)/);
 assert.match(paper,/run\?\.last_decision\?\?"—"/);
 assert.doesNotMatch(paper,/run&&num\(run\.qty\)>0\?"LONG \/ OPEN":"FLAT"/);
 assert.doesNotMatch(paper,/num\(run\?\.realized\)>=0\?"up":"down"/);
 assert.match(paper,/data-paper-empty-state=\{error\?"unavailable":"no-verified-run"\}/);
 assert.match(paper,/role="status"[\s\S]*data-paper-empty-state/);
 assert.match(css,/\.veto-final-paper-empty\{/);
 assert.match(css,/@media\(max-width:660px\)/);
 assert.match(css,/border-left:3px solid #681A2B/);
});
test("Paper private ledger is revoked on auth recheck mismatch and errors hide raw RPC details",()=>{
 const paper=source("src/components/charts/veto-auto-paper-live.tsx");
 const start=paper.indexOf("const verifiedUser=await withPaperReadDeadline(");
 const end=paper.indexOf("const values=(result.data",start);
 assert.ok(start>0&&end>start);
 const guard=paper.slice(start,end);
 assert.match(guard,/verifiedUser\.data\.user\?\.id!==userId/);
 assert.match(guard,/formerOwner\.current=null/);
 assert.match(guard,/setOwner\(null\);setRuns\(\[\]\);setSelected\("observer"\);setPicked\(null\)/);
 assert.match(guard,/throw Error\("PAPER_OWNER_CHANGED"\)/);
 assert.match(paper,/Public UI must not expose raw PostgREST/);
 assert.match(paper,/Session changed\. Private Paper records are hidden/);
 assert.match(paper,/Could not verify Paper server data/);
 assert.doesNotMatch(paper,/setError\(e instanceof Error\?e\.message:"PAPER_BACKEND_UNAVAILABLE"\)/);
 assert.match(paper,/veto_chart_paper_dashboard/);
 assert.match(paper,/veto_chart_paper_control/);
});


test("Paper loaded win rate and peak-to-current drawdown are not advertised as lifetime maximum",()=>{
 const paper=source("src/components/charts/veto-auto-paper-live.tsx");
 assert.match(paper,/const hasPaperNumber=\(v:unknown\):boolean=>/);
 assert.match(paper,/typeof v==="number"&&Number\.isFinite\(v\)/);
 assert.match(paper,/typeof v==="string"&&v\.trim\(\)\.length>0&&Number\.isFinite\(Number\(v\)\)/);
 assert.match(paper,/WIN RATE · LOADED/);
 assert.match(paper,/CURRENT DRAWDOWN/);
 assert.doesNotMatch(paper,/<small>MAX DRAWDOWN<\/small>/);
 assert.match(paper,/rate=closed\.length\?100\*wins\/closed\.length:null/);
 assert.match(paper,/run&&hasPaperNumber\(run\.high_water\)&&num\(run\.high_water\)>0/);
 assert.match(paper,/hasPaperNumber\(run\.equity\)\?dd\.toFixed\(2\)\+"%":"—"/);
 assert.match(paper,/data-paper-metric-scope="recorded"/);
 assert.match(paper,/not necessarily the full history/);
 assert.match(paper,/not the maximum historical drawdown/);
 assert.match(css,/\.veto-final-paper-metric-method\{/);
 assert.match(css,/@media\(max-width:660px\)/);
});


test("unrecognized server protocol and risk profile remain unverified, not forced to Guarded or Balanced",()=>{
 const paper=source("src/components/charts/veto-auto-paper-live.tsx");
 assert.match(paper,/const hypothesis=run\?hypothesisMeta\[run\.strategy\]\?\?null:null/);
 assert.match(paper,/const riskProfile=run\?riskSummary\[run\.risk_mode\]\?\?null:null/);
 assert.doesNotMatch(paper,/hypothesisMeta\['VETO_GUARDED'\]!/);
 assert.doesNotMatch(paper,/riskSummary\['balanced'\]!/);
 assert.match(paper,/run&&hypothesis\?hypothesis\.id/);
 assert.match(paper,/run&&riskProfile\?\(ru\?riskProfile\.ru:riskProfile\.en\)/);
 assert.match(paper,/Unrecognized server strategy protocol/);
 assert.match(paper,/Server risk profile not verified/);
 // User-selected creation defaults are still explicit inputs to the server,
 // not a replacement for unknown persisted research identity.
 assert.match(paper,/useState<PaperStrategy>\(initialStrategy\?\?"VETO_GUARDED"\)/);
 assert.match(paper,/useState<\(typeof riskOptions\)\[number\]>\("balanced"\)/);
});


test("only complete finite, provenance-bearing price and equity marks enter the Paper charts",()=>{
 const paper=source("src/components/charts/veto-auto-paper-live.tsx");
 assert.match(paper,/const valid=\(v:unknown\):v is BotRun=>isPaperTransportRun\(v\)/);
 assert.match(paper,/c\.open,c\.high,c\.low,c\.close,c\.openTime,c\.closeTime/);
 assert.match(paper,/c\.low>0&&c\.high>=c\.low/);
 assert.match(paper,/hasPaperNumber\(t\.market_price\)&&Number\(t\.market_price\)>0/);
 assert.match(paper,/Number\.isFinite\(Date\.parse\(t\.observed_at\)\)/);
 assert.match(paper,/hasPaperNumber\(f\.market_price\)&&Number\(f\.market_price\)>0/);
 assert.match(paper,/hasPaperNumber\(f\.modeled_price\)&&Number\(f\.modeled_price\)>0/);
 const plot=source("src/components/charts/veto-paper-equity-plot.tsx");
 assert.match(plot,/\.filter\(t=>hasPaperNumber\(t\.equity_usd\)\)/);
 assert.match(plot,/if\(!hasPaperNumber\(run\.initial\)\|\|points\.length<1\)return/);
 assert.match(plot,/The chart appears after the first valuation in the Paper ledger/);
 assert.match(paper,/<VetoPaperEquityPlot run=\{run\} ru=\{ru\}\/>/);
 assert.match(paper,/f\.action==="CLOSE"&&hasPaperNumber\(f\.pnl_usd\)/);
 assert.match(paper,/data-pnl=\{hasPaperNumber\(f\.pnl_usd\)\?/);
 assert.match(paper,/with recorded P&L, not necessarily the full history/);
 assert.doesNotMatch(paper,/\.map\(t=>num\(t\.equity_usd\)\)/);
});


test("Paper Settings/Auth nested focus does not escape the terminal, and Escape closes only top layer",()=>{
 const paper=source("src/components/charts/veto-auto-paper-live.tsx");
 assert.match(paper,/const dialogMode=authDialog\?"auth":settings\?"settings":embedded\?"inline":"paper"/);
 assert.match(paper,/const currentDialogModeRef=useRef\(dialogMode\)/);
 assert.match(paper,/currentDialogModeRef\.current=dialogMode/);
 assert.match(paper,/window\.addEventListener\("keydown",exit,true\)/);
 assert.match(paper,/window\.removeEventListener\("keydown",exit,true\)/);
 assert.match(paper,/e\.key!=="Escape"\|\|e\.defaultPrevented/);
 assert.match(paper,/e\.preventDefault\(\)/);
 assert.match(paper,/e\.stopPropagation\(\)/);
 assert.match(paper,/if\(authDialog\)setAuthDialog\(false\)/);
 assert.match(paper,/else if\(settings\)setSettings\(false\)/);
 assert.match(paper,/if\(!dialog\.contains\(document\.activeElement\)\)/);
 assert.match(paper,/\(focusable\(\)\[0\]\?\?dialog\)\.focus\(\{preventScroll:true\}\)/);
 assert.match(paper,/if\(nextMode!=="auth"&&nextMode!=="settings"&&previouslyFocused\?\.isConnected\)/);
 assert.match(paper,/previouslyFocused\.focus\(\{preventScroll:true\}\)/);
 // Real keyboard trapping and Escape are separate event listeners.
 assert.match(paper,/document\.addEventListener\("keydown",trap\)/);
 assert.match(paper,/document\.removeEventListener\("keydown",trap\)/);
});
test("Fold Paper settings have scroll-contained sticky close button and safe-area auth",()=>{
 const paper=source("src/components/charts/veto-auto-paper-live.tsx");
 assert.match(paper,/ref=\{settingsDialogRef\} tabIndex=\{-1\} role="dialog" aria-modal="true"/);
 assert.match(paper,/ref=\{authDialogRef\} tabIndex=\{-1\} role="dialog" aria-modal="true"/);
 assert.match(css,/\.v75-drawer>.v75-drawer-header\{\s*position:sticky;top:-24px;z-index:3/);
 assert.match(css,/\.v75-drawer\{\s*box-sizing:border-box;min-width:0;max-width:100%/);
 assert.match(css,/overscroll-behavior:contain;scrollbar-gutter:stable/);
 assert.match(css,/\.v75-drawer>\.v75-drawer-header\{\s*top:-21px/);
 assert.match(css,/calc\(24px \+ env\(safe-area-inset-bottom\)\)/);
 assert.match(css,/@media\(max-width:660px\)/);
 assert.match(css,/@media\(prefers-reduced-motion:reduce\)/);
 assert.match(css,/\.v75-login\{\s*box-sizing:border-box;max-width:calc\(100% - 24px\)/);
});


const paperAuthModule=stripTypeScriptTypes(
 source("src/domain/veto-charts-paper-auth-continuity.ts"),{mode:"strip"});
const {vetoPaperSessionAction}=await import("data:text/javascript,"+
 encodeURIComponent(paperAuthModule));

test("same Charts Paper owner retains selected ledger during benign Supabase token updates",()=>{
 for(const event of ["TOKEN_REFRESHED","INITIAL_SESSION","USER_UPDATED",
                     "SIGNED_IN","MFA_CHALLENGE_VERIFIED"]){
  assert.equal(vetoPaperSessionAction("owner_A",event,"owner_A"),"KEEP",event);
 }
 assert.equal(vetoPaperSessionAction(null,"INITIAL_SESSION",null),"KEEP");
 assert.equal(vetoPaperSessionAction(null,"SIGNED_OUT",null),"KEEP");
});

test("Paper logout, missing token, or owner A to B revokes private evidence immediately",()=>{
 for(const [current,event,incoming] of [
  ["owner_A","SIGNED_OUT",null],
  ["owner_A","SIGNED_OUT","owner_A"],
  ["owner_A","SIGNED_IN","owner_B"],
  ["owner_A","TOKEN_REFRESHED","owner_B"],
  ["owner_A","USER_UPDATED",null],
  [null,"SIGNED_IN","owner_B"],
 ]){
  assert.equal(vetoPaperSessionAction(current,event,incoming),"REVOKE",
   event+" "+current+" -> "+incoming);
 }
});

test("live Paper callback checks owner before clearing and aborting generation",()=>{
 const paper=source("src/components/charts/veto-auto-paper-live.tsx");
 const authStart=paper.indexOf('supabase.auth.onAuthStateChange((event,session)=>');
 const authEnd=paper.indexOf("subscription.unsubscribe();",authStart);
 assert.ok(authStart>0&&authEnd>authStart);
 const callback=paper.slice(authStart,authEnd);
 assert.match(callback,/const nextOwnerId=session\?\.user\?\.id\?\?null/);
 assert.match(callback,/if\(vetoPaperSessionAction\(formerOwner\.current,event,nextOwnerId\)==="KEEP"\)return/);
 assert.ok(callback.indexOf('==="KEEP")return')<callback.indexOf("generation.current++"),
  "continuity check must run before aborting a valid fetch");
 for(const revoke of ["generation.current++","formerOwner.current=null",
   "setRuns([])","setOwner(null)","setReadUnavailable(true)",
   'setSelected("observer")',"setPicked(null)","setAuthRevision(x=>x+1)"]){
  assert.ok(callback.includes(revoke),revoke+" must be retained on owner change");
 }
 assert.match(paper,/if\(ownerChanged\)\{[\s\S]*?formerOwner\.current=userId;[\s\S]*?controlNeedsReviewRef\.current=true;\s*setReadUnavailable\(true\);\s*setRuns\(\[\]\)/);
 // Actual private ledger return still rechecks getUser before setRuns.
 const verify=paper.indexOf("const verifiedUser=await withPaperReadDeadline(");
 const assign=paper.indexOf("setRuns(personal)",verify);
 assert.ok(verify>0&&assign>verify);
 assert.match(paper.slice(verify,assign),/verifiedUser\.data\.user\?\.id!==userId/);
});


test("public agents RPC failure hides stale agent options without revoking verified personal Paper",()=>{
 const paper=source("src/components/charts/veto-auto-paper-live.tsx");
 const begin=paper.indexOf("const publicResult=await publicPending");
 const end=paper.indexOf("if(userId){",begin);
 assert.ok(begin>0&&end>begin);
 const handler=paper.slice(begin,end);
 assert.match(paper,/const \[publicRunsUnavailable,setPublicRunsUnavailable\]=useState\(false\)/);
 assert.match(handler,/if\(publicResult\.error\|\|!isPaperRunsEnvelope/);
 assert.match(handler,/setPublicRuns\(\[\]\)/);
 assert.match(handler,/setPublicRunsUnavailable\(true\)/);
 assert.match(handler,/previous\.startsWith\("public:"\)\?"observer":previous/);
 assert.match(handler,/setPublicRunsUnavailable\(false\)/);
 assert.doesNotMatch(handler,/throw publicResult\.error/);
 assert.doesNotMatch(handler,/setRuns\(\[\]\)/);
 assert.doesNotMatch(handler,/setReadUnavailable\(true\)/);
 assert.match(paper,/publicRunsUnavailable&&!readUnavailable&&<p className="veto-paper-public-unavailable"/);
 assert.match(paper,/data-paper-public-list="unverified"/);
 assert.match(paper,/Personal Paper records are requested separately after sign-in/);
 assert.doesNotMatch(paper,/Your private ledger is verified separately/);
 const css=source("src/components/charts/veto-auto-paper-live.css");
 assert.match(css,/\.veto-paper-public-unavailable\{/);
 assert.match(css,/border-left:3px solid #8C5264/);
 assert.match(css,/@media\(max-width:660px\)/);
});


test("late Paper control response cannot select an old owner's bot after sign-out or A/B switch",()=>{
 const paper=source("src/components/charts/veto-auto-paper-live.tsx");
 const controlStart=paper.indexOf('async function control(action:"START"|"PAUSE"|"RESUME"');
 const controlEnd=paper.indexOf("async function sendMagicLink()",controlStart);
 assert.ok(controlStart>0&&controlEnd>controlStart);
 const command=paper.slice(controlStart,controlEnd);
 assert.match(command,/const commandOwner=owner/);
 assert.match(command,/supabase\.rpc\("veto_chart_paper_control"/);
 assert.match(command,/if\(formerOwner\.current!==commandOwner\)return/);
 assert.match(command,/const verifiedControlUser=await withPaperReadDeadline\(/);
 assert.match(command,/verifiedControlUser\.data\.user\?\.id!==commandOwner/);
 const fetch=command.indexOf('supabase.rpc("veto_chart_paper_control"');
 const check=command.indexOf("const verifiedControlUser=await withPaperReadDeadline(");
 const commit=command.indexOf("setSelected(confirmedRunId)");
 assert.match(command,/const confirmedRunId=confirmPaperVirtualControl\(action,data,verifiedRuns,id\)/);
 assert.ok(fetch<check&&check<commit,"No control response is applied before an identity recheck");
 assert.match(command,/formerOwner\.current!==commandOwner\)return/);
 assert.match(command,/if\(readUnavailable\|\|controlNeedsReviewRef\.current\)\{/);
 // These controls are VIRTUAL Paper only; the prior backend RPC is unchanged.
 assert.doesNotMatch(command,/placeOrder|sendTransaction|exchangeOrder/i);
});


const transportModule=stripTypeScriptTypes(
 source("src/domain/veto-charts-paper-transport.ts"),{mode:"strip"});
const {isPaperRunsEnvelope,isPaperTransportRun,hasUniquePaperRunIds}=await import(
 "data:text/javascript,"+encodeURIComponent(transportModule));
const paperTime="2026-11-17T10:00:00.000Z";
const validPaperRecord={
 id:"run-verified",public_observer:false,symbol:"BTC",
 strategy:"VETO_GUARDED",risk_mode:"balanced",status:"RUNNING",
 initial:1000,cash:1000,qty:0,realized:0,fees:0,equity:1000,
 high_water:1000,last_price:null,last_observed_at:null,
 created_at:paperTime,
 fills:[],ticks:[],
};
const recordedTick={
 slot:paperTime,observed_at:paperTime,recorded_at:paperTime,
 decision:"WAIT",reason:"No verified entry",market_price:65500,
 equity_usd:1000,
};
const recordedFill={
 id:"fill-1",action:"BUY",observed_at:paperTime,recorded_at:paperTime,
 reason:"Observed signal",market_price:65000,modeled_price:65013,
 notional_usd:100,fee_usd:0.07,pnl_usd:null,
};

test("Charts Paper accepts genuine empty private/public RPC envelopes, not malformed empty data",()=>{
 assert.equal(isPaperRunsEnvelope({mode:"FORWARD_PAPER",runs:[]},"private"),true);
 assert.equal(isPaperRunsEnvelope({runs:[]},"public"),true);
 for(const invalid of [
  null,undefined,{},[],{runs:null},{runs:"[]"},
  {mode:"FORWARD_PAPER",runs:"[]"},
 ]){
  assert.equal(isPaperRunsEnvelope(invalid,"private"),false);
  assert.equal(isPaperRunsEnvelope(invalid,"public"),false);
 }
 assert.equal(isPaperRunsEnvelope({runs:[]},"private"),false);
 assert.equal(isPaperRunsEnvelope({mode:"FORWARD_PAPER",runs:[]},"public"),false);
 assert.equal(isPaperRunsEnvelope({mode:"OTHER",runs:[]},"private"),false);
});

test("Charts Paper admits valid SQL-shaped virtual runs and preserves nullable P&L as missing",()=>{
 assert.equal(isPaperTransportRun(validPaperRecord),true);
 assert.equal(isPaperTransportRun({...validPaperRecord,
  initial:"1000",qty:"0",equity:"1000",
  ticks:[recordedTick],fills:[recordedFill]}),true);
 assert.equal(isPaperTransportRun({...validPaperRecord,
  public_observer:true,ticks:[recordedTick]}),true);
 // Syntactically valid unknown codes must remain honest unknowns in UI,
 // never silently replaced with a fabricated known strategy or risk mode.
 assert.equal(isPaperTransportRun({...validPaperRecord,
  strategy:"NEW_EXPERIMENTAL_PROTOCOL",risk_mode:"new_research_profile"}),true);
 assert.equal(hasUniquePaperRunIds([validPaperRecord]),true);
 assert.equal(hasUniquePaperRunIds([]),true);
 assert.equal(isPaperTransportRun({...validPaperRecord,
  last_decision:"WAIT",last_reason:"No confirmed entry",ticks:[recordedTick]}),true);
 // Older recorded snapshots legitimately have no observed decision yet.
 assert.equal(isPaperTransportRun({...validPaperRecord,
  last_decision:null,last_reason:null}),true);
});

test("Corrupt nested Paper fills/ticks never become verified ledger observations",()=>{
 const malformed=[
  {...validPaperRecord,fills:[null]},
  {...validPaperRecord,ticks:[null]},
  {...validPaperRecord,fills:[{}]},
  {...validPaperRecord,ticks:[false]},
  {...validPaperRecord,fills:[{...recordedFill,action:"SELL"}]},
  {...validPaperRecord,fills:[{...recordedFill,market_price:null}]},
  {...validPaperRecord,fills:[{...recordedFill,modeled_price:-1}]},
  {...validPaperRecord,fills:[{...recordedFill,recorded_at:"invalid"}]},
  {...validPaperRecord,ticks:[{...recordedTick,slot:null}]},
  {...validPaperRecord,ticks:[{...recordedTick,market_price:""}]},
  {...validPaperRecord,ticks:[{...recordedTick,equity_usd:-1}]},
  {...validPaperRecord,ticks:{fake:"not an array"}},
  {...validPaperRecord,initial:null},
  {...validPaperRecord,qty:undefined},
  {...validPaperRecord,created_at:"invalid"},
  {...validPaperRecord,last_price:true},
  {...validPaperRecord,id:"../invalid"},
  {...validPaperRecord,id:"public:agent"},
  {...validPaperRecord,id:"constructor/prototype"},
  {...validPaperRecord,strategy:"__proto__"},
  {...validPaperRecord,strategy:"constructor"},
  {...validPaperRecord,risk_mode:"constructor"},
  {...validPaperRecord,risk_mode:"__proto__"},
  {...validPaperRecord,symbol:"constructor"},
  {...validPaperRecord,status:"constructor"},
  {...validPaperRecord,fills:[recordedFill,recordedFill]},
  {...validPaperRecord,ticks:[recordedTick,recordedTick]},
  {...validPaperRecord,last_decision:{fake:"WAIT"}},
  {...validPaperRecord,last_reason:["EXECUTED"]},
  {...validPaperRecord,last_decision:"W".repeat(101)},
  {...validPaperRecord,last_reason:"x".repeat(3001)},
  {...validPaperRecord,symbol:"B".repeat(25)},
  {...validPaperRecord,id:"x".repeat(129)},
  {...validPaperRecord,strategy:"z".repeat(81)},
  {...validPaperRecord,risk_mode:"r".repeat(33)},
  {...validPaperRecord,status:"S".repeat(33)},
  {...validPaperRecord,fills:[{...recordedFill,reason:"x".repeat(3001)}]},
  {...validPaperRecord,fills:[{...recordedFill,id:"x".repeat(129)}]},
  {...validPaperRecord,ticks:[{...recordedTick,decision:"x".repeat(101)}]},
  {...validPaperRecord,ticks:[{...recordedTick,reason:"x".repeat(3001)}]},
  {...validPaperRecord,ticks:[{...recordedTick,slot:"x".repeat(129)}]},
 ];
 for(const item of malformed)
  assert.equal(isPaperTransportRun(item),false,JSON.stringify(item).slice(0,160));
});

test("Private and public Paper UI requires fully validated source rows before claiming an empty ledger",()=>{
 const paper=source("src/components/charts/veto-auto-paper-live.tsx");
 assert.match(paper,/import \{isPaperRunsEnvelope,isPaperTransportRun,hasUniquePaperRunIds\} from "@\/domain\/veto-charts-paper-transport"/);
 assert.match(paper,/const valid=\(v:unknown\):v is BotRun=>isPaperTransportRun\(v\)/);
 assert.match(paper,/isPaperRunsEnvelope\(publicResult\.data,"public"\)/);
 assert.match(paper,/publicValues\.every\(\(v:unknown\)=>valid\(v\)&&v\.public_observer===true\)/);
 assert.match(paper,/isPaperRunsEnvelope\(result\.data,"private"\)/);
 assert.match(paper,/values\.every\(\(v:unknown\)=>valid\(v\)&&v\.public_observer===false\)/);
 assert.match(paper,/throw Error\("PAPER_UNVERIFIED_DASHBOARD"\)/);
 assert.match(paper,/const personal=values as BotRun\[\]/);
 assert.doesNotMatch(paper,/run\?\.last_decision\?\?"WAIT"/);
 assert.doesNotMatch(paper,/Waiting for market signal/);
 assert.match(paper,/No verified Paper server decision/);
});


test("public observer failure does not prevent private Paper ledger access",()=>{
 const paper=source("src/components/charts/veto-auto-paper-live.tsx");
 const begin=paper.indexOf("const obs=await observerPending");
 const end=paper.indexOf("const publicResult=await publicPending",begin);
 assert.ok(begin>0&&end>begin);
 const observer=paper.slice(begin,end);
 assert.match(paper,/const \[observerUnavailable,setObserverUnavailable\]=useState\(false\)/);
 assert.match(observer,/sentinel\?\.status==="UNAVAILABLE"&&sentinel\?\.mode==="FORWARD_PAPER"/);
 assert.match(observer,/const observerRun=valid\(obs\.data\)&&obs\.data\.public_observer===true\?obs\.data:null/);
 assert.match(observer,/if\(obs\.error\|\|\(!noObserver&&!observerRun\)\)/);
 assert.match(observer,/setObserver\(null\)/);
 assert.match(observer,/setObserverUnavailable\(true\)/);
 assert.match(observer,/setObserver\(observerRun\)/);
 assert.match(observer,/setObserverUnavailable\(false\)/);
 assert.doesNotMatch(observer,/throw obs\.error/);
 assert.doesNotMatch(observer,/setRuns\(\[\]\)/);
 assert.match(paper,/observerUnavailable&&!readUnavailable&&<p className="veto-paper-public-unavailable"/);
 assert.match(paper,/data-paper-observer="unverified"/);
 assert.match(paper,/Personal server ledgers are loaded separately/);
});


test("Paper account overview accepts only a verified private FORWARD_PAPER envelope",()=>{
 const when="2026-11-17T12:00:00Z";
 const run=(change={})=>({
  id:"owner-run",public_observer:false,symbol:"BTC",strategy:"VETO_GUARDED",
  risk_mode:"balanced",status:"RUNNING",initial:1000,cash:1000,
  qty:0,equity:1000,high_water:1000,realized:0,fees:0,last_price:null,
  created_at:when,last_observed_at:when,last_decision:"WAIT",last_reason:"NO_SIGNAL",
  fills:[],ticks:[],...change,
 });
 const envelope=runs=>({mode:"FORWARD_PAPER",runs});
 assert.deepEqual(parseVerifiedPrivatePaperPulse(envelope([])),[]);
 const verified=parseVerifiedPrivatePaperPulse(envelope([run()]));
 assert.equal(verified.length,1);
 assert.equal(verified[0].id,"owner-run");
 assert.equal(verified[0].equity,1000);
 // SQL numeric columns may arrive as decimal text: overview must be
 // consistent with the already-validated full Paper terminal.
 const sqlDecimal=parseVerifiedPrivatePaperPulse(envelope([
  run({initial:"1000.25",equity:"998.75",last_decision:null,last_reason:null})
 ]));
 assert.equal(sqlDecimal[0].initial,1000.25);
 assert.equal(sqlDecimal[0].equity,998.75);
 assert.equal(sqlDecimal[0].last_decision,null);
 assert.equal(sqlDecimal[0].last_reason,null);
 // An early forward-only record has no decision yet. Do not insert WAIT.
 const {last_decision:_oldDecision,last_reason:_oldReason,...preObservation}=run();
 const old=parseVerifiedPrivatePaperPulse(envelope([preObservation]));
 assert.equal(old[0].last_decision,null);
 assert.equal(old[0].last_reason,null);
 for(const invalid of [
  {runs:[]},{mode:"OTHER",runs:[]},{mode:"FORWARD_PAPER",runs:null},
  envelope([run({public_observer:true})]),
  envelope([run(),run({id:"public-run",public_observer:true})]),
  envelope([run({fills:[null]})]),
  envelope([run({cash:"NaN"})]),
  envelope([run({initial:"NaN"})]),
  envelope([run({equity:"Infinity"})]),
  envelope([run({last_decision:{fake:"WAIT"}})]),
  envelope([run({last_reason:["FAKE_FILL"]})]),
  envelope([run({last_observed_at:"not-a-date"})]),
  envelope([run({id:"../bad"})]),
  envelope([run(),run()]),
 ])assert.throws(()=>parseVerifiedPrivatePaperPulse(invalid));
});

test("overview Paper pulse keeps same-owner token refresh and redacts backend details",()=>{
 const pulse=source("src/components/charts/veto-charts-paper-pulse.tsx");
 assert.match(pulse,/parseVerifiedPrivatePaperPulse\(data,portfolio\|\|risk,!portfolio&&!risk\)/);
 assert.match(pulse,/r\.last_decision\?\.trim\(\)&&<span className="vc128-bot-decision"/);
 assert.match(pulse,/r\.last_decision\?\.trim\(\)&&r\.last_reason\?\.trim\(\)&&<details/);
 assert.match(pulse,/const verifiedOwnerRef=useRef<string\|null>\(null\)/);
 assert.match(pulse,/verifiedOwnerRef\.current=userId/);
 assert.match(pulse,/vetoPaperSessionAction\(verifiedOwnerRef\.current,event,nextOwnerId\)==="KEEP"/);
 assert.match(pulse,/verifiedOwnerRef\.current=null;\s*version\+\+;\s*activeRequest=null;\s*setState/);
 assert.match(pulse,/if\(!active\|\|request!==version\)return/);
 assert.match(pulse,/second\.data\.user\?\.id!==userId/);
 assert.match(pulse,/reason:ownerChanged\?"PAPER_OWNER_CHANGED":"PAPER_UNVERIFIED_DASHBOARD"/);
 assert.doesNotMatch(pulse,/reason:e instanceof Error\?e\.message/);
 assert.doesNotMatch(pulse,/\{state\.reason\}/);
 assert.match(pulse,/\[userId,retryRevision,portfolio,risk\]/);
 assert.match(pulse,/setRetryRevision\(current=>current\+1\)/);
 assert.match(pulse,/className="vc125-pulse-retry"/);
 const workspace=source("src/components/charts/veto-charts-v172-account-workspace.css");
 assert.match(workspace,/PAPER PULSE \/ VERIFIED RETRY/);
 assert.match(workspace,/\.vc73-auth\.vc111-auth \.vc125-pulse-retry\{/);
 assert.match(workspace,/min-height:44px/);
 assert.match(workspace,/:focus-visible/);
});


test("Paper bot deep link selects a verified run once and never steals manual selection on polling",()=>{
 const paper=source("src/components/charts/veto-auto-paper-live.tsx");
 const start=paper.indexOf("const personal=values as BotRun[]");
 const end=paper.indexOf("}else setRuns([]);",start);
 assert.ok(start>0&&end>start,"verified private selection must be present");
 const selection=paper.slice(start,end);
 assert.match(paper,/const initialRunHintRef=useRef<string\|null>\(null\)/);
 assert.match(selection,/const incomingHintKey=userId\+"::"\+\(initialRunId\?\?""\)/);
 assert.match(selection,/const hintChanged=initialRunHintRef\.current!==incomingHintKey/);
 assert.match(selection,/initialRunHintRef\.current=incomingHintKey/);
 assert.match(selection,/if\(ownerChanged\)\{[\s\S]*?personal\.find\(item=>item\.id===initialRunId\)/);
 assert.match(selection,/if\(hintChanged&&initialRunId&&personal\.some\(item=>item\.id===initialRunId\)\)/);
 assert.match(selection,/if\(personal\.some\(item=>item\.id===previous\)\)return previous/);
 assert.doesNotMatch(selection,/if\(initialRunId&&personal\.some\(item=>item\.id===initialRunId\)\)/);
 // The account, not the URL alone, verifies which owner's Paper run is legal.
 const account=source("src/components/charts/veto-charts-account.tsx");
 assert.match(account,/initialRunId=\{selectedBotRunId\}/);
 assert.match(paper,/verifiedUser\.data\.user\?\.id!==userId/);
});


test("slow Paper polls are single-flight and explicit owner rechecks stay possible",()=>{
 const paper=source("src/components/charts/veto-auto-paper-live.tsx");
 const pulse=source("src/components/charts/veto-charts-paper-pulse.tsx");
 const mainBegin=paper.indexOf("const refresh=useCallback(async(silent=false,manualReview=false)=>");
 const mainEnd=paper.indexOf("useEffect(()=>{",mainBegin);
 assert.ok(mainBegin>0&&mainEnd>mainBegin);
 const refresh=paper.slice(mainBegin,mainEnd);
 assert.match(paper,/const activeRefreshRef=useRef<number\|null>\(null\)/);
 assert.match(refresh,/if\(silent&&activeRefreshRef\.current!==null\)return/);
 assert.match(refresh,/const request=\+\+generation\.current;\s*activeRefreshRef\.current=request/);
 assert.match(refresh,/if\(activeRefreshRef\.current===request\)activeRefreshRef\.current=null/);
 assert.match(refresh,/if\(request===generation\.current\)setLoading\(false\)/);
 const authStart=paper.indexOf('supabase.auth.onAuthStateChange((event,session)=>');
 const authEnd=paper.indexOf("subscription.unsubscribe();",authStart);
 assert.ok(authStart>0&&authEnd>authStart);
 const callback=paper.slice(authStart,authEnd);
 assert.match(callback,/generation\.current\+\+;\s*activeRefreshRef\.current=null;\s*formerOwner\.current=null/);
 assert.match(callback,/activeRefreshRef\.current=null;window\.clearInterval\(timer\)/);
 assert.match(paper,/void refresh\(true\)/);
 assert.match(paper,/onClick=\{\(\)=>void refresh\(false,true\)\}/);
 const pulseStart=pulse.indexOf("const load=async()=>");
 const pulseEnd=pulse.indexOf("void load();",pulseStart);
 assert.ok(pulseStart>0&&pulseEnd>pulseStart);
 const load=pulse.slice(pulseStart,pulseEnd);
 assert.match(pulse,/let activeRequest:number\|null=null/);
 assert.match(load,/if\(activeRequest!==null\)return/);
 assert.match(load,/const request=\+\+version;\s*activeRequest=request/);
 assert.match(load,/if\(activeRequest===request\)activeRequest=null/);
 assert.match(pulse,/version\+\+;\s*activeRequest=null;\s*setState\(\{kind:"loading",runs:\[\]\}\)/);
 assert.match(pulse,/onClick=\{\(\)=>setRetryRevision\(current=>current\+1\)\}/);
 assert.match(pulse,/\[userId,retryRevision,portfolio,risk\]/);
});


test("Paper RPC deadline resolves verified results and aborts hung network reads",async()=>{
 let completed=null;
 const result=await withPaperReadDeadline(signal=>{
  completed=signal;
  return Promise.resolve({data:{mode:"FORWARD_PAPER",runs:[]},error:null});
 },500);
 assert.deepEqual(result.data,{mode:"FORWARD_PAPER",runs:[]});
 assert.equal(completed?.aborted,false,"Successful RPC must not be cancelled");
 let stalled=null;
 await assert.rejects(
  withPaperReadDeadline(signal=>{
   stalled=signal;
   return new Promise(()=>{});
  },35),
  /PAPER_READ_TIMED_OUT/,
 );
 assert.equal(stalled?.aborted,true,"Timed-out RPC must be aborted");
 // A transport that rejects synchronously in its AbortSignal listener may
 // otherwise win the Promise.race with AbortError and mask unknown outcome.
 await assert.rejects(
  withPaperReadDeadline(signal=>new Promise((_resolve,reject)=>{
   signal.addEventListener("abort",()=>reject(Error("TRANSPORT_ABORTED")), {once:true});
  }),35),
  /PAPER_READ_TIMED_OUT/,
 );
 await assert.rejects(
  withPaperReadDeadline(()=>Promise.resolve(null),0),
  /PAPER_READ_DEADLINE_INVALID/,
 );
 await assert.rejects(
  withPaperReadDeadline(()=>Promise.resolve(null),30_001),
  /PAPER_READ_DEADLINE_INVALID/,
 );
});

test("Paper public reads fail independently; private timeout never becomes a verified empty ledger",()=>{
 const paper=source("src/components/charts/veto-auto-paper-live.tsx");
 const pulse=source("src/components/charts/veto-charts-paper-pulse.tsx");
 assert.match(paper,/const observerPending=withPaperReadDeadline\(/);
 assert.match(paper,/signal=>supabase\.rpc\("veto_chart_paper_observer"\)\.abortSignal\(signal\),6500/);
 assert.match(paper,/const publicPending=withPaperReadDeadline\(/);
 assert.match(paper,/signal=>supabase\.rpc\("veto_chart_paper_public_runs"\)\.abortSignal\(signal\),6500/);
 assert.match(paper,/\.catch\(\(\)=>\(\{data:null,error:"PAPER_OBSERVER_UNVERIFIED"\}\)\)/);
 assert.match(paper,/\.catch\(\(\)=>\(\{data:null,error:"PAPER_ARENA_UNVERIFIED"\}\)\)/);
 assert.match(paper,/const obs=await observerPending/);
 assert.match(paper,/const publicResult=await publicPending/);
 assert.match(paper,/signal=>supabase\.rpc\("veto_chart_paper_dashboard"\)\.abortSignal\(signal\),12000/);
 assert.match(pulse,/signal=>client\.rpc\("veto_chart_paper_dashboard"\)\.abortSignal\(signal\),12000/);
 assert.match(paper,/if\(result\.error\)throw result\.error/);
 assert.match(pulse,/if\(error\)throw error/);
 assert.doesNotMatch(paper,/const obs=await supabase\.rpc/);
});


test("Paper control timeout blocks uncertain repeat START and serializes rapid taps",()=>{
 const paper=source("src/components/charts/veto-auto-paper-live.tsx");
 const controlStart=paper.indexOf('async function control(action:"START"|"PAUSE"|"RESUME"');
 const controlEnd=paper.indexOf("async function sendMagicLink()",controlStart);
 assert.ok(controlStart>=0&&controlEnd>controlStart);
 const control=paper.slice(controlStart,controlEnd);
 assert.match(paper,/const controlInFlightRef=useRef\(false\)/);
 assert.match(control,/if\(!supabase\|\|busy\|\|controlInFlightRef\.current\)return/);
 assert.match(control,/if\(readUnavailable\|\|controlNeedsReviewRef\.current\)\{/);
 assert.match(control,/const commandOwner=owner;\s*controlInFlightRef\.current=true/);
 assert.match(control,/withPaperReadDeadline\([\s\S]*?supabase\.rpc\("veto_chart_paper_control"/);
 assert.match(control,/\.abortSignal\(signal\),15000/);
 assert.match(control,/if\(formerOwner\.current!==commandOwner\)return/);
 assert.match(control,/const verifiedControlUser=await withPaperReadDeadline\(/);
 assert.match(control,/\(\)=>supabase\.auth\.getUser\(\),12000/);
 assert.match(control,/if\(!mutationSent\)\{[\s\S]*?No command was sent; refresh your private ledger/);
 assert.match(control,/controlNeedsReviewRef\.current=true;\s*setReadUnavailable\(true\);\s*setError\(e instanceof Error/);
 assert.match(control,/e\.message==="PAPER_READ_TIMED_OUT"/);
 assert.match(control,/Do not repeat START; refresh the ledger first/);
 assert.match(control,/controlInFlightRef\.current=false;\s*setBusy\(false\)/);
 assert.doesNotMatch(control,/setTimeout\([^)]*control\(/);
 assert.doesNotMatch(control,/retry\(\)/);
});
test("Paper owner identity reads are time-bounded before and after private RPC",()=>{
 const paper=source("src/components/charts/veto-auto-paper-live.tsx");
 const pulse=source("src/components/charts/veto-charts-paper-pulse.tsx");
 assert.match(paper,/const \{data:\{user\},error:authError\}=await withPaperReadDeadline\(\s*\(\)=>supabase\.auth\.getUser\(\),12000/);
 assert.match(paper,/const verifiedUser=await withPaperReadDeadline\(\s*\(\)=>supabase\.auth\.getUser\(\),12000/);
 assert.match(pulse,/const first=await withPaperReadDeadline\(\s*\(\)=>client\.auth\.getUser\(\),12000/);
 assert.match(pulse,/const second=await withPaperReadDeadline\(\s*\(\)=>client\.auth\.getUser\(\),12000/);
 assert.match(paper,/verifiedUser\.data\.user\?\.id!==userId/);
 assert.match(pulse,/second\.data\.user\?\.id!==userId/);
});


test("uncertain virtual Paper mutation remains locked through silent polls until explicit owner review",()=>{
 const paper=source("src/components/charts/veto-auto-paper-live.tsx");
 const refreshStart=paper.indexOf("const refresh=useCallback(async(");
 const refreshEnd=paper.indexOf("useEffect(()=>{",refreshStart);
 const refresh=paper.slice(refreshStart,refreshEnd);
 const controlStart=paper.indexOf('async function control(action:"START"|"PAUSE"|"RESUME"');
 const controlEnd=paper.indexOf("async function sendMagicLink()",controlStart);
 const control=paper.slice(controlStart,controlEnd);
 assert.match(paper,/const controlNeedsReviewRef=useRef\(false\)/);
 assert.match(refresh,/async\(silent=false,manualReview=false\)/);
 assert.match(refresh,/if\(ownerChanged\)\{[\s\S]*?controlNeedsReviewRef\.current=true;\s*setReadUnavailable\(true\);/);
 assert.doesNotMatch(refresh,/if\(ownerChanged\)controlNeedsReviewRef\.current=false/);
 assert.match(refresh,/const reviewEligibleAtStart=manualReview&&!controlInFlightRef\.current/);
 assert.match(refresh,/const reviewEpochAtStart=controlReviewEpochRef\.current/);
 assert.match(refresh,/if\(verifiedPrivate!==null&&!controlInFlightRef\.current&&\s*\(\(ownerChanged&&userId!==null\)\|\|\s*\(reviewEligibleAtStart&&\s*reviewEpochAtStart===controlReviewEpochRef\.current\)\)\)\s*controlNeedsReviewRef\.current=false/);
 assert.match(refresh,/setReadUnavailable\(controlNeedsReviewRef\.current\)/);
 assert.match(refresh,/if\(!controlNeedsReviewRef\.current\)setError\(""\)/);
 assert.doesNotMatch(refresh,/setReadUnavailable\(false\)/);
 assert.match(control,/controlNeedsReviewRef\.current=true;\s*setReadUnavailable\(true\)/);
 assert.match(control,/if\(readUnavailable\|\|controlNeedsReviewRef\.current\)\{/);
 assert.match(paper,/void refresh\(true\)/);
 assert.match(paper,/onClick=\{\(\)=>void refresh\(false,true\)\}/);
 const authStart=paper.indexOf('supabase.auth.onAuthStateChange((event,session)=>');
 const authEnd=paper.indexOf("subscription.unsubscribe();",authStart);
 assert.match(paper.slice(authStart,authEnd),
   /formerOwner\.current=null;\s*controlReviewEpochRef\.current\+\+;[\s\S]*?controlNeedsReviewRef\.current=true/);
});


test("Paper client rejects duplicate owner/private/public IDs and ambiguous nested execution keys",()=>{
 assert.equal(hasUniquePaperRunIds([validPaperRecord,{...validPaperRecord}]),false);
 assert.equal(hasUniquePaperRunIds([validPaperRecord,{...validPaperRecord,id:"other-run"}]),true);
 for(const bad of [
  {id:"../bad"}, {id:"public:observer"}, {id:"toString/escape"},
  {id:undefined}, null, {}, {id:"x".repeat(129)}
 ])assert.equal(hasUniquePaperRunIds([bad]),false);
 assert.equal(isPaperTransportRun({...validPaperRecord,
   fills:[recordedFill,{...recordedFill,id:"fill-2"}]}),true);
 assert.equal(isPaperTransportRun({...validPaperRecord,
   ticks:[recordedTick,{...recordedTick,slot:"2026-11-17T10:01:00Z"}]}),true);
 assert.equal(isPaperTransportRun({...validPaperRecord,
   fills:[recordedFill,{...recordedFill}]}),false);
 assert.equal(isPaperTransportRun({...validPaperRecord,
   ticks:[recordedTick,{...recordedTick}]}),false);
 const paper=source("src/components/charts/veto-auto-paper-live.tsx");
 const dock=source("src/domain/veto-charts-v129-paper-dock.ts");
 assert.match(paper,/!hasUniquePaperRunIds\(publicValues\)/);
 assert.match(paper,/!hasUniquePaperRunIds\(values\)/);
 assert.match(dock,/!hasUniquePaperRunIds\(data\.runs\)/);
});


test("release-browser Paper fixtures obey the same strict RPC contracts as production decoders",()=>{
 const browser=source("tests/veto-charts-v109-release-browser.mjs");
 const paper=source("src/components/charts/veto-auto-paper-live.tsx");
 const pulse=source("src/components/charts/veto-charts-paper-pulse.tsx");
 assert.match(browser,/const qaFill=\{id:"qa-paper-fill",action:"CLOSE",market_price:100/);
 assert.match(browser,/privatePaperResponse==="verified"[\s\S]*?\{mode:"FORWARD_PAPER",runs:\[qaRun\]\}/);
 assert.match(browser,/body:JSON\.stringify\(\{runs:\[qaPublic\]\}\)/);
 assert.match(browser,/privatePaperResponse="mixed"/);
 assert.match(browser,/\{mode:"FORWARD_PAPER",runs:\[qaRun,qaPublic\]\}/);
 assert.match(browser,/\[data-v125-pulse="error"\]/);
 assert.match(browser,/Не удалось подтвердить состояние Paper-запусков/);
 assert.match(browser,/Повторить проверку/);
 assert.match(browser,/\[data-v125-pulse="ready"\]/);
 assert.match(paper,/hasUniquePaperRunIds\(values\)/);
 assert.match(pulse,/parseVerifiedPrivatePaperPulse\(data,portfolio\|\|risk,!portfolio&&!risk\)/);
 // Historical V109 fixture had an invalid private envelope and omitted the
 // modeled fill's market price, so it could not validate the current app.
 assert.doesNotMatch(browser,/body:JSON\.stringify\(\{runs:\[qaRun,qaPublic\]\}\)/);
});

test("release-browser measures the real embedded Paper account at Fold widths",()=>{
 const browser=source("tests/veto-charts-v109-release-browser.mjs");
 assert.match(browser,/for\(const deviceWidth of \[320,360,375,390,430\]\)/);
 assert.match(browser,/page\.setViewportSize\(\{width:deviceWidth,height:900\}\)/);
 assert.match(browser,/document\.documentElement\.scrollWidth/);
 assert.match(browser,/document\.body\.scrollWidth/);
 assert.match(browser,/\.v75-embedded\[data-v75-forward-paper\]/);
 assert.match(browser,/paperRight<=deviceWidth\+3/);
 assert.match(browser,/geometry\.mobileNavVisible,true/);
 assert.match(browser,/VETO_CHARTS_QA_SCREENSHOTS/);
 assert.match(browser,/await page\.screenshot\(/);
});


test("ambiguous Paper control blocks re-entry before React state commit",()=>{
 const paper=source("src/components/charts/veto-auto-paper-live.tsx");
 const start=paper.indexOf('async function control(action:"START"|"PAUSE"|"RESUME"');
 const begin=paper.indexOf("if(readUnavailable||controlNeedsReviewRef.current){",start);
 const end=paper.indexOf("  // A stale/unknown/risk-halted status",begin);
 assert.ok(start>=0&&begin>start&&end>begin,
  "The actual synchronous pre-RPC safety gate must be present");
 // Execute only the real JS pre-RPC guard; the remaining async TSX control
 // contains SDK/React dependencies and is deliberately not mocked here.
 const gate=new Function("readUnavailable","controlNeedsReviewRef","setError","ru",
  paper.slice(begin,end)+'return "ALLOWED";');
 let message="";
 assert.equal(gate(false,{current:true},value=>{message=value;},false),undefined,
  "A latched ambiguous START must stop before a stale React read");
 assert.match(message,/unverified/i);
 message="";
 assert.equal(gate(true,{current:false},value=>{message=value;},false),undefined,
  "Unknown owner-ledger status must also block mutations");
 assert.match(message,/unverified/i);
 message="";
 assert.equal(gate(false,{current:false},value=>{message=value;},false),"ALLOWED",
  "A verified and reviewed ledger can reach the remaining auth checks");
 assert.equal(message,"");
});


test("Paper mutation requires matching private-ledger identity and committed status",()=>{
 const ownerRun=(id,status,public_observer=false)=>({id,status,public_observer});
 const receipt=(id,status)=>({id,status,mode:"FORWARD_PAPER"});
 const id="6b1d4f23-0b6a-4c2c-b0b3-21293dded302";
 const second="76b3ac98-dffe-49bc-acd8-58461f0dfc9e";
 assert.equal(confirmPaperVirtualControl("START",receipt(id,"RUNNING"),
  [ownerRun(id,"RUNNING")]),id);
 assert.equal(confirmPaperVirtualControl("PAUSE",receipt(id,"PAUSED"),
  [ownerRun(id,"PAUSED")],id),id);
 assert.equal(confirmPaperVirtualControl("RESUME",receipt(id,"RUNNING"),
  [ownerRun(id,"RUNNING")],id),id);
 // The same receipt must not authorize another owner or a public run.
 for(const result of [
  [ownerRun(second,"RUNNING")],
  [ownerRun(id,"RUNNING",true)],
  [ownerRun(id,"PAUSED")],
  [],null,undefined
 ])assert.equal(confirmPaperVirtualControl("START",receipt(id,"RUNNING"),result),null);
 for(const bad of [
  null,[],{},receipt(id,"PAUSED"),
  {...receipt(id,"RUNNING"),mode:"SIMULATED_BACKFILL"},
  {...receipt(id,"RUNNING"),id:"../other"},
  {...receipt(id,"RUNNING"),id:{untrusted:id}}
 ])assert.equal(confirmPaperVirtualControl("START",bad,[ownerRun(id,"RUNNING")]),null);
 assert.equal(confirmPaperVirtualControl("PAUSE",receipt(id,"PAUSED"),
  [ownerRun(id,"PAUSED")],second),null);
 assert.equal(confirmPaperVirtualControl("RESUME",receipt(id,"RUNNING"),
  [ownerRun(id,"RUNNING")]),null);
 assert.equal(confirmPaperVirtualControl("START",receipt(id,"RUNNING"),
  [ownerRun(id,"RUNNING"),ownerRun(id,"RUNNING")]),null);
});

test("Paper mutating RPC stays unverified until the refreshed owner's ledger corroborates it",()=>{
 const paper=source("src/components/charts/veto-auto-paper-live.tsx");
 const helper=source("src/domain/veto-charts-paper-control-confirmation.ts");
 const refreshStart=paper.indexOf("const refresh=useCallback(async(");
 const refreshEnd=paper.indexOf("useEffect(()=>{",refreshStart);
 const refresh=paper.slice(refreshStart,refreshEnd);
 const controlStart=paper.indexOf('async function control(action:"START"|"PAUSE"|"RESUME"');
 const controlEnd=paper.indexOf("async function sendMagicLink()",controlStart);
 const control=paper.slice(controlStart,controlEnd);
 assert.match(paper,/import \{confirmPaperVirtualControl,canRequestPaperVirtualControl\} from "@\/domain\/veto-charts-paper-control-confirmation"/);
 assert.match(refresh,/let verifiedPrivate:BotRun\[\]\|null=null/);
 assert.match(refresh,/verifiedPrivate=personal/);
 assert.match(refresh,/return verifiedPrivate/);
 assert.match(control,/controlInFlightRef\.current=true;[\s\S]*?controlNeedsReviewRef\.current=true;\s*setReadUnavailable\(true\)/);
 assert.match(control,/const verifiedRuns=await refresh\(\)/);
 assert.match(control,/confirmPaperVirtualControl\(action,data,verifiedRuns,id\)/);
 assert.match(control,/if\(!confirmedRunId\)\{/);
 assert.match(control,/if\(!confirmedRunId\)\{[\s\S]*?setReadUnavailable\(true\);\s*return/);
 assert.match(control,/controlNeedsReviewRef\.current=false;\s*setReadUnavailable\(false\);\s*setError\(""\)/);
 assert.match(helper,/run\.public_observer===false/);
});


test("Paper control preflights the CURRENT session before network mutation",()=>{
 const paper=source("src/components/charts/veto-auto-paper-live.tsx");
 const start=paper.indexOf('async function control(action:"START"|"PAUSE"|"RESUME"');
 const end=paper.indexOf("async function sendMagicLink()",start);
 assert.ok(start>0&&end>start);
 const control=paper.slice(start,end);
 const rpc=control.indexOf('supabase.rpc("veto_chart_paper_control"');
 const preflight=control.indexOf('const before=await withPaperReadDeadline(');
 const ownerMatch=control.indexOf('if(before.error||before.data.user?.id!==commandOwner)');
 const sent=control.indexOf("mutationSent=true;");
 assert.ok(preflight>0&&ownerMatch>preflight&&sent>ownerMatch&&rpc>sent,
  "Cannot send a virtual mutation until getUser() matches the owner shown");
 assert.match(control,/if\(formerOwner\.current!==owner\)\{/);
 assert.match(control,/const before=await withPaperReadDeadline\(\s*\(\)=>supabase\.auth\.getUser\(\),12000/);
 assert.match(control,/if\(before\.error\|\|before\.data\.user\?\.id!==commandOwner\)/);
 assert.match(control,/No Paper Bot command was sent/);
 assert.match(control,/if\(!mutationSent\)\{/);
 assert.match(control,/No command was sent; refresh your private ledger/);
 assert.match(control,/mutationSent=true;\s*const \{data,error:failure\}=await withPaperReadDeadline/);
 assert.match(control,/confirmedRunId=confirmPaperVirtualControl\(action,data,verifiedRuns,id\)/);
});


test("only owner-verified B or post-mutation manual review can unlock Paper controls",()=>{
 const paper=source("src/components/charts/veto-auto-paper-live.tsx");
 const begin=paper.indexOf("const refresh=useCallback(async(");
 const end=paper.indexOf("useEffect(()=>{",begin);
 const refresh=paper.slice(begin,end);
 const control=paper.slice(paper.indexOf('async function control(action:"START"|"PAUSE"|"RESUME"'),
  paper.indexOf("async function sendMagicLink()"));
 assert.match(paper,/const controlReviewEpochRef=useRef\(0\)/);
 assert.match(refresh,/const reviewEligibleAtStart=manualReview&&!controlInFlightRef\.current/);
 assert.match(refresh,/const reviewEpochAtStart=controlReviewEpochRef\.current/);
 assert.match(control,/controlReviewEpochRef\.current\+\+;\s*controlNeedsReviewRef\.current=true/);
 assert.match(refresh,/catch\(e\)\{\s*if\(request===generation\.current\)\{[\s\S]*?controlNeedsReviewRef\.current=true;\s*setReadUnavailable\(true\)/);
 const start=refresh.indexOf("if(verifiedPrivate!==null&&!controlInFlightRef.current&&");
 const stop=refresh.indexOf("setReadUnavailable(controlNeedsReviewRef.current)",start);
 assert.ok(start>=0&&stop>start,"gate must come from actual Paper source");
 const gate=new Function("verifiedPrivate","controlInFlightRef","ownerChanged","userId",
  "reviewEligibleAtStart","reviewEpochAtStart","controlReviewEpochRef","controlNeedsReviewRef",
  refresh.slice(start,stop)+"return controlNeedsReviewRef.current;");
 const held=(ledger,busy,changed,user,manual,startedAt,now)=>{
  const latch={current:true};
  return gate(ledger,{current:busy},changed,user,manual,startedAt,{current:now},latch);
 };
 assert.equal(held([],false,false,"A",false,3,3),true,
  "silent poll cannot release an uncertain command");
 assert.equal(held(null,false,false,"A",true,3,3),true,
  "missing private ledger cannot authorize a control");
 assert.equal(held([],true,false,"A",true,3,3),true,
  "in-flight command blocks manual review");
 assert.equal(held([],false,false,"A",true,2,3),true,
  "old manual review epoch cannot release a newer mutation");
 assert.equal(held([],false,false,"A",true,3,3),false,
  "verified manual review after the mutation can unlock");
 assert.equal(held([{id:"run"}],false,false,"A",true,3,3),false,
  "nonempty verified private ledger can also be reviewed");
 assert.equal(held([],false,true,"B",false,2,3),false,
  "new authenticated owner B unlocks only after B private ledger verifies");
 assert.equal(held(null,false,true,"B",false,2,3),true,
  "new owner is blocked before any B private ledger verification");
 assert.equal(held(null,false,true,null,false,2,3),true,
  "sign-out and public-only reads never unlock");
 assert.equal(held([],true,true,"B",false,2,3),true,
  "new owner cannot bypass another in-flight command");
});

test("failed Paper owner read latches synchronously before React state update",()=>{
 const paper=source("src/components/charts/veto-auto-paper-live.tsx");
 const refreshStart=paper.indexOf("const refresh=useCallback(async(");
 const refreshEnd=paper.indexOf("useEffect(()=>{",refreshStart);
 const refresh=paper.slice(refreshStart,refreshEnd);
 const catchStart=refresh.indexOf("}catch(e){");
 const guardStart=refresh.indexOf("if(request===generation.current){",catchStart);
 const latch=refresh.indexOf("controlNeedsReviewRef.current=true;",guardStart);
 const setUnavailable=refresh.indexOf("setReadUnavailable(true);",latch);
 assert.ok(catchStart>=0&&guardStart>catchStart&&latch>guardStart&&
  setUnavailable>latch,"error path must latch before asynchronous React update");
 const guardedCode=refresh.slice(guardStart,setUnavailable+
  "setReadUnavailable(true);".length)+"}";
 const handle=new Function("request","generation","controlNeedsReviewRef",
  "setReadUnavailable",guardedCode);
 let state=false,latchRef={current:false};
 handle(7,{current:7},latchRef,value=>{state=value;});
 assert.equal(latchRef.current,true,"read failure must synchronously lock commands");
 assert.equal(state,true,"read failure must render unavailable state");
 state=false;latchRef={current:false};
 handle(7,{current:8},latchRef,value=>{state=value;});
 assert.equal(latchRef.current,false,"superseded request must not lock a new owner");
 assert.equal(state,false,"superseded request must not overwrite new owner UI");
});


test("Paper owner transition revokes controls synchronously before exposing the new owner",()=>{
 const paper=source("src/components/charts/veto-auto-paper-live.tsx");
 const a=paper.indexOf("const refresh=useCallback(async("),b=paper.indexOf("useEffect(()=>{",a);
 const refresh=paper.slice(a,b);
 const start=refresh.indexOf("if(ownerChanged){");
 const stop=refresh.indexOf("setOwner(userId);",start);
 assert.ok(start>=0&&stop>start);
 const fn=new Function("ownerChanged","userId","formerOwner",
  "controlReviewEpochRef","controlNeedsReviewRef","setReadUnavailable",
  "setRuns","setSelected","setPicked",
  refresh.slice(start,stop));
 let owner={current:"A"},epoch={current:4},latch={current:false};
 let unavailable=false,runs=[{id:"A_private"}],selected="A_private",picked="fill_A";
 fn(true,"B",owner,epoch,latch,value=>{unavailable=value;},
  value=>{runs=value;},value=>{selected=value;},value=>{picked=value;});
 assert.equal(owner.current,"B");
 assert.equal(epoch.current,5);
 assert.equal(latch.current,true,"must block before B dashboard starts");
 assert.equal(unavailable,true,"cannot preserve A's verified state");
 assert.deepEqual(runs,[],"A's private ledger must disappear");
 assert.equal(selected,"observer");
 assert.equal(picked,null);
 assert.match(paper,/if\(verifiedPrivate!==null&&!controlInFlightRef\.current&&/);
 const callback=paper.slice(paper.indexOf("supabase.auth.onAuthStateChange((event,session)=>"),
  paper.indexOf("subscription.unsubscribe();"));
 assert.match(callback,/formerOwner\.current=null;\s*controlReviewEpochRef\.current\+\+;[\s\S]*?controlNeedsReviewRef\.current=true;\s*setRuns\(\[\]\)/);
});

test("Paper START cannot run under a new owner before B ledger verification",()=>{
 const paper=source("src/components/charts/veto-auto-paper-live.tsx");
 const start=paper.indexOf('async function control(action:"START"|"PAUSE"|"RESUME"');
 const end=paper.indexOf("async function sendMagicLink()",start);
 const control=paper.slice(start,end);
 const begin=control.indexOf("if(formerOwner.current!==owner){");
 // Execute only the synchronous identity/latch preflight. The later
 // canRequestPaperVirtualControl permission guard has its own contract test
 // and is intentionally excluded from this dependency-free function.
 const stop=control.indexOf("  // A stale/unknown/risk-halted status",begin);
 assert.ok(start>=0&&end>start&&begin>=0&&stop>begin);
 const preflight=new Function("formerOwner","owner","controlNeedsReviewRef",
  "readUnavailable","setReadUnavailable","setError","ru",
  control.slice(begin,stop)+'return "ALLOWED";');
 const check=(last,rendered,latched,stale)=>{
  let error="",unavailable=false;
  const result=preflight({current:last},rendered,{current:latched},stale,
   v=>{unavailable=v;},v=>{error=v;},false);
  return {result,error,unavailable};
 };
 const switched=check("A","B",false,false);
 assert.equal(switched.result,undefined,"stale owner's UI must not send START");
 assert.equal(switched.unavailable,true,"mismatched owners must be marked unverified");
 const pending=check("B","B",true,false);
 assert.equal(pending.result,undefined,
  "even a matching rendered B owner cannot act before B's private ledger verifies");
 assert.match(pending.error,/unverified/i);
 const ready=check("B","B",false,false);
 assert.equal(ready.result,"ALLOWED",
  "only verified new owner may proceed to the separately checked auth/RPC path");
});


test("embedded Paper transport types and valuation agree on SQL numeric strings",()=>{
 const paper=source("src/components/charts/veto-auto-paper-live.tsx");
 const valuation=source("src/domain/veto-charts-paper-valuation.ts");
 const packageFile=JSON.parse(source("package.json"));
 assert.match(paper,/type PaperNumeric=number\|string/);
 assert.match(paper,/last_decision\?:string\|null;last_reason\?:string\|null/);
 assert.match(paper,/pnl_usd:PaperNumeric\|null/);
 assert.match(paper,/const valuation=assessVetoPaperValuation\(run,valuationNow\)/);
 assert.match(valuation,/const paperNumber=\(value:unknown\):number\|null/);
 assert.match(valuation,/typeof value==="string"&&!value\.trim\(\)/);
 assert.match(valuation,/if\(initial===null\|\|initial<=0\|\|equity===null\|\|qty===null/);
 assert.ok(packageFile.scripts["test:charts-ux-staging"].includes(
  "tests/veto-charts-paper-valuation-freshness.test.mjs"),
  "real numeric SQL valuation tests must be part of mandatory staging gate");
});


test("Paper owner control UI never resumes an unknown or risk-halted server status",()=>{
 const paper=source("src/components/charts/veto-auto-paper-live.tsx");
 const helper=source("src/domain/veto-charts-paper-control-confirmation.ts");
 const packageFile=JSON.parse(source("package.json"));
 assert.match(paper,/import \{confirmPaperVirtualControl,canRequestPaperVirtualControl\} from "@\/domain\/veto-charts-paper-control-confirmation"/);
 assert.match(paper,/if\(!canRequestPaperVirtualControl\(action,id,runs\)\)\{/);
 assert.match(paper,/const action=run\.status==="RUNNING"\?"PAUSE":run\.status==="PAUSED"\?"RESUME":null/);
 assert.match(paper,/if\(action\)void control\(action,run\.id\)/);
 assert.match(paper,/disabled=\{busy\|\|readUnavailable\|\|!\["RUNNING","PAUSED"\]\.includes\(run\.status\)\}/);
 assert.match(paper,/ru\?"Проверить статус бота":"Review bot status"/);
 assert.doesNotMatch(paper,/control\(run\.status==="RUNNING"\?"PAUSE":"RESUME",run\.id\)/);
 assert.match(helper,/export function canRequestPaperVirtualControl\(/);
 assert.match(helper,/const sameId=verifiedPrivateRuns\.filter\(run=>run\.id===requestedRunId\)/);
 assert.ok(packageFile.scripts["test:charts-ux-staging"].includes(
  "tests/veto-charts-paper-control-state.test.mjs"),
  "native owner-status tests must execute in release staging");
});


test("Paper settings use genuine accessible fieldsets instead of button-containing labels",()=>{
 const paper=source("src/components/charts/veto-auto-paper-live.tsx");
 const start=paper.indexOf('{settings&&<div className="v75-shade"');
 const end=paper.indexOf('{authDialog&&<div className="v75-shade"',start);
 assert.ok(start>0&&end>start,"Paper settings dialog must exist");
 const dialog=paper.slice(start,end);
 assert.equal((dialog.match(/<fieldset className="v75-select-group">/g)||[]).length,3,
  "market, strategy and risk are three native button groups");
 assert.equal((dialog.match(/<legend>/g)||[]).length,3);
 assert.equal((dialog.match(/<\/fieldset>/g)||[]).length,3);
 assert.match(dialog,/<legend>\{ru\?"Рынок":"Market"\}<\/legend>/);
 assert.match(dialog,/<legend>\{ru\?"Стратегия":"Strategy"\}<\/legend>/);
 assert.match(dialog,/<legend>\{ru\?"Уровень риска":"Risk mode"\}<\/legend>/);
 assert.match(dialog,/className="v75-choice v75-risk-choice"/);
 assert.match(dialog,/aria-pressed=\{risk===r\}/);
 for(const label of dialog.match(/<label\b[\s\S]*?<\/label>/g)||[])
  assert.doesNotMatch(label,/<button\b/,
   "interactive buttons inside a form label are semantically invalid");
 assert.match(dialog,/<label><span>\{ru\?"Виртуальный стартовый баланс USD"/);
});

test("Fold risk selection is a single full-width touch-sized choice per row",()=>{
 const paperCss=source("src/components/charts/veto-auto-paper-live.css");
 const riskCss=paperCss.slice(paperCss.indexOf("/* Fold-width risk selector:"));
 assert.match(paperCss,/\.v75-drawer \.v75-select-group>legend\{/);
 assert.match(riskCss,/@media\(max-width:480px\)/);
 assert.match(riskCss,/\.v75-risk-choice\{[\s\S]*?grid-template-columns:minmax\(0,1fr\)/);
 assert.match(riskCss,/\.v75-risk-choice>button\{[\s\S]*?min-height:50px/);
 assert.match(riskCss,/\.v75-risk-choice>button b\{[\s\S]*?overflow-wrap:anywhere/);
 const browser=source("tests/veto-charts-v109-release-browser.mjs");
 assert.match(browser,/const settings=page\.locator\('\[data-v75-forward-paper\] \.v75-drawer\[role="dialog"\]'\)/);
 assert.match(browser,/for\(const deviceWidth of \[320,360,375,390,430\]\)/);
 assert.match(browser,/paper-risk-settings-"\+deviceWidth\+"\.png"/);
 assert.doesNotMatch(browser,/await settings\.locator\("\.v75-activate"\)\.click\(\)/);
});

test("Paper bot frontstage uses human-readable language and keeps research IDs in accessible details",()=>{
 const paper=source("src/components/charts/veto-auto-paper-live.tsx");
 const css=source("src/components/charts/veto-auto-paper-live.css");
 assert.match(paper,/data-paper-diagnostics="optional"/);
 assert.match(paper,/<details className="v75-engine-technical"/);
 assert.match(paper,/<summary>\{ru\?"Техническая диагностика и метод":"Technical diagnostics and method"\}/);
 assert.match(paper,/<code>\{run&&hypothesis\?hypothesis\.id:"—"\}<\/code>/);
 assert.match(paper,/VETO \/ PAPER ENGINE · FORWARD ONLY · RESEARCH ADAPTER/);
 assert.match(paper,/What the Paper Bot decision shows/);
 assert.match(paper,/Venue, contract type and strategy timeframe are not certified/);
 assert.match(paper,/No server record received yet · no results available/);
 assert.doesNotMatch(paper,/hypothesis\.id\+" · "/);
 assert.doesNotMatch(paper,/<span className="v75-engine-build">FORWARD ONLY/);
 assert.match(css,/\.v75-engine-technical summary\{[\s\S]*?min-height:48px/);
 assert.match(css,/\.v75-engine-technical summary:focus-visible\{/);
 assert.match(css,/\.v75-engine-technical-body code\{[\s\S]*?overflow-wrap:anywhere/);
 // Server-side forward paper execution cannot be changed by a disclosure.
 assert.match(paper,/supabase\.rpc\("veto_chart_paper_control"/);
 assert.match(paper,/confirmPaperVirtualControl\(action,data,verifiedRuns,id\)/);
});
