/**
 * Owner-scoped HELIX execution observability (not admission).
 *
 * All inputs are read-only records returned from existing authenticated
 * Charts endpoints. This classification MUST NEVER enable an order: the
 * database reservation, owner credential receipt, risk mandate, consent,
 * strategy release and exchange execution gate remain server authoritative.
 */
export type HelixReadinessAccount = {
  id:string;
  venue:string;
  mode:string;
  status:string;
};
export type HelixReadinessRun = {
  accountId:string;
  strategy:string;
  market:string;
  state:string;
};
export type HelixReadinessHost = {spot?:boolean;futures?:boolean}|undefined;
export type HelixDiagnostic = {
  id:string;
  venue:string;
  accountStatus:string;
  accountMode:string;
  market:"spot"|"futures"|null;
  runState:string|null;
  hostState:"ENABLED"|"DISABLED"|"UNVERIFIED"|"NOT_APPLICABLE";
  state:"REVOKED"|"RESEARCH_ONLY"|"ACCOUNT_CHECKS"|"NO_HELIX_RUN"|"EMERGENCY"|"UNVERIFIED";
  authorizedForLive:false;
};

/** Only the account/run server may say it is running: no inferred outcomes. */
export function summarizeHelixReadiness(
  accounts:readonly HelixReadinessAccount[],
  runs:readonly HelixReadinessRun[],
  host:HelixReadinessHost,
  botsAvailable:boolean,
):HelixDiagnostic[]{
  return accounts.filter(a=>a.mode==="live").map(account=>{
    const helix=runs.filter(r=>r.accountId===account.id&&r.strategy==="HELIX");
    const run=helix.find(r=>r.state==="EMERGENCY")??
      helix.find(r=>r.state==="RUNNING")??helix.find(r=>r.state==="ARMED")??helix[0];
    const market=run?.market==="spot"||run?.market==="futures"?run.market:null;
    const hostState:HelixDiagnostic["hostState"]=market===null||account.venue!=="binance"||account.status==="REVOKED"?"NOT_APPLICABLE"
      : host?.[market]===true?"ENABLED":host?.[market]===false?"DISABLED":"UNVERIFIED";
    const state:HelixDiagnostic["state"]=
      account.status==="REVOKED"?"REVOKED":
      !botsAvailable?"UNVERIFIED":
      run?.state==="EMERGENCY"?"EMERGENCY":
      account.venue!=="binance"?"RESEARCH_ONLY":
      account.status!=="LIVE_APPROVED"?"ACCOUNT_CHECKS":
      !run||market===null?"NO_HELIX_RUN":"ACCOUNT_CHECKS";
    return {
      id:account.id,venue:account.venue,
      accountStatus:account.status,accountMode:account.mode,
      market,runState:run?.state??null,hostState,state,
      authorizedForLive:false,
    };
  });
}
