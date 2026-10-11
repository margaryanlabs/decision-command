import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
import {resolve} from "node:path";
const load=(p)=>readFileSync(resolve(process.cwd(),p),"utf8");
const route=load("src/routes/research-terminal.tsx");
const ui=load("src/components/research/unified-research-terminal.tsx");
const css=load("src/components/research/unified-research-terminal.css");
const nav=load("src/components/research/research-section-nav.tsx");
const publicNav=load("src/components/public/public-nav.tsx");

test("VETO Research Terminal is a real route in the existing shell and not a separate fabricated application",()=>{
  assert.match(route,/createFileRoute\("\/research-terminal"\)/);
  assert.match(route,/<PublicNav\s*\/>/);
  assert.match(route,/<ResearchSectionNav\s*\/>/);
  assert.match(route,/<UnifiedResearchTerminal\s*\/>/);
});
test("six switching workspaces share existing scientific engines instead of a fake UI",()=>{
  for(const id of ["overview","market","discovery","prospective","factory","governance"])
    assert.match(ui,new RegExp('"'+id+'"'));
  for(const name of ["ResearchSourceAtlas","CrossAssetResearchMr02","ProspectiveResearchMr05","AlphaFactoryConsole","AlphaFactoryAutomation"])
    assert.ok(ui.includes("<"+name));
  assert.match(ui,/role="tablist"/);
  assert.match(ui,/aria-selected=/);
  assert.match(ui,/role="tabpanel"/);
});
test("no hidden trading authority or made-up scientific alpha in new research entrypoint",()=>{
  assert.match(ui,/projectMr05\(/);
  assert.match(ui,/usePublicEvidence/);
  assert.match(ui,/MISSING_ENV|UNTRUSTED|CONNECTING/);
  assert.match(ui,/OBSERVE ≠ EXECUTE/);
  assert.doesNotMatch(ui,/Math\.random|setInterval\(|generateSynthetic|paperOrder\(|placeOrder\(/);
  assert.doesNotMatch(ui,/100% WIN|PROVEN ALPHA|guaranteed returns/i);
  assert.match(ui,/report\.completeWindows/);
});
test("research app navigation has unified entry while retaining existing destinations",()=>{
  assert.match(nav,/to:"\/research-terminal"/);
  assert.match(nav,/to:"\/research-ops"/);
  assert.match(nav,/to:"\/research-discovery"/);
  assert.match(nav,/to:"\/research-prospective"/);
  assert.match(publicNav,/to:\s*"\/research-terminal"/);
});
test("research terminal uses scoped styles, keyboard focus, responsive layouts and motion safety",()=>{
  assert.match(css,/\.vrt-layout/);
  assert.match(css,/\.vrt-sidebar/);
  assert.match(css,/:focus-visible/);
  assert.match(css,/@media\(max-width:900px\)/);
  assert.match(css,/@media\(max-width:600px\)/);
  assert.match(css,/prefers-reduced-motion/);
});
