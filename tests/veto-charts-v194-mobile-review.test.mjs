import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {dirname,resolve} from "node:path";
import {fileURLToPath} from "node:url";

const root=resolve(dirname(fileURLToPath(import.meta.url)),"..");
const src=(path)=>readFileSync(resolve(root,path),"utf8");

test("V194 chart polish is scoped, imported last, and keeps focus mode unobstructed",()=>{
  const chart=src("src/components/charts/veto-charts-experience.tsx");
  const css=src("src/components/charts/veto-charts-v194-mobile-clarity.css");
  assert.match(chart,/import "\.\/veto-charts-v167-market-overview\.css";\s*import "\.\/veto-charts-v194-mobile-clarity\.css";/);
  assert.match(css,/@media \(max-width:700px\)/);
  assert.match(css,/\.v10-workspace\[data-theme\] \.v10-main/);
  assert.match(css,/\.is-focused \.v10-main/);
  assert.match(css,/safe-area-inset-bottom/);
  assert.match(css,/\.v85-mobile-tools > button span/);
  assert.doesNotMatch(css,/\.v10-chart\s*\{/);
});

test("V194 Paper ledger retains real server data and labels all six mobile cells",()=>{
  const paper=src("src/components/charts/veto-auto-paper-live.tsx");
  const css=src("src/components/charts/veto-auto-paper-v194-mobile-ledger.css");
  assert.match(paper,/import "\.\/veto-auto-paper-v194-mobile-ledger\.css";/);
  const ledger=paper.split("<tbody>{run.fills.map")[1]?.split("</tbody>")[0]??"";
  assert.equal((ledger.match(/data-label=/g)??[]).length,6);
  assert.match(paper,/<tbody>\{run\.fills\.map\(f=>/);
  assert.match(ledger,/\{f\.reason\}/);
  assert.match(ledger,/\{fmt\(f\.modeled_price\)\}/);
  assert.match(ledger,/\{fmt\(f\.pnl_usd\)\}/);
  assert.match(css,/content:attr\(data-label\)/);
  assert.match(css,/\.v75-scroll-x thead/);
  assert.match(css,/clip-path:inset\(50%\)/);
});

test("V194 server log remains selected from recorded run ticks with mobile wrapping",()=>{
  const paper=src("src/components/charts/veto-auto-paper-live.tsx");
  const css=src("src/components/charts/veto-auto-paper-v194-mobile-ledger.css");
  assert.match(paper,/run\?\.ticks\.slice\(0,30\)\.map/);
  assert.match(paper,/\{t\.reason\}/);
  assert.match(css,/\.v75-log span/);
  assert.match(css,/overflow-wrap:anywhere/);
  assert.match(css,/\.v75-log strong\s*\{\s*display:block;/);
});
