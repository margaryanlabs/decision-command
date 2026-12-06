import {test} from 'node:test';
import assert from 'node:assert/strict';
import {attachmentPanelVisible,voiceNoticeVisible,newDialogueDisposition,composerRows,draftLimitNotice} from './composer-presentation.mjs';
test('unused attachment options stay collapsed until requested',()=>{
 assert.equal(attachmentPanelVisible(true,false,null),false);
 assert.equal(attachmentPanelVisible(true,true,null),true);
 assert.equal(attachmentPanelVisible(false,true,{state:'selected'}),false);
});
test('checking, selected and failed attachments cannot be hidden',()=>{
 for(const state of ['checking','selected','csv-inspected','unsupported','unavailable'])assert.equal(attachmentPanelVisible(true,false,{state}),true);
});
test('idle voice explanation does not consume composer space, real states remain visible',()=>{
 assert.equal(voiceNoticeVisible(true,'idle'),false);
 assert.equal(voiceNoticeVisible(false,'listening'),false);
 for(const state of ['starting','listening','speaking','timeout','permission','unavailable','draft-limit'])assert.equal(voiceNoticeVisible(true,state),true);
});

test('new dialogue protects unsaved work but never treats saved archive as local loss',()=>{
 const base={question:'',turns:[],attachmentPending:false,archiveUncertain:false,planResult:null,listening:false,busy:false,authorized:true};
 assert.equal(newDialogueDisposition(base),'RESET');
 assert.equal(newDialogueDisposition({...base,turns:[{archived:true}]}),'RESET');
 for(const change of [{question:'draft'},{turns:[{archived:false}]},{attachmentPending:true},{archiveUncertain:true},{planResult:{}},{listening:true}])assert.equal(newDialogueDisposition({...base,...change}),'CONFIRM');
 for(const change of [{busy:true},{authorized:false},{turns:null}])assert.equal(newDialogueDisposition({...base,...change}),'BLOCK');
});
test('compact composer grows for longer or multiline drafts and respects explicit expand',()=>{
 assert.equal(composerRows('',false),1);assert.equal(composerRows('BTC?',false),1);assert.equal(composerRows('x'.repeat(61),false),2);assert.equal(composerRows('a\nb',false),2);assert.equal(composerRows('',true),5);
});
test('character counter appears only near the existing transport limit',()=>{
 assert.equal(draftLimitNotice('x'.repeat(1439)),null);assert.equal(draftLimitNotice('x'.repeat(1440)),1440);assert.equal(draftLimitNotice('x'.repeat(1600)),1600);
});
