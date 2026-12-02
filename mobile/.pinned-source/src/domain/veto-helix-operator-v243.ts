/**
 * HELIX V243 — read-only, deterministic account/run binding for operator UI.
 * No new trade permission and no inference from connected keys or strategies.
 */
export type HelixOperatorMarket="spot"|"futures";
export type HelixOperatorRunIdentity={
  accountId:string;market:HelixOperatorMarket;strategy:string;
};
export function matchesHelixOperatorRun(
  run:HelixOperatorRunIdentity|null|undefined, accountId:string, market:HelixOperatorMarket,
):boolean {
  return !!run&&run.strategy==="HELIX"&&run.market===market&&
    typeof run.accountId==="string"&&run.accountId.length>0&&run.accountId===accountId;
}

/** Represent a server-reported USDT limit, never a client-computed balance. */
export function formatHelixOperatorLimit(amount:unknown):string {
  if(typeof amount!=="string"||!/^(?:0|[1-9][0-9]{0,9})(?:\.[0-9]{1,8})?$/.test(amount))return "—";
  const parsed=Number(amount);
  return Number.isFinite(parsed)?
    new Intl.NumberFormat("en-US",{maximumFractionDigits:8}).format(parsed)+" USDT":"—";
}
