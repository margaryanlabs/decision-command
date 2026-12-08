import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {dirname,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
// Historical exact-object replay for Foundation 066, not a general acceptance gate.
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const sourceHead='f0a2914d8ecf5128b568a4e599fe77996a523d16';
const manifest={
 'src/domain/veto-helix-dataset-admission.mjs':'8b971a93784c07624ef496279f506c8912297cb9',
 'src/domain/veto-helix-reference-backtest.mjs':'2a94c9e85f142dd9846bf71205ded3eac6a3b875',
 'src/domain/veto-helix-research-custody.mjs':'e303d5e80cfe74888d366e49357a92a9209df556',
 'src/domain/veto-helix-research-dispatch.mjs':'4f409ea7cebbd4c8cd5b6860d8c955d1c5a95deb',
 'src/domain/veto-helix-research-orchestrator.mjs':'2c3a21cdb9c9ad0d6f0a299f4ec072b152b378e4',
 'src/domain/veto-helix-research-state.mjs':'1cb9addba11c8edcc0c92b6be9ddc2050717f55e',
 'src/domain/veto-helix-research-worker.mjs':'dd81c7892269c25e3d6bde2fb75ee0526bf05d5c',
 'src/domain/veto-helix-robustness.mjs':'63e326ccaf8d7ef6a37559504be700db7501d34b',
 'src/domain/veto-helix-sensitivity.mjs':'88ab36f5eb8a71a6a8195bc4f2e69296d8ca88af',
 'src/domain/veto-helix-validation-plan.ts':'a1fb3f7623094256167c8d1a8bee70e5524fabc1',
 'tests/veto-renaissance-helix-research-custody.test.mjs':'c9e39863cf881172f8c811c13cc451e16924d549',
 'tests/veto-renaissance-helix-research-dispatch.test.mjs':'ba26faf91ef28d3ded18e18ce37c1f8b5833e1cc'
};
for(const [path,expected] of Object.entries(manifest)){
 const bytes=readFileSync(resolve(root,path));
 const actual=createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex');
 if(actual!==expected)throw Error(`BLOB_MISMATCH: ${path}`);
}
console.log(`Verified ${Object.keys(manifest).length} historical blobs from ${sourceHead}; Node ${process.version}`);
const tests=Object.keys(manifest).filter(p=>p.startsWith('tests/'));
const result=spawnSync(process.execPath,['--experimental-strip-types','--test',...tests],{cwd:root,stdio:'inherit',timeout:60000,env:{}});
if(result.error)throw result.error;
process.exitCode=result.status===0?0:1;
