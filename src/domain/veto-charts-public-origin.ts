/** V130 browser-safe Charts project identity. */
export const VETO_CHARTS_PUBLIC_ORIGIN =
 "https://zomtqhwbkzvgbaxfzxvs.supabase.co" as const;
export const VETO_CHARTS_QA_SUPABASE_ORIGIN =
 "https://gwkuwnjwlquolcnwlxug.supabase.co" as const;
const VETO_CHARTS_QA_SITE = "https://veto-charts-decision-cockpit-qa.onrender.com";

export type VetoChartsPublicConfig = { url: typeof VETO_CHARTS_PUBLIC_ORIGIN; publishableKey: string };

function verifyChartsOrigin<T extends string>(expected: T, url: unknown, key: unknown) {
 if(typeof url!=="string"||typeof key!=="string"||
    !/^sb_publishable_[A-Za-z0-9_-]{12,}$/.test(key))return null;
 let parsed: URL;
 try { parsed = new URL(url.trim()); } catch { return null; }
 if(parsed.origin!==expected||parsed.protocol!=="https:"||
    (parsed.pathname!=="/"&&parsed.pathname!=="")||
    parsed.username||parsed.password||parsed.search||parsed.hash)return null;
 return { url: expected, publishableKey: key };
}

export function verifiedVetoChartsPublicConfig(url: unknown, key: unknown): VetoChartsPublicConfig | null {
 return verifyChartsOrigin(VETO_CHARTS_PUBLIC_ORIGIN, url, key);
}

/** QA is allowlisted by both the review site's exact TLS origin and the database project. */
export function verifiedVetoChartsQaConfig(pageOrigin: string, url: unknown, key: unknown) {
 if (pageOrigin !== VETO_CHARTS_QA_SITE) return null;
 return verifyChartsOrigin(VETO_CHARTS_QA_SUPABASE_ORIGIN, url, key);
}
