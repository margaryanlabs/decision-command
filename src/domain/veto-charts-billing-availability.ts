/**
 * Charts-only merchant availability and renewal destination.
 *
 * Never turn a merchant-wide "ready" value into entitlement, authorization,
 * or permission to buy a particular SKU. The billing route still makes the
 * final server-side decision and verifies the authenticated Charts owner.
 */
export type EnabledChartsCheckoutPlan="PLUS"|"PRO"|"HELIX";

/** The endpoint is unauthenticated network data; reject unknown shapes. */
export function parseChartsCheckoutAvailability(value:unknown):readonly EnabledChartsCheckoutPlan[]{
 if(!value||typeof value!=="object"||Array.isArray(value))return [];
 const payload=value as Record<string,unknown>;
 if(payload["ready"]!==true||!Array.isArray(payload["plans"]))return [];
 const plans=new Set<EnabledChartsCheckoutPlan>();
 for(const plan of payload["plans"]){
  if(plan==="PLUS"||plan==="PRO"||plan==="HELIX")plans.add(plan);
 }
 return [...plans];
}

/** HELIX is a distinct product: never advertise it as Plus or Pro. */
export function availableChartsStorefrontPlans(
 enabled:readonly EnabledChartsCheckoutPlan[],
):readonly ("PLUS"|"PRO")[]{
 return (["PLUS","PRO"] as const).filter(plan=>enabled.includes(plan));
}

/** Refuse incomplete or unsupported renewal paths, including annual HELIX. */
export function verifiedChartsRenewalHref(
 tier:unknown,cycle:unknown,enabled:readonly EnabledChartsCheckoutPlan[],
):string|null{
 if(tier!=="PLUS"&&tier!=="PRO"&&tier!=="HELIX")return null;
 if(cycle!=="monthly"&&cycle!=="annual")return null;
 if(tier==="HELIX"&&cycle!=="monthly")return null;
 if(!enabled.includes(tier))return null;
 return "/billing?plan="+tier+"&cycle="+cycle;
}

/** Reference for an authenticated lookup. This never proves invoice ownership. */
export function readChartsInvoiceId(search:string):string|null{
 const ids=new URLSearchParams(search).getAll("orderId");
 const id=ids[0];
 return ids.length===1&&typeof id==="string"&&
  /^vc_(?:(?:plus|pro|research)_(?:monthly|annual)|helix_monthly)_[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(id)
  ?id:null;
}
