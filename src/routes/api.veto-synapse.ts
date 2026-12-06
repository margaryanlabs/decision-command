import {isMobilePreview,mobileOrigin,mobilePreflight} from "@/lib/veto-mobile-preview-origin.server";
import {v3RightsAdmission} from "@/domain/veto-ai-v3-data-rights";
import {parseSynapseEnvelope,publicDialogueAdmission,planFinancialScope} from "@/domain/veto-synapse-request";
import {readHelixPaperEvidence} from "@/lib/veto-synapse-evidence.server";
import {createFileRoute} from "@tanstack/react-router";
import {verifyVetoChartsUser} from "@/lib/veto-charts-auth.server";

const headers = {"Cache-Control":"private, no-store","Vary":"Authorization","X-Content-Type-Options":"nosniff"};
const reply = (code: string, status: number) => Response.json({code}, {status, headers});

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

async function councilPayload(fields:Record<string,unknown>):Promise<string|null>{
  if(Object.keys(fields).some(k=>!["country","pair","locale","ticker","crypto","venue","riskSecond","riskWeight","energy","geopolitics","requestKey","equity"].includes(k)))return null;
  const requestKey=fields["requestKey"];
  if(typeof requestKey!=="string"||!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(requestKey))return null;
  const country=fields["country"],pair=fields["pair"],locale=fields["locale"],ticker=fields["ticker"]??"",crypto=fields["crypto"]??"",venue=fields["venue"]??"kraken",riskSecond=fields["riskSecond"]??"",riskWeight=fields["riskWeight"]??50,energy=fields["energy"]??"",geopolitics=fields["geopolitics"]??false,equity=fields["equity"]??"";
  if(typeof country!=="string"||!/^[A-Z]{3}$/.test(country)||typeof pair!=="string"||
    !["EURUSD","GBPUSD","USDJPY","USDCHF","USDCAD","AUDUSD","NZDUSD","EURGBP","EURJPY"].includes(pair)||
    (locale!=="en"&&locale!=="ru")||typeof ticker!=="string"||(ticker!==""&&!/^[A-Z0-9][A-Z0-9.-]{0,11}$/.test(ticker))||typeof crypto!=="string"||(crypto!==""&&!/^[A-Z0-9]{2,20}$/.test(crypto))||(venue!=="kraken"&&venue!=="coinbase")||typeof riskSecond!=="string"||(riskSecond!==""&&(!crypto||riskSecond===crypto||!/^[A-Z0-9]{2,20}$/.test(riskSecond)))||typeof riskWeight!=="number"||!Number.isInteger(riskWeight)||riskWeight<1||riskWeight>99||(energy!==""&&energy!=="WTI"&&energy!=="BRENT"&&energy!=="NATGAS")||typeof geopolitics!=="boolean"||typeof equity!=="string"||(equity!==""&&!["AAPL","MSFT","NVDA","AMZN","META","GOOGL","AMD","TSLA","PLTR","NFLX","COST","TSM","JPM","BAC","V","MA","KO","XOM","UNH","SPY","QQQ","DIA","IWM","TLT"].includes(equity)))return null;
  const [{worldMacroResearch},{treasuryRateResearch},{getMultiAssetResearch},{readEyeWorkerReceipt}]=await Promise.all([
    import("@/lib/veto-world-macro.server"),import("@/lib/veto-us-treasury-rates.server"),
    import("@/lib/veto-global-market-data.server"),import("@/domain/eye-research-run")
  ]);
  const year=new Date().getUTCFullYear(),input={country,pair,ticker:"",year};
  const results=await Promise.allSettled([
    worldMacroResearch("series",country,"NY.GDP.MKTP.KD.ZG"),
    treasuryRateResearch(String(year)),getMultiAssetResearch(pair,"1day")
  ]);
  const ids=["MACRO","RATES","FX"] as const;
  const observations=results.map((result,i)=>readEyeWorkerReceipt(ids[i]!,result.status==="fulfilled"?result.value:null,input,Date.now()));
  const [secRows,cryptoRows,energyRows,geo,equityRows]=await Promise.all([
    (async()=>{if(!ticker)return [];
      const [{secAnnualResearch},{councilSecReceipts}]=await Promise.all([import("@/lib/veto-invest-filings.server"),import("@/domain/veto-council-sec")]);
      return councilSecReceipts(await secAnnualResearch(ticker).catch(()=>null),ticker,Date.now());
    })(),
    (async()=>{if(!crypto)return [];
      const [{publicSpotResearch},{councilCryptoReceipts},{councilPortfolioRisk}]=await Promise.all([import("@/lib/veto-public-venue-research.server"),import("@/domain/veto-council-crypto"),import("@/domain/veto-council-portfolio-risk")]);
      const [first,second]=await Promise.all([publicSpotResearch(crypto,"1day",venue).catch(()=>null),riskSecond?publicSpotResearch(riskSecond,"1day",venue).catch(()=>null):Promise.resolve(null)]);
      const now=Date.now();
      const receipts=councilCryptoReceipts(first,crypto,venue,now);
      return [...receipts,...(riskSecond?councilPortfolioRisk(first,second,crypto,riskSecond,venue,riskWeight,now):[])];
    })(),
    (async()=>{if(!energy)return [];
      const {councilEnergyResearch}=await import("@/lib/veto-council-energy.server");
      return councilEnergyResearch(energy);
    })(),
    (async()=>{if(!geopolitics)return {status:"NOT_REQUESTED",headlines:[]};
      // Public access is not permission to send third-party content to a model.
      if(process.env["VETO_GLOBAL_COUNCIL_HEADLINE_MODEL_USE_APPROVED"]!=="true")return {status:"UNAVAILABLE",headlines:[]};
      const [{readEyeLiteContext},{projectCouncilGeopolitics}]=await Promise.all([import("@/lib/eye-lite-context.server"),import("@/domain/veto-council-geopolitics")]);
      return projectCouncilGeopolitics(await readEyeLiteContext().catch(()=>null),Date.now());
    })(),
    (async()=>{if(!equity)return [];
      const [{ASSETS},{researchInstrument},{councilEquityReceipts}]=await Promise.all([import("@/domain/asset-catalog"),import("@/domain/veto-global-instrument-registry"),import("@/domain/veto-council-equity")]);
      const asset=ASSETS[equity],identity=asset?researchInstrument(asset):null;
      if(!identity)return [];
      const permitted=process.env["VETO_GLOBAL_COUNCIL_LICENSED_EQUITY_APPROVED"]==="true";
      return councilEquityReceipts(permitted?await getMultiAssetResearch(equity,"1day").catch(()=>null):null,identity,Date.now());
    })()
  ]);
  const {createHash}=await import("node:crypto");
  const scope_hash=createHash("sha256").update(JSON.stringify({country,pair,locale,ticker,crypto,venue,riskSecond,riskWeight,energy,geopolitics,equity})).digest("hex");
  return JSON.stringify({locale,observations:[...observations,...secRows,...cryptoRows,...energyRows,...equityRows],geopolitics:geo,request_key:requestKey,scope_hash});
}

async function gateway(request: Request, readOnly: boolean) {
  const endpoint = process.env["VETO_RESEARCH_PRIVATE_ORIGIN"];
  const token = process.env["VETO_RESEARCH_GATEWAY_TOKEN"];
  const operatorEnabled = process.env["VETO_SYNAPSE_OPERATOR_ENABLED"] === "true";
  // Explicit free research entitlement for verified accounts. Fail closed by default.
  const publicEnabled = process.env["VETO_AI_PUBLIC_DIALOGUE_ENABLED"] === "true";
  if ((!operatorEnabled && !publicEnabled) || !endpoint ||
      !token || !/^[A-Za-z0-9_-]{48,256}$/.test(token)) return reply("UNAVAILABLE", 404);
  try {
    const user = await verifyVetoChartsUser(request);
    if (!user) return reply("AUTH_REQUIRED", 401);
    const operators = (process.env["VETO_SYNAPSE_OPERATOR_IDS"] ?? "").split(",").map(id => id.trim().toLowerCase());
    const verifiedOwner = operatorEnabled && operators.includes(user.id.toLowerCase());
    const isOperator = !isMobilePreview(request) && verifiedOwner;
    const mobileOwner = isMobilePreview(request) && verifiedOwner && process.env["VETO_MOBILE_OWNER_DIALOGUE_ENABLED"]==="true";
    if (!isOperator && !mobileOwner && !publicEnabled) return reply("OPERATOR_REQUIRED", 403);
    let ownerDialogue = false;
    let origin:URL;
    try { origin=new URL(endpoint); } catch { return reply("INVALID_RESEARCH_ORIGIN",503); }
    const local = process.env["NODE_ENV"] !== "production" && ["127.0.0.1","localhost"].includes(origin.hostname);
    const privateHost = origin.hostname.endsWith(".internal") ||
      /^srv-[a-z0-9-]+$/.test(origin.hostname) ||
      /^veto-intelligence-private-api(?:-[a-z0-9]+)?$/.test(origin.hostname);
    if (origin.username || origin.password || origin.search || origin.hash || origin.pathname !== "/" ||
        !["http:","https:"].includes(origin.protocol) || !(local || privateHost))
      return reply("INVALID_RESEARCH_ORIGIN", 503);
    const params = new URL(request.url).searchParams;
    // Reject ambiguous routes instead of silently falling through to workspace or a write action.
    if (!readOnly && [...params.keys()].length) return reply("INVALID_REQUEST",400);
    if (readOnly && params.has("access")) {
      if (params.getAll("access").length!==1 ||
          [...params.keys()].some(k=>k!=="access")) return reply("INVALID_REQUEST",400);
      const access=params.get("access");
      if(access==="research"){
        // Read-only commercial readiness. This does not grant AI or operator access.
        // The existing free pilot and backend quota remain independent of payment.
        if(process.env["VETO_AI_V3_COMMERCIAL_STATUS_ENABLED"]!=="true")return reply("UNAVAILABLE",404);
        const {checkChartsPaidCapability}=await import("@/lib/veto-charts-tier-access.server");
        const result=await checkChartsPaidCapability(user.id,"SERVER_RESEARCH");
        if(result.status==="UNAVAILABLE")return reply("MEMBERSHIP_UNAVAILABLE",503);
        return Response.json({version:"veto-ai-commercial-status-v1",researchMembership:result.status,
          requiredPlan:result.requiredPlan,paidAiActivation:"NOT_OPEN",quotaUpgrade:false,
          operatorPrivilegesGranted:false,executionAuthority:false}, {headers});
      }
      if(access!=="1")return reply("INVALID_REQUEST",400);
      return Response.json({code:"AUTHORIZED",scope:isOperator?"operator":"dialogue"}, {status:200,headers});
    }
    // Public entitlement never grants workspace, model lab, sentinel or other GET tools.
    if (readOnly && !isOperator) return reply("OPERATOR_REQUIRED",403);
    const view=params.get("view");
    if (readOnly && (params.getAll("view").length>1 ||
        (view!==null && !["model_lab","observatory","market_brief","sentinel","hypothesis_outcome","eye_world_context","invest_world_context"].includes(view)) ||
        [...params.keys()].some(k=>k!=="view" && !(k==="symbol"&&(view==="market_brief"||view==="sentinel"||view==="hypothesis_outcome"||view==="eye_world_context"||view==="invest_world_context")))))
      return reply("INVALID_REQUEST",400);
    // Local metadata-only EYE integration, operator gated and fail closed.
    if(readOnly&&view==="eye_world_context"){
      const symbol=params.get("symbol");
      if(params.getAll("symbol").length!==1||!symbol||!["BTCUSDT","ETHUSDT","SOLUSDT"].includes(symbol))return reply("INVALID_REQUEST",400);
      if(!v3RightsAdmission("EYE_OFFICIAL_METADATA",process.env,Date.now()).allowed)return reply("UNAVAILABLE",404);
      const [{readEyeOfficialV3Context},{projectEyeWorld}]=await Promise.all([
        import("@/lib/eye-lite-context.server"),import("@/domain/veto-eye-world-context")
      ]);
      const context=await readEyeOfficialV3Context().catch(()=>null);
      if(!v3RightsAdmission("EYE_OFFICIAL_METADATA",process.env,Date.now()).allowed)return reply("UNAVAILABLE",404);
      return Response.json(projectEyeWorld(symbol,context,Date.now()),{headers});
    }
    if(readOnly&&view==="invest_world_context"){
      const symbol=params.get("symbol");
      if(params.getAll("symbol").length!==1||!symbol||!["AAPL","MSFT","NVDA"].includes(symbol))return reply("INVALID_REQUEST",400);
      if(!v3RightsAdmission("SEC_NUMERIC_FACTS",process.env,Date.now()).allowed)return reply("UNAVAILABLE",404);
      const {secV3CurrentContext}=await import("@/lib/veto-invest-filings.server");
      const result=await secV3CurrentContext(symbol);
      if(!v3RightsAdmission("SEC_NUMERIC_FACTS",process.env,Date.now()).allowed)return reply("UNAVAILABLE",404);
      if(!result)return reply("RESEARCH_UNAVAILABLE",503);
      return Response.json(result,{headers});
    }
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
      // Founder report is never a public-dialogue or generic operator entitlement.
      if(input?.["action"]==="uhi_founder"){
        if(!isOperator||process.env["VETO_UHI_FOUNDER_REPORT_ENABLED"]!=="true")return reply("UNAVAILABLE",404);
        if(Object.keys(input).length!==2||!Object.hasOwn(input,"payload"))return reply("INVALID_REQUEST",400);
        const {readUhiFounder}=await import("@/lib/veto-uhi-founder.server");
        return readUhiFounder(request,user.id,input["payload"]);
      }
      // Owner-only saved response recovery; never forwarded to an inference worker.
      if(input?.["action"]==="uhi_recover_response"){
        if(process.env["VETO_UHI_RECOVERY_ENABLED"]!=="true")return reply("UNAVAILABLE",404);
        if(Object.keys(input).length!==2||!Object.hasOwn(input,"payload"))return reply("INVALID_REQUEST",400);
        const {readUhiRecovery}=await import("@/lib/veto-uhi-recovery.server");
        return readUhiRecovery(request,user.id,input["payload"]);
      }
      // Wallet read stays in the consumer billing boundary, not the research DB.
      if(input?.["action"]==="uhi_wallet"){
        if(process.env["VETO_UHI_WALLET_READ_ENABLED"]!=="true")return reply("UNAVAILABLE",404);
        if(Object.keys(input).length!==2||!Object.hasOwn(input,"payload"))return reply("INVALID_REQUEST",400);
        const {readUhiWallet}=await import("@/lib/veto-uhi-wallet.server");
        return readUhiWallet(request,user.id,input["payload"]);
      }
      // A local, consent-scoped read, not an action forwarded to the research worker.
      // This branch is after the existing operator check and remains disabled by default.
      if(input?.["action"]==="pcc_decision_context"){
        if(!isOperator)return reply("OPERATOR_REQUIRED",403);
        if(Object.keys(input).length!==2||!Object.hasOwn(input,"payload"))return reply("INVALID_REQUEST",400);
        const {preparePccAiDecisionContext}=await import("@/lib/veto-pcc-ai-context.server");
        const result=await preparePccAiDecisionContext(request,input["payload"]);
        if(result.status!=="READY")return reply(result.status,
          result.status==="DISABLED"?404:result.status==="INVALID_SCOPE"?400:result.status==="AUTH_REQUIRED"?401:503);
        const {symbol,asOf,review}=result.context;
        return Response.json({code:"READY",symbol,asOf,state:review.state,
          receipts:review.receiptCount,pending:review.pendingCount,
          assessed:review.assessedCount,censored:review.censoredCount,
          invalidated:review.invalidatedCount,fullHistory:false,executionAuthority:false},
          {headers});
      }
      // A bounded metadata-only plan. No upstream call or data-rights grant.
      if(input?.["action"]==="financial_plan"){
        if(process.env["VETO_AI_FINANCIAL_PLAN_ENABLED"]!=="true")return reply("UNAVAILABLE",404);
        if(Object.keys(input).length!==2||!Object.hasOwn(input,"payload"))return reply("INVALID_REQUEST",400);
        const plan=planFinancialScope(input["payload"],Date.now());
        return plan?Response.json(plan,{headers}):reply("INVALID_REQUEST",400);
      }
      // Same operator and source-rights boundary for single and batch research.
      if(input?.["action"]==="financial_research"||input?.["action"]==="financial_answer"||input?.["action"]==="financial_composition"){
        if(!isOperator)return reply("OPERATOR_REQUIRED",403);
        if(process.env["VETO_AI_FINANCIAL_RESEARCH_ENABLED"]!=="true")return reply("UNAVAILABLE",404);
        const action=input["action"],batch=action==="financial_composition",answerMode=action!=="financial_research";
        if(answerMode&&process.env["VETO_AI_FINANCIAL_ANSWER_ENABLED"]!=="true")return reply("UNAVAILABLE",404);
        if(batch&&process.env["VETO_AI_FINANCIAL_COMPOSITION_ENABLED"]!=="true")return reply("UNAVAILABLE",404);
        if(Object.keys(input).length!==2||!Object.hasOwn(input,"payload"))return reply("INVALID_REQUEST",400);
        const {resolveCurrentScope,resolveCurrentBatch}=await import("@/domain/veto-financial-dispatch");
        const now=Date.now();
        const one=batch?null:resolveCurrentScope(input["payload"],now,planFinancialScope);
        const scopes=batch?resolveCurrentBatch(input["payload"],now,planFinancialScope):one?[one]:null;
        if(!scopes)return reply("INVALID_REQUEST",400);
        // Validate the whole batch before any source call. Recheck the same rights
        // review before every acquisition and again before returning any facts.
        const admitted=scopes.map(scope=>v3RightsAdmission(scope.rightsScope,process.env,now));
        if(admitted.some(r=>!r.allowed))return reply("UNAVAILABLE",404);
        const stillAllowed=()=>scopes.every((scope,i)=>{
          const r=v3RightsAdmission(scope.rightsScope,process.env,Date.now());
          return r.allowed&&r.reviewId===admitted[i]?.reviewId;
        });
        const {readCurrentFinancialResearch}=await import("@/lib/veto-financial-dispatch.server");
        const results:unknown[]=[];
        for(const scope of scopes){
          if(!stillAllowed())return reply("UNAVAILABLE",404);
          if(request.signal.aborted)return reply("RESEARCH_UNAVAILABLE",503);
          // Deliberately sequential, at most four requests, no extra provider retry.
          const result=await readCurrentFinancialResearch(scope).catch(()=>null);
          results.push(result);
          if(!stillAllowed())return reply("UNAVAILABLE",404);
        }
        if(request.signal.aborted)return reply("RESEARCH_UNAVAILABLE",503);
        if(!answerMode)return results[0]?Response.json(results[0],{headers}):reply("RESEARCH_UNAVAILABLE",503);
        const {buildFinancialAnswer}=await import("@/domain/veto-financial-answer");
        const cutoff=Date.now();
        const answers=scopes.map((scope,i)=>{
          const {task,symbol,instrumentId}=scope;
          const publicScope={task,symbol,instrumentId};
          return {scope:publicScope,answer:buildFinancialAnswer(publicScope,results[i],cutoff)};
        });
        if(!batch){
          if(!stillAllowed())return reply("UNAVAILABLE",404);
          return answers[0]?.answer?Response.json(answers[0].answer,{headers}):reply("RESEARCH_UNAVAILABLE",503);
        }
        const {composeFinancialResearch}=await import("@/domain/veto-financial-composition");
        const result=composeFinancialResearch(answers,Date.now());
        if(!stillAllowed())return reply("UNAVAILABLE",404);
        return result?Response.json(result,{headers}):reply("RESEARCH_UNAVAILABLE",503);
      }
      // Explicit operator-only server reference synthesis. No browser data is
      // admitted and no additional external model is contacted.
      if(input?.["action"]==="chart_context_review"){
        if(!isOperator)return reply("OPERATOR_REQUIRED",403);
        if(process.env["VETO_AI_CHART_CONTEXT_REVIEW_ENABLED"]!=="true")return reply("UNAVAILABLE",404);
        if(Object.keys(input).length!==2||!Object.hasOwn(input,"payload"))return reply("INVALID_REQUEST",400);
        const {parseServerContextReviewRequest,buildServerContextReview}=await import("@/domain/veto-ai-chart-integration");
        const scope=parseServerContextReviewRequest(input["payload"],Date.now());
        if(!scope)return reply("INVALID_REQUEST",400);
        if(request.signal.aborted)return reply("RESEARCH_UNAVAILABLE",503);
        const upstream=await fetch(new URL("/v1/chart-intelligence",origin),{
          method:"POST",headers:{"Content-Type":"application/json","Authorization":"Bearer "+token,"X-Veto-Actor":user.id},
          body:JSON.stringify(scope),redirect:"error",signal:AbortSignal.any([request.signal,AbortSignal.timeout(10000)])
        });
        if(!upstream.ok||!upstream.headers.get("content-type")?.includes("application/json"))return reply("RESEARCH_UNAVAILABLE",503);
        const raw:unknown=await upstream.json();
        const baseline=buildServerContextReview(raw,scope,null,Date.now());
        if(!baseline||request.signal.aborted)return reply("RESEARCH_UNAVAILABLE",503);
        // Optional EYE official publication metadata only, under the existing
        // rights review. No provider text or chart causation is returned.
        const admitted=v3RightsAdmission("EYE_OFFICIAL_METADATA",process.env,Date.now());
        let eye:unknown=null;
        if(admitted.allowed){
          const [{readEyeOfficialV3Context},{projectEyeWorld}]=await Promise.all([
            import("@/lib/eye-lite-context.server"),import("@/domain/veto-eye-world-context")
          ]);
          const retained=await readEyeOfficialV3Context().catch(()=>null);
          const current=v3RightsAdmission("EYE_OFFICIAL_METADATA",process.env,Date.now());
          if(current.allowed&&current.reviewId===admitted.reviewId&&!request.signal.aborted)
            eye=projectEyeWorld(scope.base+"USDT",retained,Date.now());
        }
        const current=v3RightsAdmission("EYE_OFFICIAL_METADATA",process.env,Date.now());
        if(!current.allowed||current.reviewId!==admitted.reviewId)eye=null;
        if(request.signal.aborted)return reply("RESEARCH_UNAVAILABLE",503);
        const result=buildServerContextReview(raw,scope,eye,Date.now());
        return result?Response.json(result,{headers}):reply("RESEARCH_UNAVAILABLE",503);
      }
      const envelope=parseSynapseEnvelope(input);
      if(!envelope)return reply("INVALID_REQUEST",400);
      const {action,fields}=envelope;
      if (action==="unified_turn"&&process.env["VETO_UHI_NATIVE_GATEWAY_ENABLED"]!=="true")return reply("UNAVAILABLE",404);
      if(action==="groq_dialogue"){
        if((!isOperator&&!mobileOwner)||process.env["VETO_GROQ_GATEWAY_ENABLED"]!=="true")return reply("OPERATOR_REQUIRED",403);
        ownerDialogue=true;
      }
      if (!isOperator||action==="unified_turn"||action==="groq_dialogue") {
        const admission=publicDialogueAdmission(envelope);
        if(admission!=="ALLOW")return reply(admission,admission==="OPERATOR_REQUIRED"?403:400);
      }
      path=envelope.path;
      if (action==="ask") {
        const context=fields["context"] as Record<string,unknown>|undefined;
        const receipts=context?.["mode"]==="paper"
          ?await readHelixPaperEvidence(request,user.id,context["symbol"],context["interval"],fields["paperRunId"]):[];
        body=JSON.stringify({context,question:fields["question"],paper_receipts:receipts});
      } else if(action==="council"){
        if(process.env["VETO_GLOBAL_COUNCIL_ENABLED"]!=="true")return reply("COUNCIL_NOT_CONFIGURED",503);
        const projected=await councilPayload(fields);
        if(projected===null)return reply("INVALID_REQUEST",400);
        body=projected;
      } else if(action==="council_history"){
        if(process.env["VETO_GLOBAL_COUNCIL_MEMORY_ENABLED"]!=="true")return reply("ARCHIVE_NOT_CONFIGURED",503);
        if(Object.keys(fields).some(k=>k!=="run_id"&&k!=="compare_run_id"))return reply("INVALID_REQUEST",400);
        body=JSON.stringify(fields);
      } else body=JSON.stringify(fields);
    }
    const response = await fetch(new URL(path, origin), {
      method:readOnly ? "GET" : "POST",
      headers:{"Content-Type":"application/json","Authorization":"Bearer "+token,"X-Veto-Actor":user.id,...(ownerDialogue?{"X-Veto-Owner-Dialogue":user.id}:{})},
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
  server:{handlers:{OPTIONS:({request})=>mobilePreflight(request,"dialogue"),GET:({request})=>mobileOrigin(request,"dialogue",r=>gateway(r,true)),POST:({request})=>mobileOrigin(request,"dialogue",r=>gateway(r,false))}},
});
