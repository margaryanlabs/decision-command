import test from 'node:test';
import assert from 'node:assert/strict';
import {releaseFeatureProfile,releaseFeatureEnvironment} from './release-profile.mjs';
const all={VITE_MOBILE_AI_ENABLED:'true',VITE_MOBILE_EYE_ENABLED:'true',VITE_MOBILE_INVEST_FILINGS_ENABLED:'true',VITE_MOBILE_OFFICIAL_ORIGIN_READY:'true'};
test('absent features are recorded as disabled rather than silently counted as full coverage',()=>{
 const p=releaseFeatureProfile({});assert.deepEqual(p.requested,{ai:false,eye:false,invest:false,official:false});assert.equal(p.scope,'LIMITED_FEATURE_CANDIDATE');assert.equal(p.commercial,'HOLD');
 assert.deepEqual(releaseFeatureEnvironment({},p),Object.fromEntries(Object.keys(all).map(k=>[k,'false'])));
});
test('all feature combinations accurately describe candidate scope and never grant commercial acceptance',()=>{
 const keys=Object.keys(all);
 for(let mask=0;mask<16;mask++){
  const env=Object.fromEntries(keys.map((k,i)=>[k,mask&(1<<i)?'true':'false']));const p=releaseFeatureProfile(env);
  assert.equal(p.scope,(mask&7)===7?'FULL_FEATURE_CANDIDATE':'LIMITED_FEATURE_CANDIDATE');assert.equal(p.privateApiOrigin,'PREVIEW_ONLY');assert.equal(p.commercial,'HOLD');assert.deepEqual(releaseFeatureEnvironment(env,p),env);
 }
});
test('noncanonical values fail closed rather than disagree with release probes',()=>{
 for(const key of Object.keys(all))for(const value of ['TRUE','1',' true ','',true,null])assert.throws(()=>releaseFeatureProfile({...all,[key]:value}),/INVALID_RELEASE_FEATURE_FLAG/);
});
test('normalized child environment preserves unrelated values but receipt excludes secrets',()=>{
 const env={VITE_MOBILE_EYE_ENABLED:'true',SECRET_FIXTURE:'never-report-this'};const p=releaseFeatureProfile(env),next=releaseFeatureEnvironment(env,p);
 assert.equal(next.SECRET_FIXTURE,'never-report-this');assert.equal(next.VITE_MOBILE_AI_ENABLED,'false');assert.equal(next.VITE_MOBILE_EYE_ENABLED,'true');assert.equal(env.VITE_MOBILE_AI_ENABLED,undefined);assert.ok(!JSON.stringify(p).includes('never-report-this'));
});
