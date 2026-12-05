/** Manual same-host QA only; no API, daemon, scheduler or browser entry. */
import {spawnSync} from "node:child_process";
import {fileURLToPath} from "node:url";
import {projectNativeSpotFlow} from "./native-spot-flow.mjs";
const cwd=fileURLToPath(new URL("../veto_research/",import.meta.url));
const STEP=3600000,MAX_AGE=2*STEP;
const fail=reason=>({state:"INSUFFICIENT_DATA",reason,score:null,commercialReady:false,tradeAuthorized:false});
export function runNativeSpotQA(symbol,period,{env=process.env,clock=Date.now,spawn=spawnSync}={}){
 if(env.VETO_SENTINEL_SPOT_QA_ENABLED!=="true"||env.VETO_MARKET_BRIEF_SOURCE_APPROVED!=="true")return fail("QA_DISABLED");
 const start=clock();
 if(!["BTCUSDT","ETHUSDT","SOLUSDT"].includes(symbol)||!Number.isSafeInteger(period)||period<1e12||period%STEP||!Number.isSafeInteger(start)||period>start||start-period>MAX_AGE)return fail("INVALID_REQUEST");
 let child;
 try{
  child=spawn("python3",["-m","veto_research.sentinel_spot_archive_cli",symbol,String(period)],{cwd,env,encoding:"utf8",timeout:25000,killSignal:"SIGKILL",maxBuffer:65536,stdio:["ignore","pipe","pipe"],shell:false});
 }catch{return fail("PRODUCER_UNAVAILABLE")}
 if(child&&!child.error&&child.status===4)return fail("NO_COMPLETED_OBSERVATION");
 if(child&&!child.error&&child.status===5)return fail("RIGHTS_NOT_ADMITTED");
 if(!child||child.error||child.status!==0||typeof child.stdout!=="string"||!child.stdout.length||Buffer.byteLength(child.stdout)>65536)return fail("PRODUCER_UNAVAILABLE");
 let envelope;
 try{envelope=JSON.parse(child.stdout)}catch{return fail("INVALID_PRODUCER_OUTPUT")}
 const now=clock();
 if(!Number.isSafeInteger(now)||now<start||now-start>25000||envelope?.receipt?.eventAt!==period)return fail("REQUEST_EXPIRED_OR_MISMATCHED");
 const projected=projectNativeSpotFlow(envelope,symbol,now,now,MAX_AGE);
 if(projected.state!=="OBSERVED_FEATURES")return projected;
 return {...projected,transport:"LOCAL_SUBPROCESS_QA",producerAuthentication:"LOCAL_PROCESS_TRUST_ONLY",runtimeAdmission:"QA_ONLY"};
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===process.argv[1]){
 const args=process.argv.slice(2);
 const result=args.length===2&&/^\d{13}$/.test(args[1])?runNativeSpotQA(args[0],Number(args[1])):fail("INVALID_REQUEST");
 console.log(JSON.stringify(result));
 process.exitCode=result.state==="OBSERVED_FEATURES"?0:1;
}
