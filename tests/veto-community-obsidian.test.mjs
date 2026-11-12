import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const theme=read("src/components/charts/veto-community-obsidian.css");
const app=read("src/components/charts/veto-charts-community.tsx");
const moderation=read("src/components/charts/veto-community-moderation.tsx");

function rgb(hex){
  const n=parseInt(hex.slice(1),16);
  return [(n>>16)&255,(n>>8)&255,n&255].map(v=>{
    const c=v/255;return c<=0.04045?c/12.92:((c+0.055)/1.055)**2.4;
  });
}
const luminosity=hex=>rgb(hex).reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0);
function contrast(a,b){
  const l1=luminosity(a),l2=luminosity(b);
  return (Math.max(l1,l2)+.05)/(Math.min(l1,l2)+.05);
}
test("Community colors are neutral Obsidian with one quiet oxblood accent",()=>{
  assert.match(theme,/--vc-bg:#080a0d/);
  assert.match(theme,/--vc-panel:#121417/);
  assert.match(theme,/--vc-brand:#a04e5a/);
  assert.ok(contrast("#eef0f1","#080a0d")>14,"Reading text must remain high-contrast");
  assert.ok(contrast("#a0a5ad","#121417")>6,"Secondary text must be readable");
  assert.doesNotMatch(theme,/#ff553d|#ff00ff|#ffcf40/i);
});
test("Brand glass stays on chrome, not over prices or research prose",()=>{
  assert.match(theme,/\.vcom-header\s*\{/);
  assert.match(theme,/backdrop-filter:blur\(16px\)/);
  assert.match(theme,/\.vcom-idea-card\s*\{/);
  assert.match(theme,/background:#111316/);
  assert.match(theme,/\.vcom-hero h1 \.vcom-accent::after/);
});
test("Community and the moderator desk share the same isolated CSS",()=>{
  assert.match(app,/import "\.\/veto-community-obsidian\.css"/);
  assert.match(moderation,/import "\.\/veto-community-obsidian\.css"/);
  assert.match(theme,/\.vcom-root\.vcom-moderation/);
  assert.doesNotMatch(theme,/body\s*\{|html\s*\{|:root\s*\{/);
});
test("Market Rooms are genuine idea threads with honest empty state",()=>{
  assert.match(app,/type MarketRoom = Exclude<Topic,"all">/);
  assert.match(app,/\["BTC","ETH","SOL","MACRO"\] as MarketRoom\[\]/);
  assert.match(app,/dbIdeas\.filter\(idea=>idea\.symbol===activeRoom\)/);
  assert.match(app,/onClick=\{\(\)=>openIdea\(idea\)\}/);
  assert.match(app,/setForm\(previous=>\(\{\.\.\.previous,symbol:activeRoom\}\)\)/);
  assert.match(app,/not real-time chat/);
  assert.match(app,/не имитация онлайн-чата/i);
});
test("Responsive and accessibility treatment is explicit",()=>{
  assert.match(theme,/@media\(max-width:850px\)/);
  assert.match(theme,/@media\(max-width:560px\)/);
  assert.match(theme,/prefers-reduced-motion:reduce/);
  assert.match(theme,/focus-visible/);
  assert.match(app,/aria-pressed=\{activeRoom===market\}/);
});
