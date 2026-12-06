import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {UHI_MODE_PREVIEW,UHI_DEPTH_PREVIEW} from '../.global-source/src/domain/veto-uhi-wallet-view.ts';
import {mobileEnvelope} from './ai-transport.mjs';
test('shared Hybrid labels match approved vocabulary',()=>{assert.deepEqual([...UHI_MODE_PREVIEW],['Pulse','Core','Apex','Sigma']);assert.deepEqual([...UHI_DEPTH_PREVIEW],['Auto','Instant','Medium','High','Extra High','Max']);});
test('preview remains disabled and never submits a choice',()=>{const ui=readFileSync(new URL('./mobile-intelligence-preview.jsx',import.meta.url),'utf8');assert.ok(ui.includes('VITE_MOBILE_UHI_COMMERCIAL_PREVIEW_ENABLED!=="true"'));assert.ok(ui.includes('UHI_MODE_PREVIEW.join(')&&ui.includes('UHI_DEPTH_PREVIEW.join('));assert.ok(ui.includes('Not activated'));assert.doesNotMatch(ui,/<(?:select|input|form|button)\b|\bonChange=|\bonSubmit=|aiRequest\(/);for(const action of ['unified_turn','uhi_execute'])assert.equal(mobileEnvelope(action,{}),null);assert.equal(mobileEnvelope('contextual_ask',{symbol:'BTCUSDT',locale:'en',question:'Explain BTC',external_planner:false,mode:'Sigma'}),null);});
