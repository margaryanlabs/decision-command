import {existsSync,readFileSync,rmSync} from "node:fs";
import {join,resolve,dirname} from "node:path";
import {fileURLToPath,pathToFileURL} from "node:url";
import {execFileSync,spawnSync} from "node:child_process";
import {createHash} from "node:crypto";
import {configIssues} from "./android-build.mjs";
const root=resolve(dirname(fileURLToPath(import.meta.url)),"..");
export function iosEnvironmentIssues({platform,nodeVersion,xcode,simulatorSdk,lock,installed,config}){
 const issues=configIssues(config);
 const [major,minor,patch]=nodeVersion.replace(/^v/,"").split(".").map(Number);
 if(!Number.isInteger(major)||major<22||(major===22&&(minor<21||(minor===21&&patch<1))))issues.push("NODE_22_21_1_REQUIRED");
 if(platform!=="darwin")issues.push("MACOS_REQUIRED");
 if(!/^Xcode [0-9]+(?:\.[0-9]+)*/m.test(xcode))issues.push("XCODE_MISSING");
 if(typeof simulatorSdk!=="string"||!simulatorSdk.trim())issues.push("IOS_SIMULATOR_SDK_MISSING");
 if(!lock)issues.push("LOCKFILE_MISSING");
 if(!installed)issues.push("IOS_DEPENDENCIES_MISSING");
 return issues;
}
export function simulatorBundleIssues({bundleId,config,indexHash,expectedHash,executable}){
 const issues=configIssues(config);
 if(bundleId!=="com.vetointelligence.mobile")issues.push("BUNDLE_ID_MISMATCH");
 if(typeof indexHash!=="string"||!/^[a-f0-9]{64}$/.test(indexHash)||indexHash!==expectedHash)issues.push("LOCAL_ASSET_MISMATCH");
 if(!executable)issues.push("EXECUTABLE_MISSING");
 return issues;
}
const probe=(command,args)=>{const r=spawnSync(command,args,{encoding:"utf8"});return r.status===0?(r.stdout||"").trim():""};
function run(command,args,cwd=root){execFileSync(command,args,{cwd,stdio:"inherit",env:{...process.env,CI:"true"}})}
const hash=path=>createHash("sha256").update(readFileSync(path)).digest("hex");
function main(){
 const config=JSON.parse(readFileSync(join(root,"capacitor.config.json"),"utf8"));
 const issues=iosEnvironmentIssues({platform:process.platform,nodeVersion:process.version,xcode:probe("xcodebuild",["-version"]),simulatorSdk:probe("xcrun",["--sdk","iphonesimulator","--show-sdk-path"]),lock:existsSync(join(root,"package-lock.json")),installed:["cli","core","ios"].every(p=>existsSync(join(root,"node_modules","@capacitor",p,"package.json"))),config});
 if(issues.length){console.error(JSON.stringify({status:"BLOCKED",issues}));process.exitCode=1;return}
 if(process.argv.includes("--check")){console.log("iOS simulator preflight PASS");return}
 run("npm",["test"]);run("npm",["run","qa:compile"]);
 const cap=join(root,"node_modules",".bin","cap");
 if(!existsSync(join(root,"ios")))run(cap,["add","ios"]);
 run(cap,["sync","ios"]);
 const project=join(root,"ios","App","App.xcodeproj"),derived=join(root,"artifacts","ios-simulator-derived");
 if(!existsSync(project))throw Error("Expected generated Capacitor Xcode project not found; inspect generated platform before continuing");
 rmSync(derived,{recursive:true,force:true});
 run("xcodebuild",["-project",project,"-scheme","App","-configuration","Debug","-sdk","iphonesimulator","-destination","generic/platform=iOS Simulator","-derivedDataPath",derived,"CODE_SIGNING_ALLOWED=NO","build"]);
 const app=join(derived,"Build","Products","Debug-iphonesimulator","App.app"),plist=join(app,"Info.plist");
 const readPlist=key=>probe("/usr/libexec/PlistBuddy",["-c","Print :"+key,plist]);
 const executable=readPlist("CFBundleExecutable");
 const bundleConfig=JSON.parse(readFileSync(join(app,"capacitor.config.json"),"utf8"));
 const bundleIssues=simulatorBundleIssues({bundleId:readPlist("CFBundleIdentifier"),config:bundleConfig,indexHash:hash(join(app,"public","index.html")),expectedHash:hash(join(root,"dist","index.html")),executable:!!executable&&/^[A-Za-z0-9_-]+$/.test(executable)&&existsSync(join(app,executable))});
 if(bundleIssues.length)throw Error(bundleIssues.join(","));
 console.log(JSON.stringify({status:"SIMULATOR_BUILD_VERIFIED",app,localIndexSha256:hash(join(app,"public","index.html")),deviceInstall:"NOT_TESTED",releaseSigning:"NOT_CONFIGURED"}));
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)main();
