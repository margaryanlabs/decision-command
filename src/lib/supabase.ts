import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;

export const supabaseConfigured = Boolean(url && publishableKey);

const authUnavailableMessage =
  "VETO authentication is temporarily unavailable while the database recovers. Your credentials were not rejected. Please try again shortly.";

const resilientSupabaseFetch: typeof fetch = async (input, init) => {
  const target =
    typeof input === "string"
      ? input
      : input instanceof URL
        ? input.href
        : input.url;
  const isAuthRequest = target.includes("/auth/v1/");

  try {
    const response = await fetch(input, init);
    if (isAuthRequest && response.status >= 500) {
      throw new Error(authUnavailableMessage);
    }
    return response;
  } catch (error) {
    if (!isAuthRequest) throw error;
    if (error instanceof Error && error.message === authUnavailableMessage) throw error;
    throw new Error(authUnavailableMessage, { cause: error });
  }
};

export const supabase = supabaseConfigured
  ? createClient(url!, publishableKey!, {
      global: {
        fetch: resilientSupabaseFetch,
      },
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;
