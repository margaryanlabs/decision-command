import {test} from 'node:test';
import assert from 'node:assert/strict';
import {nativeComposerAvailable,nativeComposerSubmission} from './native-home.mjs';
const base={enabled:true,authorized:true,active:true,busy:false,context:null,seed:null,requestedAsset:null,historyOpen:false,attachmentPending:false,listening:false,consent:false,conversation:null,deep:false,follow:false,archiveUncertain:false,planResult:null,turns:[]};
test('native composer admits explicit stateless mode and local native results only',()=>{
 assert.equal(nativeComposerAvailable(base),true);
 assert.equal(nativeComposerAvailable({...base,turns:[{route:'native'}]}),true);
 for(const change of [{enabled:false},{authorized:false},{context:{}},{seed:{}},{requestedAsset:'BTCUSDT'},{historyOpen:true},{attachmentPending:true},{listening:true},{consent:true},{conversation:'id'},{deep:true},{follow:true},{archiveUncertain:true},{planResult:{}},{turns:[{route:'standard'}]},{turns:[{route:'native',archived:true}]}])assert.equal(nativeComposerAvailable({...base,...change}),false);
});
test('native composer never falls back or inherits chart symbol',()=>{
 const x={selected:true,available:true,question:' Analyze BTCUSDT ',locale:'en',online:true,busy:false};
 assert.deepEqual(nativeComposerSubmission(x),{question:'Analyze BTCUSDT',intent:'auto',symbol:null,locale:'en'});
 for(const change of [{selected:false},{available:false},{online:false},{busy:true},{question:'x'}])assert.equal(nativeComposerSubmission({...x,...change}),null);
});
