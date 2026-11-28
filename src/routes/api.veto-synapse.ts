import {readHelixPaperEvidence} from "@/lib/veto-synapse-evidence.server";
import {createFileRoute} from "@tanstack/react-router";
import {verifyVetoChartsUser} from "@/lib/veto-charts-auth.server";

const headers = {"Cache-Control":"private, no-store","Vary":"Authorization","X-Content-Type-Options":"nosniff"};
const reply = (code: string, status: number) => Response.json({code}, {status, headers});
const actions = {ask:"/v1/copilot", queue:"/v1/research/jobs",sentinel_create:"/v1/sentinel/create",sentinel_cancel:"/v1/sentinel/cancel",contextual_ask:"/v1/contextual-agent",chart_intelligence:"/v1/chart-intelligence",microstructure_refresh:"/v1/microstructure/refresh"} as const;

async function boundedInput(request: Request): Promise<Record<string, unknown> | null> {
  if (request.headers.get("content-type")?.split(";")[0]?.trim() !== "application/json") return null;
  const stream = request.body?.getReader();
  if (!stream) return null;
  const decoder = new TextDecoder("utf-8", {fatal:true});
  let count = 0;
  let text = "";
  while (true) {
    const {done, value} = await stream.read();
    if (done) break;
    count += value.length;
    if (count > 8192) {
      await stream.cancel();
      return null;
    }
    text += decoder.decode(value, {stream:true});
  }
  const item: unknown = JSON.parse(text + decoder.decode());
  return item && typeof item === "object" && !Array.isArray(item) ? item as Record<string,unknown> : null;
}

async function gateway(request: Request, readOnly: boolean) {
  const endpoint = process.env["VETO_RESEARCH_PRIVATE_ORIGIN"];
  const token = process.env["VETO_RESEARCH_GATEWAY_TOKEN"];
  if (process.env["VETO_SYNAPSE_OPERATOR_ENABLED"] !== "true" || !endpoint ||
      !token || !/^[A-Za-z0-9_-]{48,256}$/.test(token)) return reply("UNAVAILABLE", 404);
  try {
    const user = await verifyVetoChartsUser(request);
    if (!user) return reply("AUTH_REQUIRED", 401);
    const operators = (process.env["VETO_SYNAPSE_OPERATOR_IDS"] ?? "").split(",").map(id => id.trim().toLowerCase());
    if (!operators.includes(user.id.toLowerCase())) return reply("OPERATOR_REQUIRED", 403);
    const params = new URL(request.url).searchParams;
    // Reject ambiguous routes instead of silently falling through to workspace or a write action.
    if (!readOnly && [...params.keys()].length) return reply("INVALID_REQUEST",400);
    if (readOnly && params.has("access")) {
      if (params.getAll("access").length!==1 || params.get("access")!=="1" ||
          [...params.keys()].some(k=>k!=="access")) return reply("INVALID_REQUEST",400);
      return reply("AUTHORIZED",200);
    }
    const view=params.get("view");
    if (readOnly && (params.getAll("view").length>1 ||
        (view!==null && !["model_lab","observatory","market_brief","sentinel","hypothesis_outcome"].includes(view)) ||
        [...params.keys()].some(k=>k!=="view" && !(k==="symbol"&&(view==="market_brief"||view==="sentinel"||view==="hypothesis_outcome")))))
      return reply("INVALID_REQUEST",400);
    const origin = new URL(endpoint);
    const local = process.env["NODE_ENV"] !== "production" && ["127.0.0.1","localhost"].includes(origin.hostname);
    const privateHost = origin.hostname.endsWith(".internal") ||
      /^srv-[a-z0-9-]+$/.test(origin.hostname) ||
      /^veto-intelligence-private-api(?:-[a-z0-9]+)?$/.test(origin.hostname);
    if (origin.username || origin.password || origin.search || origin.hash || origin.pathname !== "/" ||
        !["http:","https:"].includes(origin.protocol) || !(local || privateHost))
      return reply("INVALID_RESEARCH_ORIGIN", 503);
    // Model Lab is read-only and uses exactly the existing operator/auth gate.
    let path = readOnly && view === "model_lab" ? "/v1/model-lab" : readOnly && view === "observatory" ? "/v1/observatory" : "/v1/workspace";
    if (view === "market_brief" || view === "sentinel" || view === "hypothesis_outcome") {
      if (!readOnly) return reply("INVALID_REQUEST",400);
      const symbol = params.get("symbol");
      if (params.getAll("symbol").length !== 1 || !symbol || !["BTCUSDT","ETHUSDT","SOLUSDT"].includes(symbol))
        return reply("INVALID_REQUEST",400);
      path = (view === "sentinel" ? "/v1/sentinel?" : view === "hypothesis_outcome" ? "/v1/hypothesis-outcome?" : "/v1/market-brief?") + new URLSearchParams({symbol}).toString();
    }
    let body: string | undefined;
    if (!readOnly) {
      let input: Record<string, unknown> | null;
      try { input = await boundedInput(request); } catch { input = null; }
      if (!input || typeof input["action"]!=="string" || !Object.hasOwn(actions, input["action"])) return reply("INVALID_REQUEST", 400);
      path = actions[input["action"] as keyof typeof actions];
      const payload = input["payload"];
      if (!payload || typeof payload!=="object" || Array.isArray(payload)) return reply("INVALID_REQUEST",400);
      const fields=payload as Record<string,unknown>;
      if (input["action"]==="ask") {
        const context=fields["context"] as Record<string,unknown>|undefined;
        const receipts=context?.["mode"]==="paper"
          ?await readHelixPaperEvidence(request,user.id,context["symbol"],context["interval"],fields["paperRunId"]):[];
        body=JSON.stringify({context,question:fields["question"],paper_receipts:receipts});
      } else body=JSON.stringify(fields);
    }
    const response = await fetch(new URL(path, origin), {
      method:readOnly ? "GET" : "POST",
      headers:{"Content-Type":"application/json","Authorization":"Bearer "+token,"X-Veto-Actor":user.id},
      ...(body !== undefined ? {body} : {}),
      redirect:"error",
      signal:AbortSignal.timeout(readOnly ? (view === "hypothesis_outcome" ? 30000 : view === "market_brief" ? 12000 : 8000) : 65000),
    });
    if (!response.headers.get("content-type")?.includes("application/json")) return reply("INVALID_RESEARCH_RESPONSE",503);
    if (response.status === 422) return reply("INVALID_REQUEST",400);
    if (response.status >= 500) return reply("RESEARCH_UNAVAILABLE",503);
    return new Response(response.body,{status:response.status,headers:{...headers,"Content-Type":"application/json"}});
  } catch {
    return reply("RESEARCH_UNAVAILABLE",503);
  }
}

export const Route = createFileRoute("/api/veto-synapse")({
  server:{handlers:{GET:({request})=>gateway(request,true),POST:({request})=>gateway(request,false)}},
});
