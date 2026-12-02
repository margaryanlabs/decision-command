export const origin='https://veto-mobile-pwa-preview.onrender.com';
const tokens=value=>new Set((value??'').toLowerCase().split(',').map(x=>x.trim()).filter(Boolean));
const exact=(value,expected)=>{const actual=tokens(value);return actual.size===expected.length&&expected.every(x=>actual.has(x))};
const header=(r,name)=>r.headers.get(name);
function privateBoundary(r){
 const cache=tokens(header(r,'cache-control')),vary=tokens(header(r,'vary'));
 return header(r,'access-control-allow-origin')===origin&&!r.headers.has('access-control-allow-credentials')&&!r.headers.has('set-cookie')&&cache.has('private')&&cache.has('no-store')&&['origin','authorization','access-control-request-method','access-control-request-headers'].every(x=>vary.has(x));
}
export function acceptsPreflight(r,method,requested){
 return r.status===204&&privateBoundary(r)&&exact(header(r,'access-control-allow-methods'),[method.toLowerCase()])&&exact(header(r,'access-control-allow-headers'),requested.split(',').map(x=>x.trim().toLowerCase()))&&header(r,'access-control-max-age')==='0';
}
export function deniesAnonymous(r){return [401,403].includes(r.status)&&privateBoundary(r)}
export function deniesForeignOrigin(r){return r.status===403&&!r.headers.has('access-control-allow-origin')&&!r.headers.has('access-control-allow-credentials')}
export function deniesOutOfScope(r){return r.status===403&&privateBoundary(r)&&!r.headers.has('access-control-allow-methods')&&!r.headers.has('access-control-allow-headers')}
