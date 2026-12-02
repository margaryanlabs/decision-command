import {existsSync,readFileSync,mkdirSync,copyFileSync,writeFileSync} from "node:fs";
import {join,dirname,resolve} from "node:path";
import {fileURLToPath,pathToFileURL} from "node:url";
import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";
import {verifyDebugApk} from "./apk-verification.mjs";
const root=resolve(dirname(fileURLToPath(import.meta.url)),"..");
export function configIssues(c){
 const issues=[];
 if(c.appId!=="com.vetointelligence.mobile")issues.push("APP_ID_MISMATCH");
 if(c.webDir!=="dist")issues.push("WEB_DIR_MISMATCH");
 if(c.server!==undefined)issues.push("REMOTE_SERVER_CONFIG_FORBIDDEN");
 return issues;
}
export function checkEnvironment({nodeVersion,javaVersion,sdk,exists,lock,installed,config}){
 const issues=configIssues(config);
 const [major,minor,patch]=nodeVersion.replace(/^v/,"").split(".").map(Number);
 if(major<22||(major===22&&(minor<21||(minor===21&&patch<1))))issues.push("NODE_22_21_1_REQUIRED");
 if(!/version "21(?:[."])/.test(javaVersion))issues.push("JAVA_21_REQUIRED");
 if(!sdk||!exists(join(sdk,"platforms","android-36","android.jar")))issues.push("ANDROID_SDK_36_MISSING");
 if(!lock)issues.push("LOCKFILE_MISSING");
 if(!installed)issues.push("DEPENDENCIES_MISSING");
 return issues;
}
function run(command,args,cwd=root){execFileSync(command,args,{cwd,stdio:"inherit",env:{...process.env,CI:"true"}})}
function main(){
 const config=JSON.parse(readFileSync(join(root,"capacitor.config.json"),"utf8"));
 const sdk=process.env.ANDROID_HOME||process.env.ANDROID_SDK_ROOT||"";
 const result=spawnSync("java",["-version"],{encoding:"utf8"});
 const javaVersion=(result.stdout||"")+(result.stderr||"");
 const issues=checkEnvironment({nodeVersion:process.version,javaVersion,sdk,exists:existsSync,lock:existsSync(join(root,"package-lock.json")),installed:existsSync(join(root,"node_modules","@capacitor","cli","package.json")),config});
 if(issues.length){console.error(JSON.stringify({status:"BLOCKED",issues}));process.exitCode=1;return}
 if(process.argv.includes("--check")){console.log("Android preflight PASS");return}
 if(process.platform==="win32")throw Error("Use Linux/macOS or WSL for this build script");
 run("npm",["test"]);run("npm",["run","build"]);
 const cap=join(root,"node_modules",".bin","cap");
 if(!existsSync(join(root,"android")))run(cap,["add","android"]);
 run(cap,["sync","android"]);
 run("./gradlew",["--no-daemon",":app:assembleDebug"],join(root,"android"));
 const src=join(root,"android","app","build","outputs","apk","debug","app-debug.apk");
 const out=join(root,"artifacts","veto-intelligence-debug.apk");
 verifyDebugApk(src,sdk);
 mkdirSync(dirname(out),{recursive:true});copyFileSync(src,out);
 const hash=createHash("sha256").update(readFileSync(out)).digest("hex");
 writeFileSync(out+".sha256",hash+"  veto-intelligence-debug.apk\n");
 console.log("Debug APK SHA256:",hash);
}
import {spawnSync} from "node:child_process";
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)main();
