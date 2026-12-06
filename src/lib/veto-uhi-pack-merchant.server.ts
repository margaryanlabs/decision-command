/** Default-off merchant evidence composition. No checkout, database write or grant.
 * Host supplies independently authenticated merchant receipt reader, server-owned
 * order loader and bounded, unambiguous JSON parsing. No client-selected URL.
 * Re-read locked order and evidence before eventual atomic settlement.
 */
import {verifyChartsIpnSignature} from './veto-charts-payments.server.ts';
import {chartsCryptoAmount,chartsProviderPaymentId} from '../domain/veto-charts-payment-protocol.ts';
import {verifyUhiPackReceipt,type PackProof} from '../domain/veto-uhi-pack-payment.ts';
import {packEvidenceDigest} from './veto-uhi-pack-evidence.server.ts';

type Result = {state:'VERIFIED_CANDIDATE'; proof:PackProof; digest:string; payCurrency:string; quoteUnits:string; paidUnits:string|null} |
  {state:'DISABLED'|'DENIED'|'RECONCILE'|'UNAVAILABLE'};
type Input = {env:Record<string,string|undefined>; payload:unknown; signature:string|null;
  readOrder:(orderId:string)=>Promise<unknown>; fetchReceipt:(paymentId:string)=>Promise<unknown>};
const record=(v:unknown):v is Record<string,unknown>=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const orderPattern=/^uhi_pack_(1000|5000|10000|25000)_[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

export async function preparePackMerchantEvidence(input:Input):Promise<Result>{
  const enabled=()=>input.env['VETO_UHI_PACK_EVIDENCE_ENABLED']==='true';
  if(!enabled())return {state:'DISABLED'};
  const secret=input.env['VETO_UHI_PACK_IPN_SECRET'];
  if(typeof secret!=='string'||secret.length<16)return {state:'UNAVAILABLE'};
  try{
    const p=input.payload;
    if(!record(p)||!verifyChartsIpnSignature(p,input.signature,secret))return {state:'DENIED'};
    const id=p["order_id"], payment=chartsProviderPaymentId(p["payment_id"]), status=p["payment_status"];
    if(typeof id!=='string'||!orderPattern.test(id)||!payment||
       (status!=='finished'&&status!=='refunded'))return {state:'DENIED'};
    const stored=await input.readOrder(id);
    if(!enabled())return {state:'DISABLED'};
    if(!record(stored)||stored["order_id"]!==id||chartsProviderPaymentId(stored["provider_payment_id"])!==payment)
      return {state:'DENIED'};
    const receipt=await input.fetchReceipt(payment);
    if(!enabled())return {state:'DISABLED'};
    // A stale independent response conflicting with the signed terminal event
    // must not authorize a grant. Reconciliation is required instead.
    if(!record(receipt)||receipt["payment_status"]!==status)return {state:'RECONCILE'};
    // Host must preserve merchant decimal lexemes; lossy JSON numbers cannot
    // be recovered safely at this boundary. Fail closed rather than round.
    if(typeof stored["pay_amount"]!=='string'||typeof receipt["pay_amount"]!=='string'||
       typeof receipt["price_amount"]!=='string'||(status==='finished'&&typeof receipt["actually_paid"]!=='string'))
      return {state:'RECONCILE'};
    const verified=verifyUhiPackReceipt(stored["user_id"],stored,receipt,
      {ipnSignatureVerified:true,receiptFetchedServerSide:true});
    if(!verified.ok)return {state:'DENIED'};
    const quote=chartsCryptoAmount(receipt["pay_amount"]);
    const paid=status==='finished'?chartsCryptoAmount(receipt["actually_paid"]):null;
    if(quote===null||(status==='finished'&&paid===null))return {state:'DENIED'};
    const payCurrency=receipt["pay_currency"];
    if(typeof payCurrency!=='string')return {state:'DENIED'};
    const quoteUnits=quote.toString(), paidUnits=paid?.toString()??null;
    const digest=packEvidenceDigest(verified.proof,payCurrency,quoteUnits,paidUnits);
    if(!enabled())return {state:'DISABLED'};
    return digest?{state:'VERIFIED_CANDIDATE',proof:verified.proof,digest,payCurrency,quoteUnits,paidUnits}:{state:'RECONCILE'};
  }catch{return {state:'UNAVAILABLE'};}
}

// Host must provide a trusted transaction runner: BEGIN, callback, COMMIT;
// reject on rollback or uncertain commit, never retry the callback automatically.
// This SQL function is owner-only in the proposed schema. Do not expose it to
// the ordinary service role or mount this adapter before isolated acceptance.
type Tx = {query:(sql:string,params:readonly unknown[])=>Promise<{rows:unknown[]}>};
type Transaction = <T>(work:(tx:Tx)=>Promise<T>)=>Promise<T>;
const terminalSql = 'select uhi_private.apply_pack_terminal_evidence($1::uuid,$2::text,$3::text,$4::text,$5::text,$6::integer,$7::integer,$8::text,$9::text,$10::numeric,$11::numeric) as outcome';
type SettlementState = 'DISABLED'|'DENIED'|'RECONCILE'|'UNAVAILABLE'|'GRANTED'|'REFUND_RECORDED'|'REPLAY';

export async function settlePackMerchantEvent(input:Input, transaction:Transaction):Promise<{state:SettlementState}>{
  const active=()=>input.env['VETO_UHI_PACK_SETTLEMENT_ENABLED']==='true' &&
    input.env['VETO_UHI_PACK_EVIDENCE_ENABLED']==='true';
  if(!active())return {state:'DISABLED'};
  const candidate=await preparePackMerchantEvidence(input);
  if(candidate.state!=='VERIFIED_CANDIDATE')return {state:candidate.state};
  if(!active())return {state:'DISABLED'};
  const {proof,digest,payCurrency,quoteUnits,paidUnits}=candidate;
  // The input contains no caller-supplied proof, amount or SQL parameters.
  const params=[proof.owner,proof.orderId,proof.providerPaymentId,proof.state,digest,
    proof.credits,proof.priceCents,proof.policyRevision,payCurrency,quoteUnits,paidUnits];
  try{
    const state=await transaction<SettlementState>(async tx=>{
      if(!active())return 'DISABLED';
      const result=await tx.query(terminalSql,params);
      if(!result || !Array.isArray(result.rows) || result.rows.length!==1 || !record(result.rows[0]))
        throw Error('INVALID_SETTLEMENT_RESULT');
      const outcome=result.rows[0]["outcome"];
      const states:Record<string,SettlementState>={disabled:'DISABLED',denied:'DENIED',
        reconcile:'RECONCILE',unavailable:'UNAVAILABLE',granted_new:'GRANTED',refund_recorded:'REFUND_RECORDED',replay:'REPLAY'};
      if(typeof outcome!=='string'||!Object.hasOwn(states,outcome) ||
        (outcome==='granted_new'&&proof.state!=='finished') ||
        (outcome==='refund_recorded'&&proof.state!=='refunded'))throw Error('INVALID_SETTLEMENT_RESULT');
      // Once a verified refund is recorded, do not roll it back merely because
      // the feature switch changed. New grants fail closed on observed loss.
      if(proof.state==='finished'&&outcome==='granted_new'&&!active())throw Error('SETTLEMENT_DISABLED');
      return states[outcome]!;
    });
    return {state};
  }catch{return {state:'RECONCILE'};}
}
