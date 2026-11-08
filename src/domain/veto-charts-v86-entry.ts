/**
 * VETO Charts V86 — one public product, three clear journeys.
 *
 * Historical public links /?market=ETH and /?perf=1 must keep opening the
 * terminal even after the root URL becomes the landing page.
 * Never interpret query values as route destinations (no open redirects).
 */
export const V86_LANDING_PATH="/";
export const V86_TERMINAL_PATH="/veto-charts";
export const V86_REGISTER_PATH="/register";
export const V86_LOGIN_PATH="/login";
export const V86_ACCOUNT_PATH="/account";

/** Preserve exact chart query (including invalid market for chart validation). */
export function v86LegacyChartDestination(search:string):string|null{
  if(typeof search!=="string"||search.length>2048)return null;
  const params=new URLSearchParams(search);
  if(!params.has("market")&&!params.has("perf"))return null;
  return V86_TERMINAL_PATH+search;
}

/** Public email delivery is not verified until SMTP and OTP email template are set. */
export function v86PublicEmailReadiness(flag:string|undefined):boolean{
  return flag==="true";
}
