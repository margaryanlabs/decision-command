import {test} from 'node:test';
import assert from 'node:assert/strict';
import {splitGeometry,leftWorkspace,focusWorkspace,copilotWorkspace,paneOrder,visiblePaneSide} from './adaptive-workspace.mjs';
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
