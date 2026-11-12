import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");

test("Eye Lite has a dedicated public Charts route with the original sourced globe", () => {
  const route = read("src/routes/eye-lite.tsx");
  const page = read("src/components/charts/veto-eye-lite.tsx");
  assert.match(route, /createFileRoute\("\/eye-lite"\)/);
  assert.match(page, /<VetoWorldEye[^>]+publicMode\s*\/>/);
  assert.match(page, /VETO EYE LITE/);
  assert.doesNotMatch(page, /service_role|serviceRole|getSession\(|placeOrder\(|createOrder\(|submitOrder\(/i);
});

test("Eye Lite is reachable from both landing and trading terminal headers", () => {
  assert.match(read("src/components/charts/veto-charts-v86-landing.tsx"), /Link to="\/eye-lite" className="vc86-eye-lite-link"/);
  assert.match(read("src/components/charts/veto-terminal-v18.tsx"), /Link to="\/eye-lite" className="v18-eye-lite-link"/);
  assert.match(read("src/components/charts/veto-eye-lite.tsx"), /Link to="\/veto-charts"/);
});

test("Eye Lite stays source-backed and has a dedicated responsive black theme", () => {
  const page = read("src/components/charts/veto-eye-lite.tsx");
  const css = read("src/components/charts/veto-eye-lite.css");
  const world = read("src/components/world/veto-world-eye.tsx");
  const feeds = read("src/components/world/use-world-events.ts");
  assert.match(page, /publicMode/);
  assert.match(world, /WorldPolicyDesk/);
  assert.match(world, /EyeEventRadar/);
  assert.match(feeds, /getPublicWorldObservations/);
  assert.match(css, /background:#000!important/);
  assert.match(css, /prefers-reduced-motion:reduce/);
  assert.match(css, /max-width:390px/);
  assert.doesNotMatch(page, /guaranteed|profit probability|live order/i);
});
