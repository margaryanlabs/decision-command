import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { classifyWatchArchiveStorageEvent, readWatchArchive, writeWatchArchive, watchArchiveKey } from "../src/domain/veto-watch-archive.ts";
import { createScenarioWatch } from "../src/domain/veto-charts-scenario-watch.ts";

const KEY = "veto-charts-scenario-watches-v1";
const HOUR = 3_600_000;
const ANCHOR = 1_780_000_000_000;

function watch(id = "w1") {
  const result = createScenarioWatch({
    id, symbol: "BTC", interval: "1h",
    confirmationBars: 2, createdAt: ANCHOR + 200,
    anchorCloseTime: ANCHOR,
    level: { kind: "resistance", price: 100, touches: 3,
      firstTime: ANCHOR - 3 * HOUR,
      lastTime: ANCHOR, source: "confirmed_pivots" },
  });
  assert.ok(result);
  return result;
}
function store(initial = null) {
  let value = initial;
  let calls = 0;
  return {
    getItem(key) {
      assert.equal(key, KEY);
      return value;
    },
    setItem(key, next) {
      assert.equal(key, KEY);
      value = next;
      calls += 1;
    },
    get raw() { return value; },
    get calls() { return calls; },
    replaceRaw(valueFromAnotherTab) { value = valueFromAnotherTab; },
  };
}
test("a missing Watch archive is empty without an implicit write", () => {
  const db = store();
  const result = readWatchArchive(db, KEY, 10);
  assert.deepEqual(result, { ok: true, raw: null, watches: [] });
  assert.equal(db.calls, 0);
});
test("a valid archive retains its exact original bytes until a deliberate change", () => {
  const original = JSON.stringify([watch()], null, 2);
  const db = store(original);
  const read = readWatchArchive(db, KEY, 10);
  assert.equal(read.ok, true);
  assert.equal(read.raw, original);
  assert.equal(read.watches.length, 1);
  assert.equal(db.raw, original);
  assert.equal(db.calls, 0);
});
test("empty-string archive is CORRUPT rather than being interpreted as []", () => {
  const db = store("");
  assert.deepEqual(readWatchArchive(db, KEY, 10), { ok: false, reason: "CORRUPT" });
  assert.equal(db.calls, 0);
});
test("invalid JSON, future schemas and duplicate IDs fail closed", () => {
  for (const raw of ["{", '{"futureVersion":2}', JSON.stringify([watch(), watch()])]) {
    const db = store(raw);
    assert.deepEqual(readWatchArchive(db, KEY, 10), { ok: false, reason: "CORRUPT" });
    assert.equal(db.raw, raw);
  }
});
test("valid new Watch state commits only if stored bytes still match", () => {
  const db = store();
  const first = writeWatchArchive(db, KEY, null, [watch()], 10);
  assert.equal(first.ok, true);
  assert.equal(JSON.parse(db.raw).length, 1);
  const second = writeWatchArchive(db, KEY, first.raw, [watch(), watch("w2")], 10);
  assert.equal(second.ok, true);
  assert.equal(JSON.parse(db.raw).length, 2);
  assert.equal(db.calls, 2);
});
test("another tab's update cannot be overwritten by a stale snapshot", () => {
  const initial = JSON.stringify([watch()]);
  const db = store(initial);
  const concurrent = JSON.stringify([watch(), watch("other-tab")]);
  db.replaceRaw(concurrent);
  const result = writeWatchArchive(db, KEY, initial, [watch(), watch("my-tab")], 10);
  assert.deepEqual(result, { ok: false, reason: "CONFLICT" });
  assert.equal(db.raw, concurrent);
  assert.equal(db.calls, 0);
});
test("quota exceeded, blocked storage and unacknowledged writes fail closed", () => {
  const denied = {
    getItem() { throw new Error("SecurityError"); },
    setItem() { throw new Error("SecurityError"); },
  };
  assert.deepEqual(readWatchArchive(denied, KEY, 10),
    { ok: false, reason: "UNAVAILABLE" });
  assert.deepEqual(writeWatchArchive(denied, KEY, null, [watch()], 10),
    { ok: false, reason: "UNAVAILABLE" });
  const noWrite = { getItem() { return null; }, setItem() { /* silent failure */ } };
  assert.deepEqual(writeWatchArchive(noWrite, KEY, null, [watch()], 10),
    { ok: false, reason: "UNAVAILABLE" });
});
test("invalid/oversized candidate archives cannot overwrite valid stored data", () => {
  const raw = JSON.stringify([watch()]);
  const db = store(raw);
  assert.deepEqual(writeWatchArchive(db, KEY, raw, [{ id: "forged" }], 10),
    { ok: false, reason: "INVALID" });
  assert.deepEqual(writeWatchArchive(db, KEY, raw,
    Array.from({ length: 11 }, (_, i) => watch(String(i))), 10),
    { ok: false, reason: "INVALID" });
  assert.equal(db.raw, raw);
  assert.equal(db.calls, 0);
});
test("corrupt external change cannot be repaired by an unaware tab", () => {
  const db = store("not JSON");
  assert.deepEqual(writeWatchArchive(db, KEY, null, [], 10),
    { ok: false, reason: "CONFLICT" });
  assert.equal(db.raw, "not JSON");
});
test("the Watch component persists before announcing, suspends conflicting tabs, and never saves mere hydration", () => {
  const source = readFileSync(new URL("../src/components/charts/veto-charts-scenario-watch.tsx", import.meta.url), "utf8");
  assert.match(source, /watches === savedWatchesRef\.current/);
  assert.match(source, /if \(savedWatchesRef\.current !== null\) setWatches\(savedWatchesRef\.current\)/);
  assert.match(source, /if \(replaying \|\| storageFailed\) setRemoteMonitor\("PAUSED"\)/);
  assert.match(source, /Historical replay: monitoring stopped/);
  assert.match(source, /writeWatchArchive\(/);
  assert.match(source, /if \(!saved\.ok\)/);
  assert.ok(source.indexOf("if (!saved.ok)") < source.indexOf("watchEventsRef.current(confirmed)"));
  assert.match(source, /window\.addEventListener\("storage", onExternalChange\)/);
  assert.match(source, /classifyWatchArchiveStorageEvent\(/);
  assert.match(source, /setStorageIssue\("CONFLICT"\)/);
  assert.match(source, /setStorageIssue\("UNAVAILABLE"\)/);
  assert.doesNotMatch(source, /localStorage\.getItem\(STORAGE_KEY\) \|\| "\[\]"/);
});

test("cross-tab storage change classifier ignores irrelevant and unchanged events", () => {
  const current = store("watch bytes");
  const getStorage = () => current;
  const event = (key, newValue, storageArea = current) =>
    ({ key, newValue, storageArea });
  assert.equal(classifyWatchArchiveStorageEvent(
    event(KEY, "watch bytes"), getStorage, KEY, "watch bytes"), "IGNORE");
  assert.equal(classifyWatchArchiveStorageEvent(
    event("unrelated-key", "other"), getStorage, KEY, "watch bytes"), "IGNORE");
  assert.equal(classifyWatchArchiveStorageEvent(
    event(KEY, "other bytes", {}), getStorage, KEY, "watch bytes"), "IGNORE");
});
test("cross-tab storage mutations and clear events stop the stale Watch tab", () => {
  const current = store("watch bytes");
  const getStorage = () => current;
  assert.equal(classifyWatchArchiveStorageEvent(
    { storageArea: current, key: KEY, newValue: "other bytes" },
    getStorage, KEY, "watch bytes"), "CONFLICT");
  assert.equal(classifyWatchArchiveStorageEvent(
    { storageArea: current, key: null, newValue: null },
    getStorage, KEY, "watch bytes"), "CONFLICT");
  assert.equal(classifyWatchArchiveStorageEvent(
    { storageArea: current, key: KEY, newValue: null },
    getStorage, KEY, "watch bytes"), "CONFLICT");
});
test("revoked or forbidden browser storage becomes UNAVAILABLE without exceptions", () => {
  const current = store("watch bytes");
  assert.equal(classifyWatchArchiveStorageEvent(
    { storageArea: current, key: KEY, newValue: null },
    () => { throw new Error("SecurityError"); }, KEY, "watch bytes"), "UNAVAILABLE");
  assert.equal(classifyWatchArchiveStorageEvent(
    { storageArea: current, key: KEY, newValue: null },
    () => null, KEY, "watch bytes"), "UNAVAILABLE");
  const poisoned = { get storageArea() { throw new Error("SecurityError"); }, key: KEY, newValue: "forged" };
  assert.equal(classifyWatchArchiveStorageEvent(
    poisoned, () => current, KEY, "watch bytes"), "UNAVAILABLE");
});

test("Owner-scoped Observer archives never implicitly adopt legacy bytes",()=>{
 const a=watchArchiveKey("owner-a"),b=watchArchiveKey("owner-b"),guest=watchArchiveKey(null);
 assert.equal(watchArchiveKey("guest"),guest);
 assert.equal(new Set([KEY,a,b,guest]).size,4);
 assert.notEqual(watchArchiveKey("a:b"),watchArchiveKey("a%3Ab"));
 const original=JSON.stringify([watch("legacy")]);
 const bytes=new Map([[KEY,original]]);
 const db={getItem:k=>bytes.get(k)??null,setItem:(k,v)=>bytes.set(k,v)};
 assert.deepEqual(readWatchArchive(db,a,10),{ok:true,raw:null,watches:[]});
 assert.ok(writeWatchArchive(db,a,null,[watch("a")],10).ok);
 assert.equal(readWatchArchive(db,a,10).watches[0].id,"a");
 assert.equal(readWatchArchive(db,b,10).watches.length,0);
 assert.equal(readWatchArchive(db,guest,10).watches.length,0);
 assert.ok(writeWatchArchive(db,b,null,[watch("b")],10).ok);
 assert.equal(readWatchArchive(db,a,10).watches[0].id,"a");
 assert.equal(bytes.get(KEY),original);
 assert.equal(classifyWatchArchiveStorageEvent({storageArea:db,key:b,newValue:"changed"},()=>db,a,bytes.get(a)),"IGNORE");
 assert.equal(classifyWatchArchiveStorageEvent({storageArea:db,key:a,newValue:"changed"},()=>db,a,bytes.get(a)),"CONFLICT");
});
test("Observer and account cabinet bind storage to active owner",()=>{
 const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
 const observer=read("src/components/charts/veto-charts-scenario-watch.tsx");
 const center=read("src/components/charts/veto-charts-v127-watch-center.tsx");
 const account=read("src/components/charts/veto-charts-account.tsx");
 const chart=read("src/components/charts/veto-charts-experience.tsx");
 const panel=read("src/components/charts/veto-charts-context-panel.tsx");
 assert.ok(observer.includes("key={watchArchiveKey(props.owner)}"));
 assert.ok(observer.includes("const STORAGE_KEY=watchArchiveKey(owner)"));
 assert.ok(center.includes("key={watchArchiveKey(owner)}"));
 assert.ok(center.includes("readWatchArchive(window.localStorage,storageKey"));
 assert.ok(account.includes("<VetoChartsWatchCenter owner={member.user.id}/>"));
 assert.ok(panel.includes("owner={copilotOwnerKey}"));
 assert.ok(chart.includes("noticeSession.owner===memberOwnerId?noticeSession.items:[]"));
 assert.ok(chart.includes("mounted&&!authChanged"));
});
