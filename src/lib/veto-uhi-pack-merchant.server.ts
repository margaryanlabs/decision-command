/** Default-off merchant evidence composition. No checkout, database write or grant.
 * Host supplies independently authenticated merchant receipt reader, server-owned
 * order loader and bounded, unambiguous JSON parsing. No client-selected URL.
 * Re-read locked order and evidence before eventual atomic settlement.
 */
import {verifyChartsIpnSignature} from './veto-charts-payments.server.ts';
import {chartsCryptoAmount,chartsProviderPaymentId} from '../domain/veto-charts-payment-protocol.ts';
import {verifyUhiPackReceipt,type PackProof} from '../domain/veto-uhi-pack-payment.ts';
import {packEvidenceDigest} from './veto-uhi-pack-evidence.server.ts';

type Result = {state:'VERIFIED_CANDIDATE'; proof:PackProof; digest:string} |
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
    const id=p.order_id, payment=chartsProviderPaymentId(p.payment_id), status=p.payment_status;
    if(typeof id!=='string'||!orderPattern.test(id)||!payment||
       (status!=='finished'&&status!=='refunded'))return {state:'DENIED'};
    const stored=await input.readOrder(id);
    if(!enabled())return {state:'DISABLED'};
    if(!record(stored)||stored.order_id!==id||chartsProviderPaymentId(stored.provider_payment_id)!==payment)
      return {state:'DENIED'};
    const receipt=await input.fetchReceipt(payment);
    if(!enabled())return {state:'DISABLED'};
    // A stale independent response conflicting with the signed terminal event
    // must not authorize a grant. Reconciliation is required instead.
    if(!record(receipt)||receipt.payment_status!==status)return {state:'RECONCILE'};
    // Host must preserve merchant decimal lexemes; lossy JSON numbers cannot
    // be recovered safely at this boundary. Fail closed rather than round.
    if(typeof stored.pay_amount!=='string'||typeof receipt.pay_amount!=='string'||
       typeof receipt.price_amount!=='string'||(status==='finished'&&typeof receipt.actually_paid!=='string'))
      return {state:'RECONCILE'};
    const verified=verifyUhiPackReceipt(stored.user_id,stored,receipt,
      {ipnSignatureVerified:true,receiptFetchedServerSide:true});
    if(!verified.ok)return {state:'DENIED'};
    const quote=chartsCryptoAmount(receipt.pay_amount);
    const paid=status==='finished'?chartsCryptoAmount(receipt.actually_paid):null;
    if(quote===null||(status==='finished'&&paid===null))return {state:'DENIED'};
    const digest=packEvidenceDigest(verified.proof,receipt.pay_currency,quote.toString(),paid?.toString()??null);
    if(!enabled())return {state:'DISABLED'};
    return digest?{state:'VERIFIED_CANDIDATE',proof:verified.proof,digest}:{state:'RECONCILE'};
  }catch{return {state:'UNAVAILABLE'};}
}
