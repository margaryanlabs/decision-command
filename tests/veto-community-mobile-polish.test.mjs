import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const css=read("src/components/charts/veto-community-mobile-polish.css");
const jsx=read("src/components/charts/veto-charts-community.tsx");
test("Research drills are readable swipe cards, not three compressed columns",()=>{
  assert.match(css,/\.vcom-practice-mobile-scroll button\{/);
  assert.match(css,/flex:0 0 clamp\(280px,78vw,380px\)/);
  assert.match(css,/scroll-snap-type:x mandatory/);
  assert.match(css,/font-size:13px/);
  assert.match(jsx,/vcom-mobile-drill-mark/);
  assert.match(jsx,/0\{index\+1\}/);
});
test("Research tag overflow is discoverable without hidden inert arrows",()=>{
  assert.match(jsx,/ref=\{tagsTrackRef\}/);
  assert.match(jsx,/ResizeObserver\(update\)/);
  assert.match(jsx,/track\.addEventListener\("scroll",update/);
  assert.match(jsx,/\{canScrollTags&&<button type="button" className="vcom-tag-nav vcom-tag-nav-next"/);
  assert.match(jsx,/\{canScrollTagsBack&&<button type="button" className="vcom-tag-nav vcom-tag-nav-prev"/);
  assert.match(jsx,/aria-label=\{t\.tagMore\}/);
  assert.match(jsx,/aria-label=\{t\.tagBack\}/);
  assert.match(css,/scroll-snap-type:x proximity/);
});
test("RU and EN prompts, isolated styling and reduced motion",()=>{
  assert.match(jsx,/tagMore:"Показать следующие теги"/);
  assert.match(jsx,/tagMore:"Show more research tags"/);
  assert.match(jsx,/import "\.\/veto-community-mobile-polish\.css"/);
  assert.match(css,/@media\(max-width:1000px\)/);
  assert.match(css,/@media\(max-width:560px\)/);
  assert.match(css,/@media\(prefers-reduced-motion:reduce\)/);
  assert.doesNotMatch(css,/(^|\n)\s*(body|html|:root)\s*\{/);
});
