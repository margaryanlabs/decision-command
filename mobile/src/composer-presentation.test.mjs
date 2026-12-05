import {test} from 'node:test';
import assert from 'node:assert/strict';
import {attachmentPanelVisible,voiceNoticeVisible} from './composer-presentation.mjs';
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
