import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
import {
  VETO_CLOUD_DRAWINGS_KEY,VETO_CLOUD_THEME_KEY,VETO_CLOUD_WORKSPACE_KEY,
  captureLocalChartPreset,mergeCloudChartPreset,validateCloudChartPreset,
} from "../src/domain/veto-charts-v76-cloud-preset.ts";

const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const PRESET={symbol:"ETH",interval:"1h",theme:"light",mode:"forensic",
  layers:["levels","structure"]};

test("V76 only reads the active local chart, not historical drawings",()=>{
  const raw=JSON.stringify({symbol:"ETH",interval:"1h",views:{
    "BTC:4h":{mode:"scenarios",layers:["levels"]},
    "ETH:1h":{mode:"forensic",layers:["levels","structure"],viewport:{
      count:45,endTime:null,futureBars:8,
    }},
  }});
  assert.deepEqual(captureLocalChartPreset(raw,"light"),PRESET);
  assert.equal(VETO_CLOUD_DRAWINGS_KEY,"veto-charts-user-drawings-v10");
  assert.equal(VETO_CLOUD_WORKSPACE_KEY,"veto-charts-workspace-v10");
  assert.equal(VETO_CLOUD_THEME_KEY,"veto-terminal-v19-theme");
  assert.equal(captureLocalChartPreset(null,null),null);
  assert.equal(captureLocalChartPreset("{bad",null),null);
});

test("V76 sanitizes imported preferences and ignores untrusted fields",()=>{
  assert.deepEqual(validateCloudChartPreset({...PRESET,admin:true,role:"PRO"}),PRESET);
  assert.equal(validateCloudChartPreset({...PRESET,interval:"1s"}),null);
  assert.equal(validateCloudChartPreset({...PRESET,mode:"trade"}),null);
  assert.equal(validateCloudChartPreset({...PRESET,symbol:"../../abc"}),null);
  assert.equal(validateCloudChartPreset({...PRESET,theme:"auto"}),null);
  assert.equal(validateCloudChartPreset({...PRESET,layers:["levels","bad"]}),null);
  assert.equal(validateCloudChartPreset({...PRESET,layers:["levels","ema","pivots","structure","trendlines","fibonacci","extra"]}),null);
});

test("restoring cloud prefs preserves existing other-market visual work",()=>{
  const existing={symbol:"BTC",interval:"4h",views:{
    "BTC:4h":{mode:"clean",layers:["levels"],viewport:{count:54,endTime:1000,futureBars:9}},
    "ETH:1h":{mode:"clean",layers:["ema"],selectedId:"stale",
      viewport:{count:44,endTime:2000,futureBars:7}},
  }};
  const raw=mergeCloudChartPreset(JSON.stringify(existing),PRESET,40);
  assert.ok(raw);
  const result=JSON.parse(raw);
  assert.equal(result.symbol,"ETH");
  assert.equal(result.interval,"1h");
  assert.deepEqual(result.views["BTC:4h"],existing.views["BTC:4h"]);
  assert.deepEqual(result.views["ETH:1h"].viewport,existing.views["ETH:1h"].viewport);
  assert.deepEqual(result.views["ETH:1h"].layers,PRESET.layers);
  assert.equal(result.views["ETH:1h"].selectedId,null);
  assert.equal(result.views["ETH:1h"].mode,"forensic");
});

test("empty device can receive preset without large desktop viewport",()=>{
  const raw=mergeCloudChartPreset(null,PRESET,40);
  assert.ok(raw);
  const result=JSON.parse(raw);
  assert.equal(result.views["ETH:1h"].viewport.count,40);
  assert.equal(result.views["ETH:1h"].viewport.endTime,null);
  assert.ok(result.views["ETH:1h"].viewport.futureBars>=0);
});

test("invalid local state refuses cloud restore instead of losing user work",()=>{
  assert.equal(mergeCloudChartPreset("{bad",PRESET),null);
  assert.equal(mergeCloudChartPreset("[]",PRESET),null);
  assert.equal(mergeCloudChartPreset('{"views":[]}',PRESET),null);
  assert.equal(mergeCloudChartPreset(JSON.stringify({views:{}}),{...PRESET,layers:["UNTRUSTED"]}),null);
  assert.equal(captureLocalChartPreset(JSON.stringify({symbol:"ETH",interval:"1s"}),"dark"),null);
});

test("cloud UI requires explicit backup/restore and retains RLS boundaries",()=>{
  const cloud=read("src/components/charts/veto-charts-v76-cloud-preset.tsx");
  const account=read("src/components/charts/veto-charts-account.tsx");
  const sql=read("supabase/migrations/20261108140000_veto_charts_v76_cloud_preset.sql");
  assert.match(account,/<VetoChartsCloudPresetPanel userId=\{member.user.id\}/);
  assert.match(cloud,/function VetoChartsCloudPresetPanel/);
  assert.match(cloud,/onClick=\{restore\}/);
  assert.match(cloud,/onClick=\{\(\)=>void save\(\)\}/);
  assert.match(cloud,/\.from\("vc_chart_presets"\)/);
  assert.doesNotMatch(cloud,/setItem\(VETO_CLOUD_DRAWINGS_KEY/);
  assert.match(sql,/enable row level security/);
  assert.match(sql,/revoke all on table public\.vc_chart_presets from public, anon, authenticated/);
  assert.match(sql,/auth\.uid\(\)\)=user_id/);
  assert.doesNotMatch(sql,/service_role|disable row level security/i);
});
