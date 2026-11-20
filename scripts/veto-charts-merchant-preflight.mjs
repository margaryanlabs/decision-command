// Print only readiness indicators in the production Render build log.
// The provider request is read-only and never creates an invoice.
if (process.env.RENDER_SERVICE_ID === "srv-dbqctpl6e07s73eri20g") {
  const env = process.env;
  const apiKey = env.VETO_CHARTS_NOWPAYMENTS_API_KEY ?? "";
  const report = {
    correctChartsProject: env.VETO_CHARTS_SUPABASE_URL === "https://zomtqhwbkzvgbaxfzxvs.supabase.co",
    chartsServiceCredentialPresent: (env.VETO_CHARTS_SUPABASE_SECRET_KEY || env.VETO_CHARTS_SUPABASE_SERVICE_ROLE_KEY || "").length >= 24,
    chartsMerchantKeyPresent: apiKey.length >= 12,
    chartsIpnSecretPresent: (env.VETO_CHARTS_NOWPAYMENTS_IPN_SECRET ?? "").length >= 16,
    chartsPaymentsEnabled: env.VETO_CHARTS_PAYMENTS_ENABLED === "true",
    helixPaymentApproved: env.VETO_CHARTS_HELIX_PAYMENT_RELEASE_APPROVED === "true",
    helixDeliveryCertified: env.VETO_CHARTS_HELIX_DELIVERY_CERTIFIED === "true",
    merchantRead: "SKIPPED",
  };

  if (report.chartsMerchantKeyPresent) {
    try {
      const response = await fetch("https://api.nowpayments.io/v1/merchant/coins", {
        method: "GET",
        headers: { "x-api-key": apiKey, Accept: "application/json" },
        redirect: "error",
        signal: AbortSignal.timeout(6000),
      });
      report.merchantRead = response.ok ? "OK" : "HTTP_" + response.status;
      await response.body?.cancel();
    } catch {
      report.merchantRead = "UNAVAILABLE";
    }
  }

  console.log("VETO_CHARTS_MERCHANT_PREFLIGHT " + JSON.stringify(report));

  if (report.correctChartsProject && report.chartsServiceCredentialPresent) {
    const secret = env.VETO_CHARTS_SUPABASE_SECRET_KEY || env.VETO_CHARTS_SUPABASE_SERVICE_ROLE_KEY;
    const publicKey = env.VETO_CHARTS_SUPABASE_PUBLISHABLE_KEY || env.VITE_VETO_CHARTS_SUPABASE_PUBLISHABLE_KEY;
    const url = env.VETO_CHARTS_SUPABASE_URL + "/rest/v1/veto_chart_prospective_receipts?select=receipt_id&limit=0";
    const status = async key => {
      try {
        const response = await fetch(url, {
          headers: { apikey: key, ...(key.startsWith("eyJ") ? { Authorization: "Bearer " + key } : {}) },
          redirect: "error", signal: AbortSignal.timeout(7000),
        });
        await response.body?.cancel();
        return response.status;
      } catch { return null; }
    };
    const [service, anonymous] = await Promise.all([status(secret), status(publicKey)]);
    console.log("VETO_CHARTS_MEMORY_STORE_PREFLIGHT " + JSON.stringify({ service, anonymous }));
  }

  const venues = [
    ["Binance", "Spot", "https://api.binance.com/api/v3/time"],
    ["Binance", "USD-M", "https://fapi.binance.com/fapi/v1/time"],
    ["Bybit", "Spot", "https://api.bybit.com/v5/market/instruments-info?category=spot&symbol=BTCUSDT"],
    ["Bybit", "Linear", "https://api.bybit.com/v5/market/instruments-info?category=linear&symbol=BTCUSDT"],
    ["OKX", "Spot", "https://www.okx.com/api/v5/public/instruments?instType=SPOT&instId=BTC-USDT"],
    ["OKX", "Swap", "https://www.okx.com/api/v5/public/instruments?instType=SWAP&instId=BTC-USDT-SWAP"],
    ["Hyperliquid", "Spot", "https://api.hyperliquid.xyz/info", {type:"spotMeta"}],
    ["Hyperliquid", "Perpetual", "https://api.hyperliquid.xyz/info", {type:"meta"}],
  ];
  const results = await Promise.all(venues.map(async ([venue, market, url, query]) => {
    try {
      const response = await fetch(url, {
        headers: { Accept: "application/json", ...(query ? {"Content-Type":"application/json"} : {}) },
        ...(query ? {method:"POST", body:JSON.stringify(query)} : {}),
        redirect: "error", signal: AbortSignal.timeout(8000),
      });
      if (!response.ok) {
        await response.body?.cancel();
        return { venue, market, http: response.status, verified: false };
      }
      const data = await response.json();
      const verified = venue === "Binance" ? Number.isSafeInteger(data?.serverTime) :
        venue === "Bybit" ? data?.retCode === 0 && data.result?.list?.length > 0 :
        venue === "OKX" ? data?.code === "0" && data.data?.length > 0 :
        Array.isArray(data?.universe) && data.universe.length > 0;
      return { venue, market, http: response.status, verified };
    } catch { return { venue, market, http: null, verified: false }; }
  }));
  console.log("VETO_CHARTS_RENDER_PUBLIC_VENUE_PROBE " + JSON.stringify(results));
}
