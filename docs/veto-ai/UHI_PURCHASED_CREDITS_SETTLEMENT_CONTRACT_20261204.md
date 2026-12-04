# UHI purchased-credit settlement contract (proposal, HOLD)

UHI-009I.14 introduces the pure server-input verifier in src/domain/veto-uhi-pack-payment.ts. It does not create a checkout, call NOWPayments, persist an event or credit a wallet. Catalogue is provisional and fixed for policy revision uhi-pack-20261204-v1. A configuration override must not silently reprice a persisted order.

## Integration requirements

- Use a separate uhi_pack_<credits>_<uuid> order namespace, server-generated nonce, exact authenticated owner, fixed SKU and immutable provider quote, price and policy revision. Never use Charts subscription receipt as a pack purchase or infer AI entitlement from packs.
- Verify signed IPN and fetch the merchant receipt independently on the server. The verifier accepts trusted server assertions only. Store a canonical receipt digest, not an arbitrary browser event or credentials. A refund without sufficient binding evidence goes to manual reconciliation, not to an automatic grant.
- Persist an authoritative pack order/event lifecycle and enforce one provider payment ID per order across the Charts and pack namespaces. Review the existing Charts billing lock order and merchant ID registry before changing either subsystem. Namespace alone is not a cross-product uniqueness guarantee.
- Under a serialized transaction lock the company budget, order and wallet in a documented consistent order. Re-read authoritative state. The exact settled order may issue one purchased lot with source key pack:<order_id>; record linkage to the verified event, price and policy revision. Duplicate or ambiguous acknowledgement must reconcile the original order; never create another payment or grant.
- A verified refund can precede the local finished event. Persist an irreversible refund tombstone even without an existing lot. Later finished deliveries must not reactivate the order. If a lot exists, disable new use and deny ready claims; preserve already incurred cost and ledger history. Do not treat cancellation as proof of zero provider cost.
- Keep purchased lots ineligible in the current SQL policy until authoritative order linkage and refund checks exist at reserve, claim and balance projection. Existing global funding and external cost holds remain mandatory. A pack is not an entitlement upgrade; eligibility for FREE/paid, expiration, refund economics and tax/payment fees require approved policy.
- Add actual transaction/concurrency tests: duplicate events, cross-product replay, wrong owner, partial payment, early refund, refund versus reserve/claim, lost commit acknowledgement, accounting conservation. No commercial activation before isolated PostgreSQL acceptance and end-to-end merchant verification with explicit authorization.

## Known adjacent blocker

The earlier free_month/welcome Python candidate policy requires no stacking and a welcome window tied to confirmation, but 009I.13 proposed SQL currently permits FREE and Welcome issuance together and starts welcome expiry at grant. Reconcile this policy difference before enabling subsidies. No production migration or change is authorized by this document.
