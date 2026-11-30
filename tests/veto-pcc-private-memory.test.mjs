import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = p => readFileSync(new URL("../"+p, import.meta.url), "utf8");
test("PCC journal reuses owner-bound existing server memory without chart write context", () => {
 const account=read("src/components/charts/veto-charts-account.tsx");
 const memory=read("src/components/charts/veto-charts-prospective-memory.tsx");
 assert.match(account, /data-pcc-private-memory>[\s\S]*?<VetoChartsProspectiveMemory ownerId=\{member.user.id\} ru=\{ru\}\/>[\s\S]*?<VetoChartsPaperJournal/);
 assert.match(memory, /const readOnly = context === undefined/);
 assert.match(memory, /if \(!context \|\| !captureSupported/);
 assert.match(memory, /if \(readOnly \|\| !writeEnabled/);
 assert.match(memory, /ownerId !== undefined && verifiedOwner !== ownerId/);
 assert.match(memory, /after\?\.data.user\?\.id !== verifiedOwner/);
 assert.match(memory, /fetch\("\/api\/charts-memory"/);
 assert.match(memory, /\{!readOnly && <button type="button" disabled=\{!writeEnabled/);
});
