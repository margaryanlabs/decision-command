import assert from "node:assert/strict";
import test from "node:test";
import { FOUNDATION_LESSONS } from "../src/lib/academy-foundation-data.ts";
import { getFoundationMilestones, recordFoundationMilestone, gradeFoundationAnswer, FOUNDATION_PROGRESS_KEY } from "../src/lib/academy-foundation-progress.ts";

function memory(initial={}){
  const map=new Map(Object.entries(initial));
  return {getItem:key=>map.get(key)??null,setItem:(key,value)=>{map.set(key,String(value))}};
}

test("Foundation course references every chapter exactly once and only working labs",()=>{
  assert.equal(FOUNDATION_LESSONS.length,9);
  assert.deepEqual(FOUNDATION_LESSONS.map(x=>x.id),Array.from({length:9},(_,i)=>String(i+1).padStart(3,"0")));
  assert.deepEqual(FOUNDATION_LESSONS.flatMap(x=>x.chapters),Array.from({length:30},(_,i)=>String(i+1).padStart(2,"0")));
  assert.deepEqual(FOUNDATION_LESSONS.map(x=>x.lab),[
    "reality-lab","money-lab","bond-lab","crypto-lab","execution-lab",
    "strategy-lab","monte-carlo-lab","behavior-lab","research-lab"
  ]);
});

test("Every formative question is answerable and translated across all three editions",()=>{
  for(const lesson of FOUNDATION_LESSONS){
    assert.ok(Number.isInteger(lesson.correct)&&lesson.correct>=0&&lesson.correct<=2);
    for(const locale of ["ru","en","hy"]){
      const unit=lesson.locale[locale];
      for(const field of ["title","thesis","exercise","question","explanation"])assert.ok(unit[field].trim().length>30||field==="title"&&unit.title.length>=10,`missing ${locale} ${lesson.id} ${field}`);
      assert.equal(unit.answers.length,3);
      assert.equal(new Set(unit.answers).size,3);
      assert.ok(unit.answers.every(x=>x.trim().length>=3));
      assert.equal(gradeFoundationAnswer(lesson.correct,lesson.correct),true);
      for(const wrong of [0,1,2].filter(i=>i!==lesson.correct))assert.equal(gradeFoundationAnswer(lesson.correct,wrong),false);
    }
  }
  assert.equal(gradeFoundationAnswer(1,Number.NaN),false);
  assert.equal(gradeFoundationAnswer(1,3),false);
});

test("Progress is stored in one browser only and is locale-isolated",()=>{
  const store=memory();
  assert.deepEqual(recordFoundationMilestone(store,"ru","001"),["001"]);
  assert.deepEqual(recordFoundationMilestone(store,"ru","009"),["001","009"]);
  assert.deepEqual(recordFoundationMilestone(store,"ru","001"),["001","009"]);
  assert.deepEqual(getFoundationMilestones(store,"en"),[]);
  assert.deepEqual(getFoundationMilestones(store,"ru"),["001","009"]);
  assert.deepEqual(recordFoundationMilestone(store,"ru","999"),["001","009"]);
});

test("Malformed or blocked local storage cannot fabricate completion or crash",()=>{
  const bad=memory({[FOUNDATION_PROGRESS_KEY+"hy"]:JSON.stringify(["001","001",null,7,"../etc","999","009"])});
  assert.deepEqual(getFoundationMilestones(bad,"hy"),["001","009"]);
  const broken=memory({[FOUNDATION_PROGRESS_KEY+"ru"]:"{malformed"});
  assert.deepEqual(getFoundationMilestones(broken,"ru"),[]);
  const blocked={getItem(){throw Error("private")},setItem(){throw Error("private")}};
  assert.deepEqual(getFoundationMilestones(blocked,"ru"),[]);
  assert.deepEqual(recordFoundationMilestone(blocked,"ru","002"),["002"]);
});
