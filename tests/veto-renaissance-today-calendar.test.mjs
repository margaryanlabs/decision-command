import test from "node:test";
import assert from "node:assert/strict";
import {projectTodayCalendar} from "../src/domain/veto-today-calendar.ts";
const now=1796688000000,day=86400000;
const release=(id,offset)=>({id,scheduledAt:now+offset,state:"UPCOMING"});
const calendar=(releases,extra={})=>({source:"BLS_ICAL",timezone:"America/New_York",state:releases.length?"READY":"EMPTY",fetchedAt:now-1000,releases,...extra});
test("reclassifies elapsed scheduled times using current clock without mutating source",()=>{
 const items=[release("next",1000),release("elapsed",-1),release("now",0)];
 const view=projectTodayCalendar(calendar(items),now);
 assert.equal(view.status,"READY");
 assert.deepEqual(view.upcoming.map(x=>x.id),["next"]);
 assert.deepEqual(view.elapsed.map(x=>x.id),["now","elapsed"]);
 assert.equal(items[1].state,"UPCOMING");
 assert.deepEqual(projectTodayCalendar(calendar(items),now+2000).upcoming,[]);
});
test("bounded display windows and ordered limits",()=>{
 const items=[...Array.from({length:8},(_,i)=>release("future"+i,(8-i)*day)),...Array.from({length:5},(_,i)=>release("past"+i,-(5-i)*day)),release("far",31*day),release("old",-8*day)];
 const view=projectTodayCalendar(calendar(items),now);
 assert.deepEqual(view.upcoming.map(x=>x.id),["future7","future6","future5","future4"]);
 assert.deepEqual(view.elapsed.map(x=>x.id),["past4","past3"]);
});
test("unavailable, stale, empty and invalid time are distinct",()=>{
 assert.equal(projectTodayCalendar(null,now).status,"UNAVAILABLE");
 assert.equal(projectTodayCalendar(calendar([],{state:"UNAVAILABLE",fetchedAt:0}),now).status,"UNAVAILABLE");
 assert.equal(projectTodayCalendar(calendar([]),now).status,"EMPTY");
 assert.equal(projectTodayCalendar(calendar([release("far",31*day)]),now).status,"EMPTY");
 for(const at of [0,now+1,now-1200001,NaN]){
  const view=projectTodayCalendar(calendar([release("next",1000)],{fetchedAt:at}),now);
  assert.equal(view.status,"STALE");
  assert.deepEqual(view.upcoming,[]);
 }
 assert.equal(projectTodayCalendar(calendar([]),NaN).status,"UNAVAILABLE");
 assert.equal(projectTodayCalendar(calendar([],{source:"other"}),now).status,"UNAVAILABLE");
});
