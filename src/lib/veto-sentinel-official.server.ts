import "@tanstack/react-start/server-only";
import {v3RightsAdmission} from "../domain/veto-ai-v3-data-rights";
import {fxV3CurrentContext} from "./veto-global-market-data.server";
import {treasuryV3CurrentContext} from "./veto-us-treasury-rates.server";
import {projectOfficialReference,type OfficialRequest,type OfficialReference} from "../domain/veto-sentinel-official-reference.mjs";

/** Operator research candidate; not an endpoint, caller must enforce role.
 * Reuse V3 gates and existing capture/cache path. No client route or scheduler. */
export async function sentinelOfficialCurrent(request:OfficialRequest):Promise<OfficialReference>{
 const unavailable=(reason:string):OfficialReference=>({state:"INSUFFICIENT_DATA",reason,score:null,tradeAuthorized:false,commercialReady:false});
 if(!request||!["FX_REFERENCE","TREASURY_CURVE"].includes(request.kind))return unavailable("INVALID_REQUEST");
 const scope=request.kind==="FX_REFERENCE"?"ECB_REFERENCE":"US_TREASURY_PAR";
 const initial=v3RightsAdmission(scope,process.env,Date.now());
 if(!initial.allowed)return unavailable("RIGHTS_NOT_ADMITTED");
 const context=request.kind==="FX_REFERENCE"?await fxV3CurrentContext(request.symbol):await treasuryV3CurrentContext();
 const now=Date.now(),current=v3RightsAdmission(scope,process.env,now);
 if(!current.allowed||current.reviewId!==initial.reviewId||current.expiresMs!==initial.expiresMs)return unavailable("RIGHTS_CHANGED");
 return projectOfficialReference(context,request,current,now);
}
