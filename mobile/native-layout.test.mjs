import {test} from 'node:test';
import assert from 'node:assert/strict';
import {viewportState,workspaceVisible,canVibrate} from './src/native-layout.mjs';
const base={width:720,height:800,visualHeight:800};
test('cover screen uses one pane and unfolded width permits two',()=>{assert.equal(viewportState({...base,width:360}).dual,false);assert.equal(viewportState(base).dual,true);assert.equal(viewportState({...base,width:679}).dual,false)});
test('keyboard-sized visual viewport reduction disables dual workspace only for editable focus',()=>{assert.equal(viewportState({...base,visualHeight:420,editable:true}).keyboard,true);assert.equal(viewportState({...base,visualHeight:420,editable:true}).dual,false);assert.equal(viewportState({...base,visualHeight:420}).keyboard,false)});
test('minor viewport changes and invalid values fail conservatively',()=>{assert.equal(viewportState({...base,visualHeight:740,editable:true}).keyboard,false);assert.equal(viewportState({width:NaN,height:0,visualHeight:-1}).dual,false)});
test('hidden secondary workspace is not active on narrow screen',()=>{assert.equal(workspaceVisible('you','ai','you',viewportState({...base,width:360})),false);assert.equal(workspaceVisible('you','ai','you',viewportState(base)),true)});
test('background view is not active even for selected tab',()=>assert.equal(workspaceVisible('ai','ai',null,viewportState({...base,visible:false})),false));
test('haptic preference requires explicit opt-in and visible native context',()=>{const v={native:true,enabled:true,visible:true,reducedMotion:false};assert.equal(canVibrate(v),true);for(const p of [{native:false},{enabled:false},{visible:false},{reducedMotion:true}])assert.equal(canVibrate({...v,...p}),false)});

import {isEditableTarget} from './src/native-layout.mjs';
import {initialWorkspace,selectSecondary,promoteEditablePane,resolveRoomBack} from './src/navigation.mjs';
test('editable secondary promotion preserves both panes on Fold keyboard collapse',()=>{const s=selectSecondary(initialWorkspace(),'charts'),p=promoteEditablePane(s,'charts',true,true);assert.equal(p.active,'charts');assert.equal(p.secondary,'ai');const narrow=viewportState({...base,visualHeight:420,editable:true});assert.equal(workspaceVisible('charts',p.active,p.secondary,narrow),true);assert.equal(workspaceVisible('ai',p.active,p.secondary,narrow),false);assert.equal(workspaceVisible('ai',p.active,p.secondary,viewportState(base)),true)});
test('noneditable, single pane and invalid focus do not alter workspace',()=>{const s=selectSecondary(initialWorkspace(),'charts');for(const a of [['charts',false,true],['charts',true,false],['ai',true,true],['markets',true,true]])assert.equal(promoteEditablePane(s,...a),s)});
test('room back returns to parent owning tab or root',()=>{assert.deepEqual(resolveRoomBack([{kind:'portfolio'},{kind:'invest',symbol:'AAPL'}]),{rooms:[{kind:'portfolio'}],tab:'you'});assert.deepEqual(resolveRoomBack([{kind:'eye'}]),{rooms:[],tab:'markets'});assert.equal(resolveRoomBack([]),null)});
test('editable predicate does not mistake noneditable controls for text focus',()=>{assert.equal(isEditableTarget(null),false);assert.equal(isEditableTarget({isContentEditable:true}),true);assert.equal(isEditableTarget({matches:()=>false}),false);assert.equal(isEditableTarget({matches:s=>s.includes('textarea:not([disabled])')}),true)});

test('page zoom does not simulate a software keyboard or force Fold collapse',()=>{const s=viewportState({...base,visualHeight:400,visualScale:2,editable:true});assert.equal(s.keyboard,false);assert.equal(s.dual,true);assert.equal(viewportState({...base,visualHeight:400,visualScale:1,editable:true}).keyboard,true)});
test('zero height never admits dual panes',()=>{assert.equal(viewportState({width:720,height:0,visualHeight:0}).dual,false)});
