import {test} from 'node:test';
import assert from 'node:assert/strict';
import {splitGeometry,leftWorkspace,focusWorkspace,copilotWorkspace,paneOrder,visiblePaneSide,observePaneWidth} from './adaptive-workspace.mjs';
test('real container width enforces two usable panes including divider',()=>{
 assert.equal(splitGeometry(651,50),null);
 assert.deepEqual(splitGeometry(652,65),{left:320,right:320,ratio:50});
 assert.deepEqual(splitGeometry(680,65),{left:348,right:320,ratio:52});
 assert.deepEqual(splitGeometry(1000,65),{left:642,right:346,ratio:65});
});
test('invalid geometry cannot activate split',()=>{for(const w of [NaN,Infinity,-1,0,390])assert.equal(splitGeometry(w,50),null)});
test('focus promotion keeps physical positions and pair',()=>{
 const s=copilotWorkspace({drafts:{ai:'unsent'}},true),p=focusWorkspace(s,'ai');
 assert.equal(p.active,'ai');assert.equal(p.secondary,'charts');assert.equal(leftWorkspace(p),'charts');
 assert.equal(paneOrder(p,'charts',true),0);assert.equal(paneOrder(p,'ai',true),1);
 assert.equal(paneOrder(p,'ai',false),0);assert.deepEqual(p.drafts,s.drafts);
 assert.equal(focusWorkspace(p,'markets'),p);
});
test('cover CoPilot keeps latent pair for unfolding',()=>{
 const s=copilotWorkspace({drafts:{}},false);assert.equal(s.active,'ai');assert.equal(s.secondary,'charts');
 assert.equal(paneOrder(s,'ai',false),0);assert.equal(paneOrder(s,'charts',true),0);assert.equal(paneOrder(s,'ai',true),1);
});

test('only visible split partners have physical sides',()=>{const s=copilotWorkspace({},true);for(const tab of ['markets','activity','you'])assert.equal(visiblePaneSide(s,tab,true),undefined);assert.equal(visiblePaneSide(s,'charts',true),'left');assert.equal(visiblePaneSide(s,'ai',true),'right');assert.equal(visiblePaneSide(focusWorkspace(s,'ai'),'ai',true),'right');assert.equal(visiblePaneSide(s,'charts',false),undefined)});

function measured(initial=0){
 let width=initial,next=0,reads=0,updates=[],frames=new Map(),listener=null,cleaned=0;
 const controller=observePaneWidth({read:()=>{reads++;return width},publish:v=>updates.push(v),requestFrame:fn=>{frames.set(++next,fn);return next},cancelFrame:id=>frames.delete(id),subscribe:fn=>{listener=fn;return()=>{cleaned++}}});
 return {controller,updates,reads:()=>reads,queued:()=>frames.size,cleaned:()=>cleaned,set:v=>{width=v;listener()},flush:()=>{const pending=[...frames.values()];frames.clear();pending.forEach(fn=>fn())}};
}
test('only measured positive container width permits dual panes; zero never guesses geometry',()=>{
 const h=measured(0);assert.deepEqual(h.updates,[0]);assert.equal(splitGeometry(h.updates.at(-1),50),null);
 h.set(720.8);h.flush();assert.deepEqual(h.updates,[0,720]);assert.equal(splitGeometry(h.updates.at(-1),50).left,354);
 h.set(0);h.flush();assert.equal(splitGeometry(h.updates.at(-1),50),null);h.controller.stop();
});
test('resize bursts coalesce into one frame and equal integer widths do not publish',()=>{
 const h=measured(360);h.set(600);h.set(680);h.set(720.9);assert.equal(h.queued(),1);assert.equal(h.reads(),1);h.flush();assert.equal(h.reads(),2);assert.deepEqual(h.updates,[360,720]);
 h.set(720.1);h.flush();assert.deepEqual(h.updates,[360,720]);h.controller.stop();
});
test('stopped measurement cancels queued work and detaches observer once',()=>{
 const h=measured(680);h.set(360);h.controller.stop();h.controller.stop();h.set(720);h.flush();assert.equal(h.queued(),0);assert.equal(h.cleaned(),1);assert.deepEqual(h.updates,[680]);
});
test('measurement failure or missing observer fails conservatively without crashing',()=>{
 const values=[];const c=observePaneWidth({read:()=>{throw Error('layout unavailable')},publish:v=>values.push(v),requestFrame:()=>1,cancelFrame:()=>{},subscribe:()=>{throw Error('observer unavailable')}});assert.deepEqual(values,[0]);c.stop();
});
