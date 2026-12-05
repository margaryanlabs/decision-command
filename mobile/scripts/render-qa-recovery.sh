#!/usr/bin/env bash
# Candidate discovery, not strict commercial acceptance; no deployment of the app.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)/mobile"
node --version
npm --version
node --input-type=module -e 'import {supportedNode} from "./scripts/release-acceptance-policy.mjs";if(!supportedNode(process.version))throw Error("UNSUPPORTED_NODE")'
echo "MOBILE_RECOVERY_CHECKOUT $(git rev-parse HEAD)"
export npm_config_registry=https://registry.npmjs.org/
export VITE_MOBILE_AI_ENABLED=false
export VITE_MOBILE_EYE_ENABLED=false
export VITE_MOBILE_INVEST_FILINGS_ENABLED=false
export VITE_MOBILE_OFFICIAL_ORIGIN_READY=false
export VETO_MOBILE_CHART_LIVE_QA=false
export VETO_MOBILE_CHART_PERF_QA=false
export VETO_MOBILE_CHART_INTERACTION_QA=false
# Generate in this disposable checkout. The lock must be reviewed and committed separately.
npm install --package-lock-only --ignore-scripts --no-audit --no-fund
node --input-type=module <<'NODE'
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {gzipSync} from 'node:zlib';
import {mobileLockBlocker} from './scripts/release-lock.mjs';
const bytes=readFileSync('package-lock.json');
const lock=JSON.parse(bytes);
const blocker=mobileLockBlocker(JSON.parse(readFileSync('package.json','utf8')),lock);
if(blocker)throw Error(blocker);
// Never emit a lock containing credential-bearing or non-public registry URLs.
for(const entry of Object.values(lock.packages)){
 if(entry.link)throw Error('LOCK_LINK_NOT_ADMITTED');
 if(entry.resolved!==undefined){
  const url=new URL(entry.resolved);
  if(url.protocol!=='https:'||url.hostname!=='registry.npmjs.org'||url.username||url.password||url.search||url.hash||url.port)throw Error('LOCK_RESOLUTION_NOT_ADMITTED');
 }
}
const encoded=gzipSync(bytes).toString('base64'),chunks=encoded.match(/.{1,1000}/g)??[];
console.log('MOBILE_LOCK_METADATA '+JSON.stringify({sha256:createHash('sha256').update(bytes).digest('hex'),bytes:bytes.length,encoding:'gzip+base64',chunks:chunks.length}));
chunks.forEach((chunk,i)=>console.log('MOBILE_LOCK_CHUNK '+(i+1)+'/'+chunks.length+' '+chunk));
NODE
npm ci --no-audit --no-fund
npm test
echo 'MOBILE_RECOVERY_UNIT PASS'
npm run qa:compile
echo 'MOBILE_RECOVERY_COMPILE PASS'
node scripts/pwa-http-smoke.mjs
echo 'MOBILE_RECOVERY_HTTP PASS'
npm run qa:pwa:browser
echo 'MOBILE_RECOVERY_BROWSER PASS'
# Only a neutral static marker is published. No app, lock, reports or user data.
mkdir -p artifacts/recovery-public
printf '%s\n' '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="robots" content="noindex,nofollow"><title>QA status</title><body>Internal QA build completed. Commercial acceptance remains pending.</body></html>' > artifacts/recovery-public/index.html
echo 'MOBILE_RECOVERY_DISCOVERY_COMPLETE commercial=HOLD'
