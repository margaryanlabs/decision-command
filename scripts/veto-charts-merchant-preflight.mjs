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
}
