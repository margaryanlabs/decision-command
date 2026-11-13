import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const sql=read("supabase/charts-migrations/20261112140000_veto_community_chart_snapshots.sql");
const capture=read("src/lib/veto-community-chart-snapshot.ts");
const data=read("src/lib/veto-charts-community-data.ts");
const hook=read("src/components/charts/use-veto-charts-community.ts");
const chart=read("src/components/charts/veto-charts-experience.tsx");
const ui=read("src/components/charts/veto-charts-community.tsx");
const css=read("src/components/charts/veto-community-obsidian.css");

test("chart snapshots use a size-bounded private WebP bucket and RLS",()=>{
  assert.match(sql,/storage\.buckets\(id,name,public,file_size_limit,allowed_mime_types\)/);
  assert.match(sql,/vc-community-charts','vc-community-charts',false,2097152/);
  assert.match(sql,/alter table public\.vc_community_idea_snapshots enable row level security/);
  assert.match(sql,/grant insert\(idea_id,storage_path/);
  assert.match(sql,/create policy vc_community_chart_storage_public_view/);
  assert.match(sql,/i\.status='published'/);
  assert.doesNotMatch(sql,/public,\s*true|storage\.buckets.*true/);
  assert.doesNotMatch(sql,/drop table|truncate|drop policy/i);
});
test("uploaded evidence cannot be overwritten after publication",()=>{
  assert.match(sql,/unique,?\s*\n\s*source_type|storage_path text not null unique/);
  assert.match(sql,/storage_path=idea_id::text\|\|\'\/chart.webp\'/);
  assert.match(sql,/on storage\.objects for insert to authenticated/);
  assert.match(sql,/on storage\.objects for delete to authenticated/);
  assert.match(sql,/not exists\(select 1 from public\.vc_community_idea_snapshots/);
  assert.doesNotMatch(sql,/on storage\.objects for update|grant update\(/);
});
test("Screenshot captures actual rendered VETO svg and checks observed-data status",()=>{
  assert.match(capture,/querySelector<SVGSVGElement>\("\.v17-price-canvas \.v10-canvas svg\.v10-chart"\)/);
  assert.match(capture,/args\.status!=="READY"\|\|args\.replay/);
  assert.match(capture,/Number\(original\.dataset\["bars"\]\)<10/);
  assert.match(capture,/new XMLSerializer\(\)\.serializeToString\(clone\)/);
  assert.match(capture,/getComputedStyle\(source\)/);
  assert.match(capture,/ctx\.drawImage\(img,0,0,width,chartHeight\)/);
  assert.match(capture,/OBSERVED CHART, NOT VERIFIED OUTCOME/);
  assert.doesNotMatch(capture,/random\(|Math\.random|fakeCandle|mockCandles/i);
});
test("Images remain private in a tab before explicit authenticated publish",()=>{
  assert.match(capture,/window\.sessionStorage\.setItem\(KEY/);
  assert.match(capture,/window\.sessionStorage\.removeItem\(KEY/);
  assert.match(capture,/canvas\.toDataURL\("image\/webp"/);
  assert.match(capture,/image\.naturalWidth<200/);
  assert.match(capture,/MAX_IMAGE_BYTES=2_097_152/);
  assert.match(chart,/captureVisibleVetoChart/);
  assert.match(chart,/clearChartDraft\(\)/);
  assert.match(chart,/observedCloseTime:result\.lastCloseTime/);
  assert.match(chart,/status:result\.status,replay:!!replay/);
});
test("Published images are signed briefly, visible and honestly labeled in RU/EN",()=>{
  assert.match(data,/createSignedUrls\(rows\.map\(r=>r\.storage_path\),600\)/);
  assert.match(data,/upsert:false/);
  assert.match(data,/client\.from\("vc_community_idea_snapshots"\)\.insert/);
  assert.match(hook,/readCommunitySnapshotDisplays/);
  assert.match(ui,/chartSourceCapture:"Захвачено из VETO Charts"/);
  assert.match(ui,/chartSourceCapture:"Captured from VETO Charts"/);
  assert.match(ui,/chartNoProof:"Изображение предоставлено пользователем/);
  assert.match(ui,/chartNoProof:"This image is user-provided/);
  assert.match(ui,/uploadCommunityChartSnapshot/);
  assert.match(ui,/community\.snapshots\[idea\.id\]/);
  assert.match(ui,/type="file" accept="image\/png,image\/jpeg,image\/webp"/);
  assert.match(css,/\.vcom-chart-attachment/);
  assert.match(css,/\.vcom-chart-editor/);
});
