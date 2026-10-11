import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { safePrivateDestination } from "../src/domain/private-access-routing.ts";

const file = path => readFileSync(new URL("../"+path, import.meta.url), "utf8");

test("post-login navigation accepts local private destinations only", () => {
  for (const path of ["/app","/portfolio","/bots","/behavior-memory","/terminal/BTC","/risk"]) {
    assert.equal(safePrivateDestination(path),path);
  }
  for (const unsafe of [null,"","https://attacker.test","//attacker.test","/\\attacker","/auth","/api/check","/onboarding","/app?next=evil","/app#fragment","/../auth","/foo//bar","javascript:alert(1)"]) {
    assert.equal(safePrivateDestination(unsafe),"/app",String(unsafe));
  }
});

test("guest private route remains guarded while offering a real destination-aware sign-in",()=>{
  const gate=file("src/components/system/private-access-gateway.tsx");
  const shell=file("src/routes/_shell.tsx");
  const auth=file("src/routes/auth.tsx");
  assert.match(shell,/if \(!auth\.authenticated\)/);
  assert.match(shell,/PrivateAccessGateway pathname=\{pathname\}/);
  assert.match(gate,/search=\{\{ mode: "signin", next: destination \}\}/);
  assert.match(auth,/safePrivateDestination\(next\)/);
  assert.match(auth,/mode === "signin" \? undefined : 12/);
  assert.doesNotMatch(gate,/Math\.random\(|simulatedQuote|mockSignal/);
});

test("public worker and market statuses are distinct, anonymous diagnostics are reachable",()=>{
  const status=file("src/routes/system-status.tsx");
  const market=file("src/data/intelligence/use-market-state.ts");
  const banner=file("src/components/system/workspace-runtime-banner.tsx");
  const callout=file("src/components/system/dependency-status-callout.tsx");
  assert.match(status,/createFileRoute\("\/system-status"\)/);
  assert.match(status,/useRuntimeHealth\(\)/);
  assert.match(status,/useMarketState\(\)/);
  assert.match(status,/market\.trustedBySymbol\[symbol\] === true/);
  assert.match(status,/Historical record only/);
  assert.match(market,/evidenceFresh\(row\.event_ts/);
  assert.match(banner,/detailsTo=\{publicRoute \? "\/system-status" : "\/runtime"\}/);
  assert.match(callout,/to=\{detailsTo\}/);
});
