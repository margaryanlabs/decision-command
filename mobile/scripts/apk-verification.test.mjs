import {test} from 'node:test';
import assert from 'node:assert/strict';
import {debugMetadataIssues,verifyDebugApk} from './apk-verification.mjs';
const good="package: name='com.vetointelligence.mobile' versionCode='1'\napplication-debuggable\nlaunchable-activity: name='com.vetointelligence.mobile.MainActivity'\n";
test('debug package metadata accepted',()=>assert.deepEqual(debugMetadataIssues(good),[]));
test('incorrect package identity rejected',()=>assert.deepEqual(debugMetadataIssues(good.replace('com.vetointelligence.mobile','other.app')),['APK_APP_ID_MISMATCH']));
test('release or missing launch activity rejected',()=>assert.deepEqual(debugMetadataIssues(good.split('\n')[0]),['APK_DEBUG_FLAG_MISSING','APK_LAUNCH_ACTIVITY_MISSING']));
test('missing APK rejected before running SDK tools',()=>assert.throws(()=>verifyDebugApk('/nonexistent/veto.apk','/sdk'),/APK_MISSING_OR_EMPTY/));
