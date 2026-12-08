import {definePlugin} from "nitro";
export default definePlugin(async nitro=>{
 if(!["development","test"].includes(process.env["NODE_ENV"]??"")||process.env["VETO_HELIX_RESEARCH_HOST_MODE"]!=="LOCAL_QA"||process.env["VETO_HELIX_RESEARCH_READ_ENABLED"]!=="true")return;
 const {startHelixResearchQaHost,stopHelixResearchQaHost}=await import("../src/lib/veto-helix-research-host.server");
 nitro.hooks.hook("close",()=>stopHelixResearchQaHost());
 await startHelixResearchQaHost();
});
