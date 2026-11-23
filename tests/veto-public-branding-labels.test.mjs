import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
const read = name => readFileSync(new URL("../" + name, import.meta.url), "utf8");
const story = read("src/lib/veto-landing-scene-copy.ts");
const helix = read("src/components/charts/veto-helix-kinetic-story.tsx");
const scenes = read("src/components/charts/veto-landing-product-scenes.tsx");
const graphics = read("src/components/charts/veto-kinetic-intelligence.tsx");
const landing = read("src/components/charts/veto-charts-v86-landing.tsx");

test("marketing across the 16 locales foregrounds VETO Bots rather than Paper", () => {
  const titles = [...story.matchAll(/^\s+paperTitle: "([^"]*)",/gm)].map(x => x[1]);
  const buttons = [...story.matchAll(/^\s+configurePaper: "([^"]*)",/gm)].map(x => x[1]);
  const helixBodies = [...story.matchAll(/^\s+helixBody: "([^"]*)",/gm)].map(x => x[1]);
  assert.equal(titles.length, 16);
  assert.equal(buttons.length, 16);
  assert.equal(helixBodies.length, 16);
  for (const value of [...titles, ...buttons, ...helixBodies]) {
    assert.doesNotMatch(value, /paper/i);
  }
  assert.match(titles[0], /VETO Bots/);
  assert.match(buttons[0], /VETO Bots/);
  assert.doesNotMatch(landing, /Paper Bot/);
  assert.match(landing, /VETO Bots · Testing/);
});

test("HELIX demonstration remains explicitly illustrative, not fake live execution", () => {
  assert.doesNotMatch(helix, /PAPER PATH OPEN|PAPER ДОСТУПЕН|PAPER \/ SIMULATION/);
  assert.match(helix, /No real order is placed/);
  assert.match(helix, /VIRTUAL TEST · NO LIVE ORDER/);
  assert.match(scenes, /HISTORICAL STRATEGY TEST · VIRTUAL/);
  assert.match(scenes, /virtual fills and assumptions, not exchange executions/);
  assert.match(scenes, /Public Strategy Research observation/);
  assert.match(graphics, /RESEARCH PATH · ILLUSTRATIVE/);
  assert.doesNotMatch(graphics, /PAPER PATH · ILLUSTRATIVE/);
});
