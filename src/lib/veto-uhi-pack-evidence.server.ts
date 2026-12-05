/** Versioned canonical evidence for an independently verified merchant receipt.
 * Not authentication, IPN verification, receipt fetching or settlement.
 * Only call after verifyUhiPackReceipt succeeds on trusted server inputs.
 * Amounts are exact base-10 integers in 10^-18 crypto units, never JS numbers.
 */
import {createHash} from 'node:crypto';
import type {PackProof} from '../domain/veto-uhi-pack-payment.ts';

const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const units=(v:unknown):v is string=>typeof v==='string' && /^[1-9][0-9]{0,49}$/.test(v);
const currencies=new Set(['usdttrc20','usdterc20','btc','eth']);

export function packEvidenceDigest(proof:PackProof, payCurrency:unknown,
    quoteUnits:unknown, paidUnits:unknown):string|null {
  if(!proof || typeof proof.owner!=='string' || !uuid.test(proof.owner) ||
      typeof proof.orderId!=='string' || !Number.isSafeInteger(proof.credits) || proof.credits<=0 ||
      !proof.orderId.startsWith(`uhi_pack_${proof.credits}_`) ||
      !uuid.test(proof.orderId.slice(`uhi_pack_${proof.credits}_`.length)) ||
      !Number.isSafeInteger(proof.priceCents) || proof.priceCents<=0 ||
      proof.policyRevision!=='uhi-pack-20261204-v1' || proof.provider!=='NOWPAYMENTS' ||
      typeof proof.providerPaymentId!=='string' || !/^[1-9][0-9]{0,31}$/.test(proof.providerPaymentId) ||
      (proof.state!=='finished' && proof.state!=='refunded') ||
      typeof payCurrency!=='string' || !currencies.has(payCurrency) || !units(quoteUnits)) return null;
  if(proof.state==='finished') {
    if(!units(paidUnits) || BigInt(paidUnits)<BigInt(quoteUnits)) return null;
  } else if(paidUnits!==null) return null;
  // Fixed positional schema excludes volatile timestamps, callback metadata,
  // secrets, addresses and raw payload. Refund records binding, not refund amount.
  const canonical=JSON.stringify(['uhi-pack-evidence-v1',proof.provider,proof.owner,
    proof.orderId,proof.credits,proof.priceCents,'usd',proof.policyRevision,
    proof.providerPaymentId,proof.state,payCurrency,quoteUnits,paidUnits]);
  return createHash('sha256').update(canonical,'utf8').digest('hex');
}
