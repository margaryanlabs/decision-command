import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
function verify(m,css,ai,p,check){
check(m.includes('useState<Mode>("FOLLOW")'),"follow default");
check(m.includes('if(snapshot.status!=="READY_LOCAL")return;setPinned(snapshot);'),"pin only ready snapshot");
check(m.includes('mode==="PIN"&&pinned?pinned:snapshot'),"pin does not follow active chart");
check(m.includes('key={mode+":"+requestKey}'),"reference identity reset");
check(m.includes('const [asset,setAsset]=useState<Asset|null>(null)'),"no implicit asset");
check(m.includes('else setPinned(null)')&&m.includes('if(next!=="INDEPENDENT")setAsset(null)'),"retire on mode change");
check(m.includes('replaying?<p role="status">'),"independent blocked in replay");
check(m.includes('<VetoAiDialogue ru={ru} initialAsset={asset} embedded/>'),"reuse existing dialogue");
check(!m.includes('fetch(')&&!m.includes('localStorage'),"no second transport or storage");
check(p.includes('key={copilotOwnerKey+":"+(context.replaying?"replay":"live")+":"+copilotPointNonce}'),"owner, live/replay and point selection remount");
check(p.includes('copilotOwnerKey="guest"'),"guest context has explicit owner boundary");
check(p.includes("<VetoCopilotObserver key={copilotOwnerKey}"),"observer session retires on owner change");
check(p.includes("<VetoCopilotWatchIntent key={copilotOwnerKey}"),"watch draft and server handoff retire on owner change");
check(p.includes("<VetoCopilotResearchSession key={copilotOwnerKey}"),"research session remains owner scoped");
check(p.includes('open&&copilotProjection&&'),"open-only mount");
check(ai.includes('embedded=false')&&ai.includes('const Root=embedded?"section":"main";'),"optional embedding preserves normal route");
check(ai.includes('external_planner:false')&&ai.includes('consent_to_store:true'),"existing dialogue constraints remain");
check(css.includes('.vai[data-vai-embedded=true] .vai-layout')&&css.includes('min-height:0'),"scoped narrow dock styles");
check(css.includes('.vai[data-vai-embedded=true] .vai-composer{position:static'),"no nested sticky composer");
}
const paths=["src/components/charts/veto-copilot-modes.tsx","src/components/charts/veto-copilot-modes.css","src/components/ai/veto-ai-dialogue.tsx","src/components/charts/veto-charts-context-panel.tsx"];
test("COP-003B source contract",()=>{const [m,css,ai,p]=paths.map(path=>readFileSync(new URL("../"+path,import.meta.url),"utf8"));verify(m,css,ai,p,(ok,label)=>assert.ok(ok,label));});
