// Local, explicitly invoked acceptance only. No install, deploy, DB or market capture.
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync,mkdirSync,realpathSync,existsSync} from 'node:fs';
import {resolve,dirname,relative,isAbsolute,sep,join} from 'node:path';
import {fileURLToPath} from 'node:url';
const fail=message=>{throw Error(message);};
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const [mode,expected,outArg]=process.argv.slice(2);
if(!['--preflight','--run-local'].includes(mode)||!/^[a-f0-9]{40}$/.test(expected??'')||!outArg||process.argv.length!==5)fail('Usage: node scripts/helix-runtime-acceptance.mjs --preflight|--run-local COMMIT_SHA EXTERNAL_NEW_DIRECTORY');
const env=Object.fromEntries(['PATH','HOME','USERPROFILE','TMPDIR','TMP','TEMP','SystemRoot','SYSTEMROOT','WINDIR'].filter(k=>process.env[k]!==undefined).map(k=>[k,process.env[k]]));
Object.assign(env,{CI:'1',NO_COLOR:'1',npm_config_offline:'true',npm_config_audit:'false',npm_config_fund:'false',npm_config_update_notifier:'false'});
const run=(cmd,args,timeout=15000)=>spawnSync(cmd,args,{cwd:root,env,encoding:'utf8',timeout,maxBuffer:64*1024*1024,windowsHide:true});
const requireOutput=(cmd,args)=>{const r=run(cmd,args);if(r.error||r.status!==0)fail(`${cmd} ${args.join(' ')} failed`);return r.stdout.trim();};
const top=realpathSync(requireOutput('git',['rev-parse','--show-toplevel']));
if(top!==realpathSync(root))fail('Full repository root required');
if(requireOutput('git',['rev-parse','HEAD'])!==expected)fail('HEAD mismatch');
if(requireOutput('git',['status','--porcelain','--untracked-files=all'])!=='')fail('Clean isolated checkout required');
const [major,minor]=process.versions.node.split('.').map(Number);
if(major!==22||minor<16)fail('Node 22.16+ within major 22 required');
const lock=join(root,'package-lock.json'),pkg=join(root,'package.json');
if(!existsSync(lock)||!existsSync(pkg))fail('Tracked package and lockfile required');
requireOutput('git',['ls-files','--error-unmatch','package-lock.json','package.json']);
const manifest=JSON.parse(readFileSync(pkg,'utf8'));
if(typeof manifest.scripts?.['test:helix']!=='string')fail('Existing HELIX test script missing');
if(!existsSync(join(root,'node_modules')))fail('Install reviewed locked dependencies in the isolated environment first');
const requested=resolve(outArg),out=join(realpathSync(dirname(requested)),requested.split(sep).at(-1));
const rel=relative(top,out);if(rel===''||(!isAbsolute(rel)&&rel!=='..'&&!rel.startsWith('..'+sep)))fail('Evidence directory must be outside checkout');
if(existsSync(out))fail('Evidence directory must not exist');
const receipt={classification:'LOCAL_RUNTIME_ACCEPTANCE_ONLY',commit:expected,node:process.version,lockSHA256:hash(readFileSync(lock)),packageSHA256:hash(readFileSync(pkg)),mode,checks:[],paperAuthorized:false,liveAuthorized:false,fullAcceptance:false};
if(mode==='--preflight'){process.stdout.write(JSON.stringify(receipt,null,2)+'\n');process.exit(0);}
mkdirSync(out,{mode:0o700});
function step(name,cmd,args,timeout){const r=run(cmd,args,timeout),stdout=r.stdout??'',stderr=r.stderr??'';writeFileSync(join(out,name+'.stdout.log'),stdout,{flag:'wx'});writeFileSync(join(out,name+'.stderr.log'),stderr,{flag:'wx'});const ok=!r.error&&r.status===0;receipt.checks.push({name,ok,exitCode:r.status,signal:r.signal,error:r.error?.code??null,stdoutSHA256:hash(stdout),stderrSHA256:hash(stderr)});if(!ok)fail(name+' failed; inspect local evidence');}
try{
 step('helix-tests',process.platform==='win32'?'npm.cmd':'npm',['run','test:helix'],600000);
 for(const suffix of ['a','b'])step('package-'+suffix,process.execPath,['scripts/package-veto-helix-qa-edge.mjs',join(out,'bundle-'+suffix)],120000);
 const name='helix-qa-package-manifest.json',a=readFileSync(join(out,'bundle-a',name)),b=readFileSync(join(out,'bundle-b',name));
 if(!a.equals(b))fail('Package manifest differs');
 const m=JSON.parse(a);if(m.paperEnabledByPackage!==false||m.hasScheduler!==false||!Array.isArray(m.generatedFiles)||!m.generatedFiles.length)fail('Unsafe package manifest');
 const seen=new Set();for(const f of m.generatedFiles){if(!/^[\w.-]+$/.test(f.name)||f.name==='.'||f.name==='..'||seen.has(f.name)||!/^[a-f0-9]{64}$/.test(f.sha256))fail('Invalid manifest entry');seen.add(f.name);for(const suffix of ['a','b'])if(hash(readFileSync(join(out,'bundle-'+suffix,f.name)))!==f.sha256)fail('Package hash mismatch');}
 receipt.checks.push({name:'package-repeatability',ok:true,files:seen.size,manifestSHA256:hash(a)});
 receipt.localStagePassed=true;
}catch(e){receipt.localStagePassed=false;receipt.failure=String(e);process.exitCode=1;}
finally{receipt.remaining=['full repository typecheck/build','Deno check','disposable PostgreSQL/RLS/transactional/funding tests','authorized real public WebSocket capture/replay','independent alpha validation'];writeFileSync(join(out,'receipt.json'),JSON.stringify(receipt,null,2)+'\n',{flag:'wx'});process.stdout.write(JSON.stringify(receipt,null,2)+'\n');}
