import test from "node:test";
import assert from "node:assert/strict";
import {eyeJointDown,validEyeJointDown} from "../src/domain/eye-joint-down.ts";
test("joint down frequency counts only two strictly negative returns, not zero or opposite signs",()=>{
 const pairs=Array.from({length:24},(_,i)=>i<6?[-1,-2]:i<12?[-1,0]:i<18?[1,-1]:[1,1]);
 assert.deepEqual(eyeJointDown(pairs,24),{count:6,frequency:.25});
 assert.deepEqual(eyeJointDown(Array(24).fill([0,0]),24),{count:0,frequency:0});
 assert.deepEqual(eyeJointDown(Array(24).fill([-1,-1]),24),{count:24,frequency:1});
});
test("uses exact suffix, refuses incomplete or nonfinite windows",()=>{
 assert.deepEqual(eyeJointDown([...Array(24).fill([-1,-1]),...Array(24).fill([1,1])],24),{count:0,frequency:0});
 assert.equal(eyeJointDown(Array(23).fill([-1,-1]),24),null);
 assert.equal(eyeJointDown([...Array(23).fill([1,1]),[NaN,-1]],24),null);
 assert.deepEqual(eyeJointDown(Array(168).fill([-1,-1]),168),{count:168,frequency:1});
});
test("strict metadata validation and backward compatibility",()=>{
 assert.equal(validEyeJointDown(undefined,24,false),true);
 assert.equal(validEyeJointDown({count:6,frequency:.25},24,true),true);
 for(const x of [null,{count:25,frequency:1},{count:-1,frequency:0},{count:2.5,frequency:2.5/24},{count:6,frequency:.26},{count:0,frequency:NaN}])assert.equal(validEyeJointDown(x,24,true),false);
 assert.equal(validEyeJointDown({count:0,frequency:0},24,false),false);
});
