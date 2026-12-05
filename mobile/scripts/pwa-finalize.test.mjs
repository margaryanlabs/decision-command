import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,copyFileSync,writeFileSync,readFileSync,rmSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync,spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
const names=['index.html','launch.js','manifest.webmanifest','icons/veto.svg','icons/veto-192.png','icons/veto-512.png','icons/veto-maskable-512.png','icons/apple-touch-icon.png','assets/app.js'];
function fixture(t){
 const root=mkdtempSync(join(tmpdir(),'veto-finalize-'));t.after(()=>rmSync(root,{recursive:true,force:true}));
 const scripts=join(root,'mobile','scripts'),dist=join(root,'mobile','dist');
 mkdirSync(scripts,{recursive:true});mkdirSync(join(dist,'icons'),{recursive:true});mkdirSync(join(dist,'assets'),{recursive:true});
 for(const name of ['pwa-finalize.mjs','sw-template.js'])copyFileSync(new URL('./'+name,import.meta.url),join(scripts,name));
 for(const name of names)writeFileSync(join(dist,name),'fixture '+name);
 const git=args=>execFileSync('git',args,{cwd:root,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
 git(['init','-q']);git(['-c','user.name=Fixture','-c','user.email=fixture@example.invalid','commit','--allow-empty','-qm','fixture']);
 const head=git(['rev-parse','HEAD']);
 const run=render=>{const env={...process.env};delete env.RENDER_GIT_COMMIT;if(render!==undefined)env.RENDER_GIT_COMMIT=render;return spawnSync(process.execPath,[join(scripts,'pwa-finalize.mjs')],{cwd:root,env,encoding:'utf8',timeout:10000})};
 return {dist,head,run};
}
test('local finalization records actual checkout and verifies exact static digests',t=>{
 const f=fixture(t),r=f.run();assert.equal(r.status,0,r.stderr);
 const v=JSON.parse(readFileSync(join(f.dist,'version.json'),'utf8'));assert.equal(v.commit,f.head);assert.match(v.version,/^[a-f0-9]{24}$/);
 const sw=readFileSync(join(f.dist,'sw.js'),'utf8'),digests=JSON.parse(sw.match(/const DIGESTS = (\{[^\n]+\});/)[1]);
 assert.deepEqual(Object.keys(digests).sort(),names.slice().sort());
 for(const name of names)assert.equal(digests[name],createHash('sha256').update(readFileSync(join(f.dist,name))).digest('hex'));
 assert.equal(f.run(f.head).status,0);
});
test('conflicting Render commit prevents finalization',t=>{
 const f=fixture(t),r=f.run('0'.repeat(40));assert.notEqual(r.status,0);assert.match(r.stderr,/PWA_COMMIT_MISMATCH/);assert.equal(existsSync(join(f.dist,'version.json')),false);assert.equal(existsSync(join(f.dist,'sw.js')),false);
});
