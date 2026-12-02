import test from 'node:test';
import assert from 'node:assert/strict';
import {origin,acceptsPreflight,deniesAnonymous,deniesForeignOrigin,deniesOutOfScope,preflightDiagnostic} from './api-preflight-contract.mjs';
const boundary={'access-control-allow-origin':origin,'cache-control':'private, no-store, max-age=0','vary':'Origin, Authorization, Access-Control-Request-Method, Access-Control-Request-Headers'};
const allowed={'access-control-allow-methods':'POST','access-control-allow-headers':'Authorization, Content-Type','access-control-max-age':'0'};
const response=(status,headers={})=>({status,headers:new Headers(headers)});
test('exact opt-in preflight',()=>{assert.equal(acceptsPreflight(response(204,{...boundary,...allowed}),'POST','authorization,content-type'),true)});
test('wildcard, credentials and cookie rejected',()=>{for(const extra of [{'access-control-allow-origin':'*'},{'access-control-allow-credentials':'true'},{'set-cookie':'session=fixture'}])assert.equal(acceptsPreflight(response(204,{...boundary,...allowed,...extra}),'POST','authorization,content-type'),false)});
test('overbroad methods and headers rejected',()=>{for(const extra of [{'access-control-allow-methods':'POST, DELETE'},{'access-control-allow-headers':'authorization, content-type, x-extra'},{'access-control-max-age':'600'}])assert.equal(acceptsPreflight(response(204,{...boundary,...allowed,...extra}),'POST','authorization,content-type'),false)});
test('anonymous denial must preserve privacy and exact origin',()=>{assert.equal(deniesAnonymous(response(403,boundary)),true);assert.equal(deniesAnonymous(response(401,boundary)),true);assert.equal(deniesAnonymous(response(200,boundary)),false);assert.equal(deniesAnonymous(response(403,{...boundary,'cache-control':'public'})),false);assert.equal(deniesAnonymous(response(403,{...boundary,vary:'Origin'})),false)});
test('foreign origin and out-of-scope probes fail closed',()=>{assert.equal(deniesForeignOrigin(response(403)),true);assert.equal(deniesForeignOrigin(response(403,{'access-control-allow-origin':'*'})),false);assert.equal(deniesForeignOrigin(response(204)),false);assert.equal(deniesOutOfScope(response(403,boundary)),true);assert.equal(deniesOutOfScope(response(403,{...boundary,...allowed})),false);assert.equal(deniesOutOfScope(response(204,boundary)),false)});

test('diagnostics distinguish scoped denial from unknown denial without claiming flag state',()=>{
 const {['access-control-allow-origin']:ignored,...withoutOrigin}=boundary;
 assert.equal(preflightDiagnostic(response(403,withoutOrigin)),'SCOPED_DENIAL_NO_ORIGIN');
 assert.equal(preflightDiagnostic(response(403)),'DENIAL_WITHOUT_BOUNDARY_SIGNATURE');
 assert.equal(preflightDiagnostic(response(403,boundary)),'EXPECTED_ORIGIN_PRESENT');
});
test('diagnostics never echo headers or treat unsafe CORS as valid',()=>{
 for(const extra of [{'access-control-allow-origin':'*'},{'access-control-allow-credentials':'true'},{'set-cookie':'secret=fixture'}])
  assert.equal(preflightDiagnostic(response(204,{...boundary,...extra})),'UNSAFE_RESPONSE_HEADERS');
 assert.equal(preflightDiagnostic(response(302)),'REDIRECT');
 assert.equal(preflightDiagnostic(response(503)),'UPSTREAM_UNAVAILABLE');
 assert.equal(preflightDiagnostic(response(204,{'access-control-allow-origin':'https://other.invalid'})),'UNEXPECTED_ALLOW_ORIGIN');
});
