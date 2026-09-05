import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { resolvePublicSupabaseConfig } from "./supabase-public-config";

const { url: supabaseUrl, publishableKey: supabasePublishableKey } = resolvePublicSupabaseConfig(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
);

export const supabaseConfigured = Boolean(supabaseUrl && supabasePublishableKey);

export const supabase: SupabaseClient | null = supabaseConfigured
  ? createClient(supabaseUrl, supabasePublishableKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;
