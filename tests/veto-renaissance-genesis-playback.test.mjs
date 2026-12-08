import test from "node:test";
import assert from "node:assert/strict";
import {initialGenesisPlayback as initial,advanceGenesisPlayback as step} from "../src/domain/veto-genesis-playback.ts";
test("starts paused and advances only the three historical closes",()=>{
 const start=initial(0);assert.equal(step(start,"TICK"),start);
 const a=step(start,"PLAY"),b=step(a,"TICK"),c=step(b,"TICK");
 assert.deepEqual([a.step,b.step,c.step],[0,1,2]);
 assert.equal(c.playing,false);assert.equal(step(c,"TICK"),c);
});
test("pause and explicit selection stop advance",()=>{
 const a=step(initial(0),"PLAY"),paused=step(a,"PAUSE");
 assert.equal(step(paused,"TICK"),paused);
 assert.deepEqual(step(a,{select:1}),{step:1,playing:false,saved:false});
});
test("only final stopped close can save a temporary demo decision",()=>{
 const a=initial(0);assert.equal(step(a,"SAVE"),a);
 const b=step(initial(2),"SAVE");assert.equal(b.saved,true);
 assert.deepEqual(step(b,"RESET"),initial(0));
 assert.equal(step(b,{select:1}).saved,false);
 assert.deepEqual(step(b,"PLAY"),{step:0,playing:true,saved:false});
});
