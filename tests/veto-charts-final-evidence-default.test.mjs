import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {dirname,resolve} from "node:path";
import {fileURLToPath} from "node:url";

const root=resolve(dirname(fileURLToPath(import.meta.url)),"..");
const src=(p)=>readFileSync(resolve(root,p),"utf8");
const panel=src("src/components/charts/veto-charts-context-panel.tsx");
const css=src("src/components/charts/veto-charts-final-evidence-default.css");
const charts=src("src/components/charts/veto-charts-experience.tsx");

test("Evidence opens without selecting a line and shows observed chart context",()=>{
 assert.match(panel,/tab === "evidence" &&\s*\(selected \? \(/);
 assert.match(panel,/data-veto-evidence-default/);
 assert.match(panel,/context\.symbol/);
 assert.match(panel,/context\.interval\.toUpperCase\(\)/);
 assert.match(panel,/context\.result\.lastCloseTime/);
 assert.match(panel,/context\.result\.status/);
 assert.match(panel,/context\.result\.rows\.length/);
 assert.doesNotMatch(panel,/Выберите линию или зону/);
 assert.match(panel,/import "\.\/veto-charts-final-evidence-default\.css";/);
});

test("Evidence cannot claim a verified prediction when source is absent or replaying",()=>{
 assert.match(panel,/data-source-ready=\{ready \? "true" : "false"\}/);
 assert.match(panel,/ready && typeof context\.result\.lastCloseTime === "number"/);
 assert.match(panel,/Number\.isFinite\(context\.result\.lastCloseTime\)/);
 assert.match(panel,/replaying/);
 assert.match(panel,/не доказывает торгового преимущества/);
 assert.match(panel,/Воспроизведение не является ранее записанным прогнозом/);
 assert.match(panel,/Missing evidence is never invented/);
 assert.doesNotMatch(css,/background:\s*#[0-9a-fA-F]{3,8}\s*;\s*position:fixed/);
});

test("Object drill-down remains actionable, as-of-filtered, and mobile accessible",()=>{
 assert.match(panel,/object\.confirmedAt<=context\.asOf/);
 assert.match(panel,/object\.state!=="CANDIDATE"/);
 assert.match(panel,/object\.state!=="BROKEN"/);
 assert.match(panel,/onClick=\{\(\)=>onSelect\(object\.id\)\}/);
 assert.match(panel,/data-evidence-passport=\{selected\.id\}/);
 assert.match(charts,/onSelect=\{inspect\}/);
 assert.match(css,/min-height:45px/);
 assert.match(css,/@media\(max-width:440px\)/);
 assert.doesNotMatch(css,/\.v10-chart\s*\{/);
});
