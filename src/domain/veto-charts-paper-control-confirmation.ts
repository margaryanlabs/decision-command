/**
 * VETO Charts forward-only virtual Paper command verification.
 *
 * HTTP success, a command receipt, or an observer feed alone are never
 * sufficient to enable another mutation. Confirm against a newly fetched,
 * identity-rechecked PRIVATE owner ledger, not another user's/public bot.
 * The SQL control RPC returns {mode:"FORWARD_PAPER",id,status}.
 *
 * This helper does not initiate retries, mutate a database or trade.
 */
export type PaperVirtualControlAction="START"|"PAUSE"|"RESUME";
export type VerifiedOwnerPaperRun={
 id:string;
 status:string;
 public_observer:boolean;
};

export function confirmPaperVirtualControl(
 action:PaperVirtualControlAction,
 receipt:unknown,
 verifiedPrivateRuns:readonly VerifiedOwnerPaperRun[]|null|undefined,
 requestedRunId?:string,
):string|null{
 if(!Array.isArray(verifiedPrivateRuns)||!receipt||
   typeof receipt!=="object"||Array.isArray(receipt))return null;
 const result=receipt as Record<string,unknown>;
 const expectedStatus=action==="PAUSE"?"PAUSED":"RUNNING";
 const id=result["id"];
 // Server IDs are UUIDs; permit the restricted legacy QA token alphabet
 // while rejecting path/URL/prototype-like keys and unbounded labels.
 if(typeof id!=="string"||!/^[A-Za-z0-9_-]{1,128}$/.test(id)||
   result["mode"]!=="FORWARD_PAPER"||
   result["status"]!==expectedStatus)return null;
 if(action!=="START"&&requestedRunId!==id)return null;
 // A command receipt does not grant ownership. Require one distinct
 // matching row in the *freshly verified* owner-only RPC response.
 const matches=verifiedPrivateRuns.filter(run=>
  run.id===id&&run.public_observer===false&&run.status===expectedStatus);
 return matches.length===1?id:null;
}
