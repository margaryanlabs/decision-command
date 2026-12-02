import {existsSync,readdirSync,statSync} from 'node:fs';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
export const EXPECTED_APP_ID='com.vetointelligence.mobile';
export function debugMetadataIssues(badging){
 const packageName=/^package: name='([^']+)'/m.exec(badging)?.[1];
 const issues=[];
 if(packageName!==EXPECTED_APP_ID)issues.push('APK_APP_ID_MISMATCH');
 if(!/^application-debuggable\s*$/m.test(badging))issues.push('APK_DEBUG_FLAG_MISSING');
 if(!/^launchable-activity: name='[^']+'/m.test(badging))issues.push('APK_LAUNCH_ACTIVITY_MISSING');
 return issues;
}
export function verifyDebugApk(apk,sdk){
 if(!existsSync(apk)||!statSync(apk).isFile()||statSync(apk).size===0)throw Error('APK_MISSING_OR_EMPTY');
 const root=join(sdk,'build-tools');
 if(!existsSync(root))throw Error('ANDROID_BUILD_TOOLS_MISSING');
 const versions=readdirSync(root).filter(x=>/^\d+\.\d+\.\d+$/.test(x)).sort((a,b)=>b.localeCompare(a,undefined,{numeric:true}));
 const dir=versions.map(x=>join(root,x)).find(x=>existsSync(join(x,'aapt'))&&existsSync(join(x,'apksigner')));
 if(!dir)throw Error('APK_VALIDATION_TOOLS_MISSING');
 const badging=execFileSync(join(dir,'aapt'),['dump','badging',apk],{encoding:'utf8'});
 const issues=debugMetadataIssues(badging);
 if(issues.length)throw Error(issues.join(','));
 execFileSync(join(dir,'apksigner'),['verify','--verbose',apk],{stdio:'inherit'});
}
