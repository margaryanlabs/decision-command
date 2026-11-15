/**
 * VETO Charts exchange order create response classifier.
 *
 * Financial invariant: a nonzero transport/API response is NOT by itself
 * proof that a matching engine did not execute an order.
 * Only very narrow documented deterministic validation/insufficient-funds
 * errors can be treated as REJECTED. Every unknown/provider-system response
 * remains UNKNOWN and the original clientOrderId must be reconciled.
 *
 * Sources:
 * https://bybit-exchange.github.io/docs/v5/error
 * https://www.okx.com/docs-v5/en/
 */
export type SpotCreateOutcome="ACK_CANDIDATE"|"REJECTED"|"UNKNOWN";

const BYBIT_KNOWN_PREMATCH_REJECTION=new Set([
 10001,  // malformed request parameters
 10005,  // no API key permission
 110003, // invalid order price
 110004, // insufficient wallet balance
 110007, // insufficient available balance
 110012, // insufficient available balance
 110017, // order quantity rounds to zero
]);
const OKX_KNOWN_PREMATCH_REJECTION=new Set([
 "51008", // insufficient account balance
 "51121", // quantity is not an instrument lot-size multiple
]);
export function classifyBybitSpotCreateCode(code:unknown):SpotCreateOutcome{
 if(code===0)return "ACK_CANDIDATE";
 if(typeof code==="number"&&Number.isSafeInteger(code)&&
    BYBIT_KNOWN_PREMATCH_REJECTION.has(code))return "REJECTED";
 // E.g. 10000 timeout, 10006 rate limit, 10016 internal server,
 // 110072 duplicate orderLinkId and all new/unlisted codes.
 return "UNKNOWN";
}
export function classifyOkxSpotCreateCode(
 topLevel:unknown,perOrder:unknown,
):SpotCreateOutcome{
 if(topLevel==="0"&&perOrder==="0")return "ACK_CANDIDATE";
 // Nonzero top-level code may be a request timeout (e.g. 50004).
 if(topLevel!=="0")return "UNKNOWN";
 if(typeof perOrder==="string"&&OKX_KNOWN_PREMATCH_REJECTION.has(perOrder))
  return "REJECTED";
 return "UNKNOWN";
}
