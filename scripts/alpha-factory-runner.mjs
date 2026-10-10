/**
 * AF-02: headless, bounded, public-feed research job.
 * Execution: node --experimental-strip-types scripts/alpha-factory-runner.mjs
 *
 * No credentials, orders, trading authority, DB writes or self-modifying models.
 * A scheduled GitHub workflow invokes this only if GitHub Actions is runnable.
 */
import { writeFile, mkdir, rename } from "node:fs/promises";
import { resolve, join } from "node:path";
import { pathToFileURL } from "node:url";
import { runFactoryBatch, exportFactoryEvidence, FACTORY_ASSETS } from "../src/domain/alpha-factory-af01.ts";
import { normalizePublicVenueCandles, MarketHistoryError } from "../src/domain/education/market-history-normalization.ts";

export const AF02_PROTOCOL="veto-headless-public-research-af02-v1";
export const AF02_SOURCE="https://api.hyperliquid.xyz/info";
export const AF02_CANDLE_LIMIT=500;

export function parseHyperliquidResearchCandles(raw) {
  if(!Array.isArray(raw)||raw.length<200||raw.length>AF02_CANDLE_LIMIT)
    throw new MarketHistoryError("INVALID_PUBLIC_CANDLE_WINDOW");
  return raw.map((v,i)=>{
    if(!v||typeof v!=="object")
      throw new MarketHistoryError("INVALID_PUBLIC_CANDLE_ROW_"+i);
    const at=(key)=>v[key];
    const asNumber=(key)=>{
      const value=at(key);
      if(typeof value!=="number"&&typeof value!=="string")
        throw new MarketHistoryError("INVALID_PUBLIC_CANDLE_FIELD_"+key);
      const parsed=Number(value);
      if(!Number.isFinite(parsed))throw new MarketHistoryError("INVALID_PUBLIC_CANDLE_FIELD_"+key);
      return parsed;
    };
    return {
      openTime:asNumber("t"),closeTime:asNumber("T"),
      open:asNumber("o"),high:asNumber("h"),low:asNumber("l"),
      close:asNumber("c"),volume:asNumber("v"),trades:asNumber("n"),
    };
  });
}

export async function fetchHeadlessResearchHistory(coin,options={}) {
  if(!FACTORY_ASSETS.includes(coin))throw new MarketHistoryError("UNSUPPORTED_RESEARCH_COIN");
  const now=options.now??Date.now();
  const request=options.fetcher??fetch;
  const timeout=AbortSignal.timeout(18_000);
  const signal=options.signal?AbortSignal.any([options.signal,timeout]):timeout;
  const response=await request(AF02_SOURCE,{
    method:"POST",headers:{"Content-Type":"application/json","Accept":"application/json"},
    body:JSON.stringify({
      type:"candleSnapshot",
      req:{coin,interval:"1h",startTime:now-500*3_600_000,endTime:now},
    }),signal,
  });
  if(!response.ok)throw new MarketHistoryError("PUBLIC_VENUE_HTTP_"+response.status);
  const candles=parseHyperliquidResearchCandles(await response.json());
  // This existing domain validator excludes unfinished bars, OHLCV anomalies,
  // out-of-order timestamps, gaps and stale observations. No gap filling.
  return normalizePublicVenueCandles(candles,coin,now,"Hyperliquid");
}
const iso=(t)=>new Date(t).toISOString();
const scrub=(reason)=>String(reason??"SOURCE_UNAVAILABLE").replace(/[^\w .:()\-/]/g,"?").slice(0,120);

export function makeHeadlessResearchSummary(batch,runnerInfo={}) {
  const successes=batch.runs.filter(r=>r.status==="RESEARCH_ONLY");
  const failures=batch.runs.filter(r=>r.status!=="RESEARCH_ONLY");
  const complete=successes.length===FACTORY_ASSETS.length;
  const rows=batch.runs.map(r=>{
    if(r.status!=="RESEARCH_ONLY")return {
      symbol:r.symbol,status:"SOURCE_UNAVAILABLE",error:scrub(r.reason),
      scientificAuthority:"NOT_VALIDATED",
    };
    return {
      symbol:r.symbol,status:"RESEARCH_ONLY",
      venue:r.series.venue,sourceBars:r.series.bars,
      from:iso(r.series.firstClosedAt),to:iso(r.series.lastClosedAt),
      forecastModel:r.discovery.selectedCandidate,
      discoveryBaselineMae:r.discovery.baselineMAE,
      discoveryCandidateMae:r.discovery.candidateMAE,
      discoveryVerdict:r.discovery.verdict,
      walkForwardNetPercent:r.walkforward.linkedOosReturnPct,
      passiveNetPercent:r.walkforward.linkedBenchmarkReturnPct,
      doubleFeeNetPercent:r.walkforward.linkedDoubleFeeReturnPct,
      walkForwardFolds:r.walkforward.folds.length,
      scientificAuthority:"NOT_VALIDATED",
    };
  });
  return {
    schemaVersion:1,protocol:AF02_PROTOCOL,source:batch.source,
    venue:batch.venue,startedAt:batch.startedAt,finishedAt:batch.finishedAt,
    jobStatus:complete?"COMPLETE_UNVERIFIED":"PARTIAL_OR_SOURCE_FAILURE",
    complete,successfulAssets:successes.length,failedAssets:failures.length,
    scannedAssets:[...FACTORY_ASSETS],feeBps:batch.feeBps,
    tradingEnabled:false,paperTradingConnected:false,promotionAuthorized:false,
    scientificValidated:false,independentSourceAttestation:false,
    scheduledRunnerRequested:true,
    // GitHub SHA is provenance of code snapshot, NOT source signing.
    codeRevision:typeof runnerInfo.sha==="string"?runnerInfo.sha.slice(0,40):"UNKNOWN",
    rows,
  };
}

export function formatHeadlessResearchMarkdown(summary) {
  const lines=[
    "# VETO Alpha Factory / AF-02 — Headless Research Evidence",
    "",
    "**"+summary.jobStatus+"** · "+summary.finishedAt,
    "",
    "This report is a scheduled *research observation*, not validated alpha, proof of trade execution or automated model promotion.",
    "",
    "| Asset | Data | Bars | OOS MAE (candidate / baseline) | Net historical model % |",
    "|---|---|---:|---|---:|",
  ];
  for(const row of summary.rows){
    if(row.status!=="RESEARCH_ONLY"){
      lines.push("| "+row.symbol+" | SOURCE UNAVAILABLE — "+scrub(row.error)+" | — | — | — |");
    }else{
      lines.push("| "+row.symbol+" | UNVERIFIED PUBLIC BARS | "+row.sourceBars+" | "+
        row.discoveryCandidateMae.toFixed(5)+" / "+row.discoveryBaselineMae.toFixed(5)+" | "+
        row.walkForwardNetPercent.toFixed(2)+"% |");
    }
  }
  lines.push("","### Boundaries",
    "- Two existing immutable mathematics protocols: Academy Discovery 011 (magnitude MAE) and Research 009 (historical costed SMA vs passive).",
    "- The model's forecast MAE is not a trading return. Historical model returns are not live fills.",
    "- Source market candles are from public Hyperliquid REST; no independent venue-signed attestation.",
    "- Preselected three-asset universe, 10bps hypothetical cost. No researcher selection corrections or true independent replication.",
    "- Paper and live trading are forbidden. This report is not automatically promoted to any Decision Engine.",
    "- Complete original timestamp/close observations are included in the JSON artifact for reproducibility.",
  );
  return lines.join("\n")+"\n";
}

export async function executeHeadlessResearch({
  fetcher=fetchHeadlessResearchHistory,outputDir=".research-artifacts/af02",
  now=Date.now,revision=process.env["GITHUB_SHA"]??"LOCAL",
}={}) {
  const batch=await runFactoryBatch((coin,signal)=>fetcher(coin,{signal,now:now()}),"Hyperliquid",undefined,now);
  const summary=makeHeadlessResearchSummary(batch,{sha:revision});
  const packet=exportFactoryEvidence(batch);
  if(packet.tradingEnabled!==false||summary.paperTradingConnected!==false||
     summary.promotionAuthorized!==false)
    throw new Error("UNSAFE_RESEARCH_AUTHORITY");
  const dir=resolve(outputDir);
  await mkdir(dir,{recursive:true});
  const writeAtomic=async(name,contents)=>{
    const dest=join(dir,name),tmp=dest+".tmp";
    await writeFile(tmp,contents,"utf8");
    await rename(tmp,dest);
  };
  await writeAtomic("af02-summary.json",JSON.stringify(summary,null,2)+"\n");
  await writeAtomic("af02-evidence.json",JSON.stringify({
    ...packet,runnerProtocol:AF02_PROTOCOL,codeRevision:summary.codeRevision,
    sourceAttested:false,scientificValidated:false,
  },null,2)+"\n");
  await writeAtomic("af02-report.md",formatHeadlessResearchMarkdown(summary));
  return summary;
}

const isCli=Boolean(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href);
if(isCli){
  const index=process.argv.indexOf("--output-dir");
  const outputDir=index<0?".research-artifacts/af02":process.argv[index+1];
  if(!outputDir||process.argv.includes("--help")){
    process.stdout.write("Usage: node --experimental-strip-types scripts/alpha-factory-runner.mjs [--output-dir <path>]\n");
  }else{
    executeHeadlessResearch({outputDir})
      .then(summary=>{
        process.stdout.write(JSON.stringify({
          protocol:summary.protocol,status:summary.jobStatus,
          successfulAssets:summary.successfulAssets,failedAssets:summary.failedAssets,
          finishedAt:summary.finishedAt,scientificValidated:false,tradingEnabled:false,
        })+"\n");
        if(!summary.complete)process.exitCode=2; // never call partial result a successful production run
      })
      .catch(error=>{
        process.stderr.write("AF02_RESEARCH_FAILED "+scrub(error instanceof Error?error.message:error)+"\n");
        process.exitCode=1;
      });
  }
}
