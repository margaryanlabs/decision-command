import {readdirSync,readFileSync,writeFileSync,statSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../dist/',import.meta.url));
const commit=execFileSync('git',['rev-parse','HEAD'],{cwd:fileURLToPath(new URL('../',import.meta.url)),encoding:'utf8',timeout:10000}).trim();
if(!/^[a-f0-9]{40}$/.test(commit))throw Error('PWA_CHECKOUT_REQUIRED');
if(process.env.RENDER_GIT_COMMIT!==undefined&&process.env.RENDER_GIT_COMMIT!==commit)throw Error('PWA_COMMIT_MISMATCH');
const paths=['index.html','launch.js','manifest.webmanifest','icons/veto.svg','icons/veto-192.png','icons/veto-512.png','icons/veto-maskable-512.png','icons/apple-touch-icon.png'];
for(const file of readdirSync(join(root,'assets')))if(/^[A-Za-z0-9_.-]+\.(?:js|css|woff2|png|svg)$/.test(file)&&statSync(join(root,'assets',file)).isFile())paths.push('assets/'+file);
paths.sort();
const hash=createHash('sha256'),digests={};for(const p of paths){const bytes=readFileSync(join(root,p));digests[p]=createHash('sha256').update(bytes).digest('hex');hash.update(p);hash.update(bytes)}
const template=readFileSync(new URL('./sw-template.js',import.meta.url),'utf8');hash.update(template);
const version=hash.digest('hex').slice(0,24);
writeFileSync(join(root,'sw.js'),template.replace('__CACHE__','veto-mobile-shell-'+version).replace('__ASSETS__',JSON.stringify(paths)).replace('__DIGESTS__',JSON.stringify(digests)));
writeFileSync(join(root,'version.json'),JSON.stringify({version,commit}));
console.log('PWA shell version',version,'assets',paths.length);
