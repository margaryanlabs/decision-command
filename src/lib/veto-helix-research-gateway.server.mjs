import "@tanstack/react-start/server-only";
import {verifyVetoChartsUser} from "./veto-charts-auth.server.ts";
import {createHelixResearchGateway} from "../domain/veto-helix-research-gateway.mjs";
/** Server composition only. Deliberately not mounted; readPage must be a trusted
 * owner-scoped source with an independently approved lifecycle. No SQLite path
 * or source origin is accepted from HTTP requests. */
export function composeHelixResearchGateway(readPage){
 return createHelixResearchGateway({
  enabled:process.env.VETO_HELIX_RESEARCH_READ_ENABLED==="true",
  allowedOwners:(process.env.VETO_HELIX_RESEARCH_READ_OWNERS??"").split(",").map(x=>x.trim()).filter(Boolean),
  verifyUser:verifyVetoChartsUser,
  readPage
 });
}

/** Explicit host startup only: keep the returned service for its entire lifetime.
 * No runtime initialization on HTTP requests, no route mounting here. */
export async function composeHelixPrivateResearchService(runtime){
 const {parseHelixResearchReadConfig,createHelixPrivateResearchService}=await import("../domain/veto-helix-private-research-service.mjs");
 const config=parseHelixResearchReadConfig(process.env);
 if(!config)return null;
 return createHelixPrivateResearchService({runtime,config,verifyUser:verifyVetoChartsUser});
}
