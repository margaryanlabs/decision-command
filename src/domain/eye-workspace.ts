export type EyeWorkspace="overview"|"world"|"markets"|"analysis"|"news";
const targets:Readonly<Record<string,EyeWorkspace>>=Object.freeze({
 "eye-world-brief":"overview","atlas-sentinel":"overview","atlas-sentinel-evidence":"analysis","atlas-relationship-lab":"analysis","eye-global":"world","atlas-watch":"world","eye-intelligence-network":"markets",
 "eye-market":"markets","eye-pulse":"analysis","veto-eye-impact-research":"analysis",
 "eye-research-tools":"analysis","eye-world-economy":"analysis","eye-daily-relationships":"analysis",
 "eye-council":"analysis","eye-official-macro":"analysis","eye-impact":"news",
 "eye-lite-priority":"news","eye-lite-context":"news"
});
export function eyeWorkspaceForAnchor(id:string):EyeWorkspace|null{
 return Object.hasOwn(targets,id)?targets[id]!:null;
}
