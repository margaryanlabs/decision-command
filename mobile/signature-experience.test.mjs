import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const src=name=>readFileSync(new URL("./src/"+name,import.meta.url),"utf8");
test("shared research visual rules cover all three workspaces",()=>{const css=src("signature-theme.css");assert.ok(css.includes(":is(.live-dialogue,.charts-workspace,.personal-workspace) .vai-research-grid"));assert.ok(css.includes(".vai-vol-track>span"));assert.ok(css.includes(".vai-level-row"))});
test("signature animations are state-bound and reduced-motion safe",()=>{const css=src("signature-theme.css");assert.ok(css.includes(".observer-pulse[data-observer-state=CHART_READY]::after"));assert.ok(css.includes(".signature-core[data-state=waiting]::before"));assert.ok(css.includes("prefers-reduced-motion:reduce"));assert.ok(css.includes(".pane-slot[hidden]"));assert.ok(src("signature-core.jsx").includes("no progress estimate"))});
test("evidence citation focuses a receipt rather than arbitrary page region",()=>{const s=src("live-dialogue.jsx");assert.ok(s.includes("data-evidence-number"));assert.ok(s.includes("target.focus({preventScroll:true})"));assert.ok(s.includes("tabIndex={-1}"))});
