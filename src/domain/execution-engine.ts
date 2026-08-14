import type { AutopilotDecision } from "@/domain/autopilot";

export type ExecutionEnvironment = "PAPER" | "SHADOW" | "LIVE";
export type ExchangeVenue = "BINANCE" | "BYBIT" | "OKX" | "DERIBIT" | "COINBASE";
export type ExecutionOrderType = "MARKET" | "LIMIT";

export type ExchangeCredentialsRef = {
  venue: ExchangeVenue;
  credentialId: string;
  permissions: {
    trade: boolean;
    withdraw: boolean;
  };
  ipRestricted: boolean;
};

export type ExecutionRequest = {
  symbol: string;
  decision: AutopilotDecision;
  environment: ExecutionEnvironment;
  credentials?: ExchangeCredentialsRef;
  orderType?: ExecutionOrderType;
  limitPrice?: number;
  stopPrice?: number;
  takeProfitPrice?: number;
  clientOrderId: string;
};

export type ExecutionReceipt = {
  accepted: boolean;
  environment: ExecutionEnvironment;
  venue?: ExchangeVenue;
  clientOrderId: string;
  exchangeOrderId?: string;
  status: "REJECTED" | "SIMULATED" | "SUBMITTED";
  reason: string;
};

export interface ExchangeExecutionAdapter {
  venue: ExchangeVenue;
  health(): Promise<{ ok: boolean; detail: string }>;
  submit(request: ExecutionRequest): Promise<ExecutionReceipt>;
  cancel(exchangeOrderId: string, symbol: string): Promise<void>;
}

export class PaperExecutionAdapter implements ExchangeExecutionAdapter {
  venue: ExchangeVenue;

  constructor(venue: ExchangeVenue = "BINANCE") {
    this.venue = venue;
  }

  async health() {
    return { ok: true, detail: "Paper adapter ready." };
  }

  async submit(request: ExecutionRequest): Promise<ExecutionReceipt> {
    return {
      accepted: true,
      environment: request.environment,
      venue: this.venue,
      clientOrderId: request.clientOrderId,
      status: "SIMULATED",
      reason: `Paper execution accepted for ${request.symbol}.`,
    };
  }

  async cancel() {}
}

export function validateExecutionRequest(request: ExecutionRequest) {
  const blockers: string[] = [];
  if (!request.decision.action.startsWith("ENTER")) blockers.push("Autopilot decision is not an entry action.");
  if (request.decision.vetoes.length) blockers.push("Autopilot decision contains active vetoes.");
  if (request.decision.notionalUsd <= 0) blockers.push("Notional must be positive.");
  if (request.decision.recommendedLeverage < 1) blockers.push("Leverage recommendation is invalid.");

  if (request.environment === "LIVE") {
    if (!request.credentials) blockers.push("Live execution requires an exchange credential reference.");
    if (request.credentials?.permissions.withdraw) blockers.push("Withdrawal permission is forbidden for VETO trading keys.");
    if (!request.credentials?.permissions.trade) blockers.push("Trading permission is missing.");
    if (!request.credentials?.ipRestricted) blockers.push("Live trading key must be IP restricted.");
  }

  return { ok: blockers.length === 0, blockers };
}

export async function executeAutopilotDecision(
  adapter: ExchangeExecutionAdapter,
  request: ExecutionRequest,
): Promise<ExecutionReceipt> {
  const validation = validateExecutionRequest(request);
  if (!validation.ok) {
    return {
      accepted: false,
      environment: request.environment,
      venue: adapter.venue,
      clientOrderId: request.clientOrderId,
      status: "REJECTED",
      reason: validation.blockers.join(" "),
    };
  }

  if (request.environment === "LIVE" && request.credentials?.venue !== adapter.venue) {
    return {
      accepted: false,
      environment: request.environment,
      venue: adapter.venue,
      clientOrderId: request.clientOrderId,
      status: "REJECTED",
      reason: "Credential venue does not match execution adapter.",
    };
  }

  const health = await adapter.health();
  if (!health.ok) {
    return {
      accepted: false,
      environment: request.environment,
      venue: adapter.venue,
      clientOrderId: request.clientOrderId,
      status: "REJECTED",
      reason: `Exchange adapter unhealthy: ${health.detail}`,
    };
  }

  return adapter.submit(request);
}
