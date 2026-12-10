import test from "node:test";
import assert from "node:assert/strict";
import {initialGenesisPlayback as initial,advanceGenesisPlayback as change} from "../src/domain/veto-genesis-playback.ts";
test("AI and timeline selections share the same state and cancel chart autoplay",()=>{
 const playing=change(initial(0),"PLAY");
 const fromAI=change(playing,{select:1});
 assert.deepEqual(fromAI,{step:1,playing:false,saved:false});
 assert.equal(change(fromAI,"TICK"),fromAI);
 const fromTimeline=change(fromAI,{select:2});
 assert.equal(fromTimeline.step,2);
 assert.equal(fromTimeline.saved,false);
});
test("Today only receives a saved final decision; any new case invalidates it",()=>{
 const end=change(change(change(initial(0),"PLAY"),"TICK"),"TICK");
 const saved=change(end,"SAVE");
 assert.equal(saved.saved,true);
 assert.equal(change(saved,"PAUSE").saved,true);
 assert.equal(change(saved,{select:0}).saved,false);
 assert.equal(change(saved,"PLAY").saved,false);
 assert.deepEqual(change(saved,"RESET"),initial(0));
});
