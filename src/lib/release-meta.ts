export type ReleaseMeta = {
  release: string;
  gitSha: string;
  environment: string;
  builtAt: string | null;
  supabaseConfigured: boolean;
};

const clean = (value: string | undefined, fallback: string) => value?.trim() || fallback;

export function getReleaseMeta(): ReleaseMeta {
  const url = import.meta.env.VITE_SUPABASE_URL?.trim();
  const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim();
  return {
    release: clean(import.meta.env.VITE_VETO_RELEASE, "DEV"),
    gitSha: clean(import.meta.env.VITE_GIT_SHA, "unknown").slice(0, 12),
    environment: clean(import.meta.env.VITE_DEPLOY_ENV, import.meta.env.PROD ? "production" : "development"),
    builtAt: import.meta.env.VITE_BUILD_AT?.trim() || null,
    supabaseConfigured: Boolean(url && key),
  };
}
