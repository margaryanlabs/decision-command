/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL?: string;
  readonly VITE_SUPABASE_PUBLISHABLE_KEY?: string;
  readonly VITE_VETO_RELEASE?: string;
  readonly VITE_GIT_SHA?: string;
  readonly VITE_DEPLOY_ENV?: string;
  readonly VITE_BUILD_AT?: string;
  readonly VITE_CHARTS_REVIEW?: string;
  readonly VITE_VETO_CHARTS_SUPABASE_URL?: string;
  readonly VITE_VETO_CHARTS_SUPABASE_PUBLISHABLE_KEY?: string;
  readonly VITE_PRODUCT_ANALYTICS_ENDPOINT?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

declare namespace NodeJS {
  interface ProcessEnv {
    readonly VETO_FRED_API_KEY?: string;
    readonly COINGECKO_API_KEY?: string;
    readonly NEWSAPI_KEY?: string;
    readonly VETO_EXTERNAL_CONTEXT_URL?: string;
    readonly VETO_PUBLIC_CONTEXT_URL?: string;
    readonly VETO_BINANCE_API_KEY?: string;
    readonly VETO_BINANCE_API_SECRET?: string;
    readonly VETO_BYBIT_API_KEY?: string;
    readonly VETO_BYBIT_API_SECRET?: string;
    readonly VETO_OKX_API_KEY?: string;
    readonly VETO_OKX_API_SECRET?: string;
    readonly VETO_OKX_PASSPHRASE?: string;
    readonly NOWPAYMENTS_API_KEY?: string;
    readonly NOWPAYMENTS_IPN_SECRET?: string;
    readonly SUPABASE_URL?: string;
    readonly SUPABASE_PUBLISHABLE_KEY?: string;
    readonly SUPABASE_SECRET_KEY?: string;
    readonly SUPABASE_SERVICE_ROLE_KEY?: string;
    readonly VITE_SUPABASE_URL?: string;
    readonly VITE_SUPABASE_PUBLISHABLE_KEY?: string;
  }
}
