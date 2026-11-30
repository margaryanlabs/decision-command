import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
test("personal account uses a scoped theme layer and real active page",()=>{
 const account=read("src/components/charts/veto-charts-account.tsx");
 const css=read("src/components/charts/veto-pcc-premium.css");
 assert.ok(account.indexOf('import "./veto-pcc-premium.css"')>account.indexOf('import "./veto-responsive-account.css"'));
 assert.match(account,/data-v111-member-shell data-pcc-premium/);
 assert.match(account,/shell.sections\[tab\]/);
 assert.match(css,/button\[aria-current="page"\]/);
 assert.match(css,/--vc172-bg:var\(--vi-bg\)/);
 assert.match(css,/:root\[data-veto-appearance="light"\]/);
 assert.match(css,/\.vi-member-select:not\(\[open\]\)>nav\{display:none\}/);
 assert.match(css,/padding-block-end:max\(24px,env\(safe-area-inset-bottom\)\)/);
 assert.match(css,/prefers-reduced-motion:reduce/);
 assert.match(css,/overflow-x:auto;overscroll-behavior-x:contain/);
 assert.doesNotMatch(css,/^:root\s*\{/m);
});
