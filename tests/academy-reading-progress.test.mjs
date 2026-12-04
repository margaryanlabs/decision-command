import assert from "node:assert/strict";
import test from "node:test";
import { clampReaderPercent, getReaderProgress, setReaderProgress, getCompletedChapters, setCompletedChapters } from "../src/lib/academy-reading-progress.ts";

function memoryStore(initial = {}) {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (key) => data.has(key) ? data.get(key) : null,
    setItem: (key, value) => { data.set(key, String(value)); },
  };
}

test("progress clamps malformed, negative, fractional, and excessive persisted values", () => {
  assert.equal(clampReaderPercent(undefined), 0);
  assert.equal(clampReaderPercent("NaN"), 0);
  assert.equal(clampReaderPercent(""), 0);
  assert.equal(clampReaderPercent(-15), 0);
  assert.equal(clampReaderPercent(45.6), 46);
  assert.equal(clampReaderPercent(1000000), 100);
});

test("reader preserves legacy V3 progress and never erases the highest percent", () => {
  const store = memoryStore({"veto-academy-progress-v3-ru-01": "72"});
  assert.equal(getReaderProgress(store, "ru", "01"), 72);
  assert.equal(setReaderProgress(store, "ru", "01", 7), 72);
  assert.equal(setReaderProgress(store, "ru", "01", 97), 97);
  assert.equal(getReaderProgress(store, "en", "01"), 0);
});

test("explicit completion is per-language, deduplicated, and persists 100% progress", () => {
  const store = memoryStore();
  assert.deepEqual(setCompletedChapters(store, "hy", ["01", "01", "99", "../secret", "30"]), ["01", "30"]);
  assert.deepEqual(getCompletedChapters(store, "hy"), ["01", "30"]);
  assert.equal(getReaderProgress(store, "hy", "01"), 100);
  assert.deepEqual(getCompletedChapters(store, "ru"), []);
  assert.deepEqual(setCompletedChapters(store, "hy", ["30"]), ["30"]);
  assert.deepEqual(getCompletedChapters(store, "hy"), ["30"]);
});

test("reader does not crash if storage is unavailable or corrupt", () => {
  const invalid = memoryStore({"veto-academy-read-v1-en":"not json"});
  assert.deepEqual(getCompletedChapters(invalid, "en"), []);
  const blocked = {getItem(){throw Error("blocked")},setItem(){throw Error("blocked")}};
  assert.equal(getReaderProgress(blocked, "ru", "01"), 0);
  assert.equal(setReaderProgress(blocked, "ru", "01", 41), 41);
  assert.deepEqual(setCompletedChapters(blocked, "ru", ["01"]), ["01"]);
});

test("extended book IDs persist without invalidating legacy completion",()=>{
  const store=memoryStore({"veto-academy-read-v1-ru":JSON.stringify(["01","33"])});
  assert.deepEqual(getCompletedChapters(store,"ru"),["01","33"]);
  assert.deepEqual(setCompletedChapters(store,"ru",["00","01","33","34","35","36","99"]),["00","01","33","34","35"]);
  assert.equal(getReaderProgress(store,"ru","00"),100);
  assert.equal(getReaderProgress(store,"ru","35"),100);
});
