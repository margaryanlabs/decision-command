/** Pure settlement decision over trusted, transaction-locked facts.
 * No DB mutation, merchant call, entitlement, or execution authority.
 * Caller must verify receipt, canonical evidence digest and global binding
 * independently and keep all relevant locks through atomic application.
 */
import type {PackProof} from './veto-uhi-pack-payment.ts';

type Binding = {product:'UHI_PACK'|'CHARTS'; owner:string; orderId:string; paymentId:string};
type Lot = {sourceKey:string; issued:number; revoked:boolean};
type Snapshot = {
  owner:string; orderId:string; credits:number; priceCents:number; policyRevision:string;
  paymentId:string; binding:Binding|null; state:'pending'|'settled'|'refunded';
  finishedDigest:string|null; refundDigest:string|null; lot:Lot|null;
};
type Decision = 'DENY'|'RECONCILE'|'GRANT_NEW'|'RECORD_REFUND'|'REVOKE_LOT'|'REPLAY';
const hash = (v:unknown):v is string => typeof v==='string' && /^[0-9a-f]{64}$/.test(v);

export function planPackSettlement(proof:PackProof, receiptDigest:unknown, s:Snapshot):Decision {
  if (!proof || !s || !hash(receiptDigest) || proof.provider!=='NOWPAYMENTS' ||
      (proof.state!=='finished' && proof.state!=='refunded') ||
      proof.owner!==s.owner || proof.orderId!==s.orderId || proof.credits!==s.credits ||
      proof.priceCents!==s.priceCents || proof.policyRevision!==s.policyRevision ||
      proof.providerPaymentId!==s.paymentId) return 'DENY';
  const b=s.binding;
  if (!b || b.product!=='UHI_PACK' || b.owner!==s.owner || b.orderId!==s.orderId ||
      b.paymentId!==s.paymentId) return 'DENY';
  const lot=s.lot;
  if (lot!==null && (!lot || lot.sourceKey!==`pack:${s.orderId}` || lot.issued!==s.credits ||
      typeof lot.revoked!=='boolean')) return 'RECONCILE';
  if (s.state==='pending') {
    if (lot!==null || s.finishedDigest!==null || s.refundDigest!==null) return 'RECONCILE';
    return proof.state==='finished'?'GRANT_NEW':'RECORD_REFUND';
  }
  if (s.state==='settled') {
    if (!lot || lot.revoked || !hash(s.finishedDigest) || s.refundDigest!==null) return 'RECONCILE';
    if (proof.state==='refunded') return 'REVOKE_LOT';
    return receiptDigest===s.finishedDigest?'REPLAY':'RECONCILE';
  }
  if (s.state==='refunded') {
    if (!hash(s.refundDigest) || (lot===null ? s.finishedDigest!==null :
        (!lot.revoked || !hash(s.finishedDigest)))) return 'RECONCILE';
    if (proof.state==='finished') return 'DENY';
    return receiptDigest===s.refundDigest?'REPLAY':'RECONCILE';
  }
  return 'RECONCILE';
}
