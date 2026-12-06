// Structural preflight only: npm ci must still validate and install the full graph.
const record=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const exactVersion=/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;
export function mobileLockBlocker(manifest,lock){
 if(!record(manifest)||manifest.name!=='veto-intelligence-mobile'||!record(lock)||lock.lockfileVersion!==3||!record(lock.packages)||!record(lock.packages['']))return 'MOBILE_LOCK_SCHEMA_MISMATCH';
 const root=lock.packages[''];
 if(lock.name!==manifest.name||root.name!==manifest.name||lock.version!==manifest.version||root.version!==manifest.version)return 'MOBILE_LOCK_IDENTITY_MISMATCH';
 for(const group of ['dependencies','devDependencies','optionalDependencies','peerDependencies']){
  const expected=manifest[group]??{},actual=root[group]??{};
  if(!record(expected)||!record(actual)||Object.keys(expected).length!==Object.keys(actual).length||Object.entries(expected).some(([name,spec])=>typeof spec!=='string'||!Object.hasOwn(actual,name)||actual[name]!==spec))return 'MOBILE_LOCK_MANIFEST_MISMATCH';
  for(const [name,spec] of Object.entries(expected)){
   const entry=lock.packages['node_modules/'+name];
   if(!record(entry)||typeof entry.version!=='string'||!entry.version||entry.link===true)return 'MOBILE_LOCK_DIRECT_ENTRY_MISSING';
   if(exactVersion.test(spec)&&entry.version!==spec)return 'MOBILE_LOCK_PIN_MISMATCH';
  }
 }
 return null;
}
