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
