import test from 'node:test';
import assert from 'node:assert/strict';
import {createForegroundProbe} from './foreground-probe.mjs';
function setup(patch={}){
 let now=0,id=0;const timers=new Map(),requests=[],states=[];const env={visible:true,online:true,web:true,...patch};
 const ctl=createForegroundProbe({read:()=>env,publish:x=>states.push(x),clock:()=>now,schedule:(f,d)=>{timers.set(++id,{f,at:now+d});return id},cancel:i=>timers.delete(i),probe:signal=>new Promise(resolve=>requests.push({signal,resolve}))});
 const tick=async(ms=0)=>{now+=ms;for(const [i,t] of [...timers])if(t.at<=now&&timers.delete(i))t.f();await Promise.resolve();await Promise.resolve()};
 return {ctl,env,timers,requests,states,tick};
}
test('focus bursts do not cancel or duplicate an active request',async()=>{const s=setup();s.ctl.sync();s.ctl.sync();s.ctl.sync();assert.equal(s.requests.length,1);assert.equal(s.requests[0].signal.aborted,false);s.requests[0].resolve('reachable');await s.tick();assert.deepEqual(s.states,['reachable']);assert.equal(s.timers.size,1);s.ctl.sync();await s.tick(14999);assert.equal(s.requests.length,1);await s.tick(1);assert.equal(s.requests.length,2);s.ctl.stop()});
test('hidden aborts, ignores late completion, and resumes immediately',async()=>{const s=setup();s.ctl.sync();s.env.visible=false;s.ctl.sync();assert.equal(s.requests[0].signal.aborted,true);assert.equal(s.timers.size,0);s.requests[0].resolve('reachable');await s.tick(30000);assert.deepEqual(s.states,[]);s.env.visible=true;s.ctl.sync();assert.equal(s.requests.length,2);s.ctl.stop()});
test('offline transition cancels request and reconnect checks immediately',async()=>{const s=setup();s.ctl.sync();s.env.online=false;s.ctl.sync();assert.equal(s.requests[0].signal.aborted,true);assert.deepEqual(s.states,['offline']);s.env.online=true;s.ctl.sync();assert.equal(s.requests.length,2);s.requests[0].resolve('reachable');await s.tick();assert.deepEqual(s.states,['offline']);s.ctl.stop()});
test('native and hidden startup never schedule network probes',()=>{for(const env of [{web:false},{visible:false},{online:false}]){const s=setup(env);s.ctl.sync();assert.equal(s.requests.length,0);assert.equal(s.timers.size,0);s.ctl.stop()}});
test('stop cancels scheduled work and denies late response',async()=>{const s=setup();s.ctl.sync();s.requests[0].resolve('reachable');await s.tick();assert.equal(s.timers.size,1);s.ctl.stop();await s.tick(15000);s.ctl.sync();assert.equal(s.timers.size,0);assert.equal(s.requests.length,1);const q=setup();q.ctl.sync();q.ctl.stop();q.requests[0].resolve('reachable');await q.tick();assert.deepEqual(q.states,[])});
