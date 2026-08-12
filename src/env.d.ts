/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL?: string;
  readonly VITE_SUPABASE_PUBLISHABLE_KEY?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

declare namespace NodeJS {
  interface ProcessEnv {
    readonly VETO_BINANCE_API_KEY?: string;
    readonly VETO_BINANCE_API_SECRET?: string;
    readonly VETO_BYBIT_API_KEY?: string;
    readonly VETO_BYBIT_API_SECRET?: string;
    readonly VETO_OKX_API_KEY?: string;
    readonly VETO_OKX_API_SECRET?: string;
    readonly VETO_OKX_PASSPHRASE?: string;
  }
}
