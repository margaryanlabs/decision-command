import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {eyeTopic,eyeTopicLabel,eyeHeadlinePriority} from "../src/domain/eye-lite-context.ts";
import {normalizeEyeRss} from "../src/domain/eye-lite-rss.ts";

const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");

test("Russian finance feeds remain authentic bilingual records with publisher allowlists",()=>{
  const now=Date.parse("2026-11-12T12:00:00Z");
  const xml='<?xml version="1.0"?><rss version="2.0"><channel><item>'+
    '<title><![CDATA[Банк России сообщил об инфляции в стране]]></title>'+
    '<link>https://www.cbr.ru/press/PR/?file=test.htm</link>'+
    '<pubDate>Wed, 11 Nov 2026 16:01:03 +0300</pubDate>'+
    '</item></channel></rss>';
  const records=normalizeEyeRss(xml,"CBR_PRESS",now);
  assert.equal(records.length,1);
  assert.equal(records[0].language,"Russian");
  assert.equal(records[0].source,"Банк России");
  assert.equal(records[0].topic,"MACRO");
  assert.deepEqual(normalizeEyeRss(xml,"FORKLOG",now),[]);
  assert.deepEqual(normalizeEyeRss(xml,"VEDOMOSTI_GLOBAL",now),[]);
});
test("Cyrillic crypto and company news are categorized without fake bitcoin associations",()=>{
  assert.equal(eyeTopic("Биткоин и курс эфириума выросли").topic,"CRYPTO");
  assert.deepEqual(eyeTopic("Биткоин и курс эфириума выросли").assets,["BTC","ETH"]);
  assert.equal(eyeTopic("Ведомости: Экономика Китая и ФРС").topic,"MACRO");
  assert.equal(eyeTopic("У компаний выросла прибыль, акции поднялись").topic,"EQUITIES");
  assert.equal(eyeTopicLabel("GEOPOLITICS",true),"Геополитика");
});
test("Live scene contains functioning news, discussion, world observations and source ledger",()=>{
  const scene=read("src/components/charts/veto-eye-globe-briefing.tsx");
  const page=read("src/components/charts/veto-eye-lite.tsx");
  const earth=read("src/components/world/veto-world-eye.tsx");
  const desk=read("src/components/charts/veto-eye-lite-desk.tsx");
  assert.match(scene,/channels:readonly/);
  assert.match(scene,/id:"headlines"/);assert.match(scene,/id:"social"/);
  assert.match(scene,/id:"planet"/);assert.match(scene,/id:"sources"/);
  assert.match(scene,/context\.news\.filter/);
  assert.match(scene,/article\.assets\.length/);
  assert.match(scene,/onChangeLayer\("world"\)/);
  assert.match(scene,/onInspect\(article\.id\)/);
  assert.match(scene,/context\.sources\.news/);
  assert.match(scene,/X\/Twitter not connected/);
  assert.match(page,/onContextInspect=\{inspectNews\}/);
  assert.match(page,/selectedNewsId=\{selectedNewsId\}/);
  assert.match(earth,/VetoEyeGlobeBriefing/);
  assert.match(earth,/mode=\{liteLayer\}/);
  assert.doesNotMatch(scene,/Math\.random|hardcodedPrice|fakeTweets|guaranteed profit/i);
  assert.doesNotMatch(desk,/setMode\(/);
});
test("Mobile in-globe intelligence remains scrollable, operable and source attributed",()=>{
  const css=read("src/components/charts/veto-eye-globe-briefing.css");
  const scene=read("src/components/charts/veto-eye-globe-briefing.tsx");
  assert.match(css,/@media\(max-width:610px\)/);
  assert.match(css,/overscroll-behavior:contain/);
  assert.match(css,/\[data-expanded=true\]/);
  assert.match(css,/prefers-reduced-motion:reduce/);
  assert.match(scene,/aria-selected=\{channel===x\.id\}/);
  assert.match(scene,/aria-label=\{ru\?"Информационный слой"/);
  assert.match(scene,/https:\/\/alternative\.me\/crypto\/fear-and-greed-index/);
  assert.match(scene,/aria-label=\{ru\?"Открыть оригинал новости"/);
});

test("V4.1 real screenshot regression: default briefing is a compact dock, not a giant center overlay",()=>{
  const css=read("src/components/charts/veto-eye-globe-briefing.css");
  const scene=read("src/components/charts/veto-eye-globe-briefing.tsx");
  assert.match(scene,/useState\(false\)/);
  assert.match(scene,/className="vel-radar-peek"/);
  assert.match(css,/\[data-expanded=false\] \.vel-radar-body/);
  assert.match(css,/bottom:77px/);
  assert.match(css,/@media\(max-width:1120px\)/);
  assert.match(css,/bottom:61px/);
  assert.match(css,/\.vel-shell \.vel-radar\[data-expanded=true\] \.vel-radar-body/);
  assert.match(css,/max-height:min\(310px,calc\(100% - 116px\)\)/);
});
test("V4.1 empty topic falls back to real headlines, no false no-news claim",()=>{
  const scene=read("src/components/charts/veto-eye-globe-briefing.tsx");
  assert.match(scene,/context\.news\.length>0&&!context\.news\.some/);
  assert.match(scene,/setTopic\("ALL"\)/);
  assert.match(scene,/disabled=\{count===0\}/);
  assert.match(scene,/context\.news\.length\?"По этой теме нет публикаций/);
});
test("V4.1 visible graphite globe in WebGL and Canvas fallback",()=>{
  const gpu=read("src/components/world/veto-earth-webgl.ts");
  const cpu=read("src/components/world/veto-earth-shader.ts");
  assert.match(gpu,/vec3\(\.095,\.108,\.122\)/);
  assert.match(gpu,/vec3 nightObs=obs\*\.58/);
  assert.match(cpu,/const sea=\[26,29,34\],land=\[111,121,130\]/);
  assert.match(cpu,/\(\.53\+\.43\*sunlight\)/);
});

test("V4.1 globe opens on European and African land rather than empty Atlantic",()=>{
  const earth=read("src/components/world/veto-world-eye.tsx");
  assert.match(earth,/useRef<View>\(liteMode\?\{lon:0,lat:26,zoom:1\.04\}/);
  assert.match(earth,/frame\.current=liteMode\?\{lon:0,lat:26,zoom:1\.04\}/);
});

test("V4.2 keeps globe canvas unobstructed and puts intelligence in document flow",()=>{
  const earth=read("src/components/world/veto-world-eye.tsx");
  const css=read("src/components/charts/veto-eye-globe-briefing.css");
  const canvas=earth.indexOf('className="veto-world-eye__canvas-wrap vel-globe-canvas"');
  const ticker=earth.indexOf('className="vel-briefing-strip"');
  const controls=earth.indexOf('className="veto-world-eye__controls vel-globe-controls"');
  assert.ok(canvas>=0&&ticker>controls,"briefing must follow canvas and its controls");
  assert.doesNotMatch(earth.slice(canvas,ticker),/VetoEyeGlobeBriefing/,"never mount news card over Earth");
  assert.match(earth,/className="vel-evidence-details"/);
  assert.match(earth,/<summary>/);
  assert.match(css,/\.vel-briefing-strip \.vel-radar/);
  assert.match(css,/position:relative;inset:auto/);
  assert.match(css,/\.vel-evidence-details summary/);
  assert.match(css,/\.vel-evidence-details \.vel-desk/);
  assert.match(css,/\.vel-observatory-layout\{display:block/);
});
test("V4.2 flagship news is ranked by finance context, not random Russian hacker clickbait",()=>{
  const at=Date.parse("2026-11-12T14:00:00Z");
  const mk=(title,topic,source,language)=>({
    id:title,url:"https://example.org/story",title,topic,source,language,
    publishedAt:at,assets:[]
  });
  const hack=mk("ИИ помог хакеру похитить данные клиентов Chainstack","GENERAL","ForkLog","Russian");
  const cbr=mk("Банк России обсудил ключевую ставку и инфляцию","MACRO","Банк России","Russian");
  const fed=mk("Federal Reserve releases FOMC interest rate decision","MACRO","Federal Reserve","English");
  assert.ok(eyeHeadlinePriority(cbr)>eyeHeadlinePriority(hack));
  assert.ok(eyeHeadlinePriority(fed)>eyeHeadlinePriority(hack));
  assert.equal(Number.isFinite(eyeHeadlinePriority(hack)),true);
  const briefing=read("src/components/charts/veto-eye-globe-briefing.tsx");
  assert.match(briefing,/eyeHeadlinePriority\(b\)-eyeHeadlinePriority\(a\)/);
});
