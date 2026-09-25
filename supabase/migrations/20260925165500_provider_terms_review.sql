-- Provider terms review 2026-09-25.
-- This records restrictions found in current official terms. It deliberately
-- does NOT set verified_at because final commercial licensing still requires
-- operator/legal sign-off or a separate written data-license agreement.

update veto.provider_licenses
set commercial_use='WRITTEN_LICENSE_REQUIRED',
    storage_rights='INTERNAL_OPERATIONAL_ONLY_PENDING_WRITTEN_LICENSE',
    redistribution_rights='PRIOR_WRITTEN_CONSENT_REQUIRED',
    attribution_requirements='PROVIDER_TERMS_CONTROL',
    usage_rights='INTERNAL_RESEARCH_ONLY_NO_THIRD_PARTY_DISTRIBUTION',
    terms_url='https://www.okx.com/help/okx-api-agreement',
    notes='Official OKX API terms reviewed 2026-09-25: market data is limited to personal/non-commercial trading/account use; redistribution, commercial analytics/data products, and commercialized AI/ML use require prior written authorization. Keep external/commercial use fail-closed until a separate written license is obtained. verified_at intentionally remains NULL pending legal/operator sign-off.'
where provider_id='okx';

update veto.provider_licenses
set commercial_use='WRITTEN_LICENSE_REQUIRED',
    storage_rights='INTERNAL_OPERATIONAL_ONLY_PENDING_WRITTEN_LICENSE',
    redistribution_rights='PRIOR_WRITTEN_CONSENT_REQUIRED',
    attribution_requirements='PROVIDER_TERMS_CONTROL',
    usage_rights='NO_AI_ML_OR_THIRD_PARTY_DERIVED_DISTRIBUTION_WITHOUT_SEPARATE_RIGHTS',
    terms_url='https://www.coinbase.com/legal/market_data',
    notes='Official Coinbase Market Data Terms reviewed 2026-09-25: license is internal/personal/research scoped; redistribution/display of Market Data or Derived Works to third parties is prohibited absent written consent, and market data may not be used to develop/train/fine-tune/validate/benchmark AI or ML. Keep commercial/customer-facing use fail-closed until separate rights are obtained. verified_at intentionally remains NULL pending legal/operator sign-off.'
where provider_id='coinbase';

update veto.provider_licenses
set commercial_use='WRITTEN_LICENSE_REQUIRED',
    storage_rights='INTERNAL_OPERATIONAL_ONLY_PENDING_WRITTEN_LICENSE',
    redistribution_rights='PRIOR_WRITTEN_APPROVAL_REQUIRED',
    attribution_requirements='PROVIDER_TERMS_CONTROL',
    usage_rights='PERSONAL_USE_ONLY_UNLESS_WRITTEN_APPROVAL',
    terms_url='https://support.deribit.com/hc/en-us/articles/25944532191645-Deribit-Exchange-Membership-Terms-Deribit-FZE',
    notes='Official Deribit FZE Exchange Membership Terms reviewed 2026-09-25: market data and derived data are for personal use only; aggregation, resale, publication, forwarding or other processing beyond personal use requires prior written approval. Keep commercial/customer-facing use fail-closed until written approval is obtained. verified_at intentionally remains NULL pending legal/operator sign-off.'
where provider_id='deribit';

update veto.provider_licenses
set terms_url='https://www.bybit.com/en/legal/service-specific-terms/API-Terms',
    notes='Official Bybit API Terms page located and current as of 2026-09-25, but the full service-specific text was not machine-readable in the review path. General Bybit platform terms restrict further distribution of supplied materials without written consent. Existing fail-closed rights remain unchanged; verified_at stays NULL pending manual/legal review of the full API terms.'
where provider_id='bybit';

update veto.provider_licenses
set terms_url='https://developers.binance.com/en/docs/products/spot/PROD-TERMS-OF-USE',
    notes='Official Binance product/API terms entry point recorded 2026-09-25. The review did not establish explicit commercial redistribution rights for the market-data feeds used by VETO, so existing fail-closed rights remain unchanged and verified_at stays NULL pending provider-specific legal review.'
where provider_id='binance';

update veto.provider_licenses
set terms_url='https://hyperfoundation.org/',
    notes='Hyperliquid/Hyper Foundation official site and terms entry point reviewed 2026-09-25, but no machine-verifiable market-data redistribution/commercial license grant was found in the review path. Existing fail-closed rights remain unchanged; verified_at stays NULL pending manual/legal review.'
where provider_id='hyperliquid';
