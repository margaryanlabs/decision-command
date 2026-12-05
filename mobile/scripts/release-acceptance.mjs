// Run from an existing clean, dependency-installed checkout. No installation or deployment.
import {spawnSync} from 'node:child_process';
import {mkdirSync,writeFileSync,existsSync,readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {resolve,join} from 'node:path';
import {acceptanceStages,supportedNode,machineAcceptance,stageEnvironment,validBrowserReceipt,releaseInputBlocker} from './release-acceptance-policy.mjs';
import {releaseFeatureProfile,releaseFeatureEnvironment} from './release-profile.mjs';
import {mobileLockBlocker} from './release-lock.mjs';
const cwd=fileURLToPath(new URL('../',import.meta.url));
const out=join(resolve(cwd,process.env.VETO_MOBILE_QA_SCREENSHOTS||'qa-mobile-acceptance'),new Date().toISOString().replace(/[:.]/g,'-')+'-'+process.pid);
mkdirSync(out,{recursive:true});
const report={schema:1,startedAt:new Date().toISOString(),node:process.version,commit:null,dependencyLockSha256:null,profile:null,machine:'HOLD',commercial:'HOLD',manual:{authenticatedTwoUserIsolation:'NOT_TESTED',subscriptionEntitlements:'NOT_TESTED',physicalAndroidFold:'NOT_TESTED',physicalIosSafari:'NOT_TESTED',ownerAcceptance:'NOT_TESTED',privateDocumentGateway:'NOT_TESTED'},stages:[]};
const write=()=>writeFileSync(join(out,'commercial-acceptance.json'),JSON.stringify(report,null,2)+'\n');
try{
 report.profile=releaseFeatureProfile(process.env);
 const releaseEnv=releaseFeatureEnvironment(process.env,report.profile);
 const git=spawnSync('git',['rev-parse','HEAD'],{cwd,encoding:'utf8',timeout:10000});
 if(git.status!==0||!/^[a-f0-9]{40}$/.test(git.stdout.trim()))throw Error('CHECKOUT_REQUIRED');
 report.commit=git.stdout.trim();
 const clean=spawnSync('git',['status','--porcelain','--untracked-files=all'],{cwd,encoding:'utf8',timeout:10000});
 if(clean.status!==0)throw Error('CHECKOUT_STATUS_UNAVAILABLE');
 if(clean.stdout.trim())throw Error('CLEAN_CHECKOUT_REQUIRED');
 if(!supportedNode(process.version))throw Error('NODE_22_21_1_OR_NEWER_REQUIRED');
 const tracked=spawnSync('git',['ls-files','--error-unmatch','--','package-lock.json'],{cwd,encoding:'utf8',timeout:10000});
 const lockTracked=tracked.status===0&&tracked.stdout.trim()==='package-lock.json';
 const lockHash=lockTracked&&existsSync(join(cwd,'package-lock.json'))?createHash('sha256').update(readFileSync(join(cwd,'package-lock.json'))).digest('hex'):null;
 const inputBlocker=releaseInputBlocker({status:clean.stdout,lockTracked,lockHash});
 if(inputBlocker)throw Error(inputBlocker);
 const lockBlocker=mobileLockBlocker(JSON.parse(readFileSync(join(cwd,'package.json'),'utf8')),JSON.parse(readFileSync(join(cwd,'package-lock.json'),'utf8')));
 if(lockBlocker)throw Error(lockBlocker);
 report.dependencyLockSha256=lockHash;
 if(!process.env.npm_execpath||!existsSync(join(cwd,'node_modules','playwright','package.json')))throw Error('INSTALLED_MOBILE_DEPENDENCIES_REQUIRED');
 let blocked=false;
 for(const stage of acceptanceStages){
  const entry={id:stage.id,state:'NOT_RUN'};report.stages.push(entry);
  if(blocked){write();continue;}
  const started=Date.now();entry.startedAt=new Date(started).toISOString();entry.state='RUNNING';write();
  const args=stage.script?[process.env.npm_execpath,'run',stage.script]:[stage.file];
  const result=spawnSync(process.execPath,args,{cwd,env:stageEnvironment(releaseEnv,out,stage.live===true),stdio:'inherit',timeout:stage.live?1800000:600000});
  entry.finishedAt=new Date().toISOString();entry.durationMs=Date.now()-started;entry.exitCode=result.status;entry.state=result.status===0&&!result.error?'PASS':'BLOCKED';
  if(stage.live&&entry.state==='PASS'){
   // A skipped opt-in run or stale artifacts must not count as current acceptance.
   for(const [file,kind] of [['mobile-chart-performance.json','performance'],['mobile-chart-interaction.json','interaction']]){
    try{const receipt=JSON.parse(readFileSync(join(out,file),'utf8'));if(!validBrowserReceipt(kind,receipt,entry.startedAt,entry.finishedAt))throw Error('bad receipt');}
    catch{entry.state='BLOCKED';entry.reason='MISSING_OR_INCOMPLETE_BROWSER_RECEIPT';}
   }
  }
  if(result.error)entry.reason=result.error.code||'PROCESS_ERROR';
  blocked=entry.state!=='PASS';write();
 }
 const finalStatus=spawnSync('git',['status','--porcelain','--untracked-files=all'],{cwd,encoding:'utf8',timeout:10000});
 const finalHead=spawnSync('git',['rev-parse','HEAD'],{cwd,encoding:'utf8',timeout:10000});
 const finalHash=createHash('sha256').update(readFileSync(join(cwd,'package-lock.json'))).digest('hex');
 if(finalStatus.status!==0||finalHead.status!==0||finalHead.stdout.trim()!==report.commit||finalHash!==report.dependencyLockSha256||finalStatus.stdout.trim())throw Error('RELEASE_INPUT_CHANGED_DURING_QA');
 report.machine=machineAcceptance(report.stages);
}catch(e){report.blocker=String(e.message??e);}
finally{report.finishedAt=new Date().toISOString();write();console.log('MOBILE_COMMERCIAL_ACCEPTANCE '+JSON.stringify({commit:report.commit,machine:report.machine,commercial:report.commercial,scope:report.profile?.scope??'UNKNOWN',report:join(out,'commercial-acceptance.json')}));}
if(report.machine!=='PASS')process.exitCode=1;
