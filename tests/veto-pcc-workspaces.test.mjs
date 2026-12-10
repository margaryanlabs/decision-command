import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {accountHref,readAccountTab,safeAuthReturn,readAccountRun,readBotMode} from "../src/domain/veto-charts-account-route.ts";
import {RENAISSANCE_WORKSPACES} from "../src/domain/veto-charts-workspaces.ts";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
test("workspaces is a safe account tab, never an execution or redirect authority",()=>{
 assert.equal(accountHref("workspaces"),"/account?view=workspaces");
 assert.equal(readAccountTab("?view=workspaces"),"workspaces");
 assert.equal(readAccountTab("?view=workspaces&view=bots"),"overview");
 assert.equal(readAccountRun("?view=workspaces&run=other"),null);
 assert.equal(readBotMode("?view=workspaces&mode=live"),"paper");
 assert.equal(safeAuthReturn("/login","?returnTo=%2Faccount%3Fview%3Dworkspaces%26mode%3Dlive"),"/account?view=workspaces");
 assert.equal(safeAuthReturn("/login","?returnTo=https%3A%2F%2Fevil.example"),"/account");
});
test("workspace navigation reuses routes, preserves private access boundaries and no checkout",()=>{
 const ui=read("src/components/charts/veto-personal-workspaces.tsx");
 const account=read("src/components/charts/veto-charts-account.tsx");
 const command=read("src/components/charts/veto-charts-member-command.tsx");
 assert.match(account,/id:"workspaces"/);
 assert.match(account,/tab==="workspaces"\?<VetoPersonalWorkspaces/);
 assert.match(command,/onSection\("workspaces"\)/);
 assert.match(ui,/chartsProductSite && emailMember && helix/);
 assert.equal(RENAISSANCE_WORKSPACES.helix+"?mode=paper","/helix-private?mode=paper");
 assert.match(ui,/\{helixEntry\?<a className="vi-action" href=\{href\(RENAISSANCE_WORKSPACES\.helix\+"\?mode=paper"\)\}/);
 assert.match(ui,/Personal memory sharing is not connected yet/);
 assert.doesNotMatch(ui,/mode=live|\/billing|fetch\(|localStorage|sessionStorage/);
 for(const section of ["watchlist","cloud","journal"])assert.ok(ui.includes('onSection("'+section+'")'));
});

test("AI workspace distinguishes navigation from dialogue permission",()=>{
 const ui=read("src/components/charts/veto-personal-workspaces.tsx");
 assert.match(ui,/const aiEntry=decisionAiNavigationAvailable\(chartsProductSite,import.meta.env\["VITE_CHARTS_REVIEW"\]\)/);
 assert.equal(RENAISSANCE_WORKSPACES.ai,"/veto-ai");
 assert.match(ui,/\{aiEntry&&<a className="vi-action" href=\{href\(RENAISSANCE_WORKSPACES\.ai\)\} referrerPolicy="no-referrer"/);
 assert.match(ui,/\{aiEntry&&emailMember&&<button/);
 assert.match(ui,/Dialogue requires separate access verification/);
});
