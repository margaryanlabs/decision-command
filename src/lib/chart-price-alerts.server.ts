import { fetchCandles } from "../data/market/market-intelligence";
import { chartAlertInterval, chartAlertMarket, chartPriceCrossing } from "../domain/chart-price-alert";
import { chartsServiceClient, chartsServiceReady } from "./veto-charts-billing.server";

type ClaimedAlert = { id: string; market: string; timeframe: string; direction: string; level: number; created_at: string };
let running = false;

export function chartPriceAlertsEnabled() {
  return process.env["VITE_VETO_CHARTS_WORKSTATION_CLOUD_READY"] === "true" &&
    process.env["VETO_CHARTS_PRICE_ALERTS_ENABLED"] === "true" && chartsServiceReady();
}

/** Public market reads only. Claim and commit crossing receipts in the Charts database. */
export async function chartPriceAlertTick() {
  if (running || !chartPriceAlertsEnabled()) return;
  running = true;
  try {
    const client = chartsServiceClient();
    const { data, error } = await client.rpc("vc_chart_alert_claim").abortSignal(AbortSignal.timeout(7_000));
    if (error || !Array.isArray(data)) throw Error("CHART_ALERT_QUEUE_UNAVAILABLE");
    const groups = new Map<string, ClaimedAlert[]>();
    for (const alert of data as ClaimedAlert[]) {
      const key = alert.market + "/" + alert.timeframe;
      const group = groups.get(key) ?? [];
      group.push(alert);
      groups.set(key, group);
    }
    const batches = [...groups.values()];
    for (let index = 0; index < batches.length; index += 5) {
      const settled = await Promise.allSettled(batches.slice(index, index + 5).map(async alerts => {
        const { market, timeframe } = alerts[0]!;
        if (!chartAlertMarket(market) || !chartAlertInterval(timeframe)) return;
        const requestedAt = Date.now();
        const rows = await fetchCandles(market, timeframe, 32, AbortSignal.timeout(8_000));
        for (const alert of alerts) {
          if (alert.direction !== "ABOVE" && alert.direction !== "BELOW") continue;
          const receipt = chartPriceCrossing(rows, {
            interval: timeframe, createdAt: Date.parse(alert.created_at), requestedAt,
            direction: alert.direction, level: Number(alert.level),
          });
          if (!receipt) continue;
          const saved = await client.rpc("vc_chart_alert_fire", {
            p_id: alert.id, p_close_ms: receipt.closeTime, p_previous: receipt.previousPrice, p_price: receipt.price,
          }).abortSignal(AbortSignal.timeout(6_000));
          if (saved.error) console.warn("[veto-chart-alerts] Crossing receipt unavailable");
        }
      }));
      if (settled.some(result => result.status === "rejected"))
        console.warn("[veto-chart-alerts] At least one market check unavailable");
    }
  } catch {
    console.warn("[veto-chart-alerts] Alert check unavailable");
  } finally {
    running = false;
  }
}
