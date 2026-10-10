/**
 * Financial Frontier E2D — offline CLI; no live trading, network or DB actions.
 * node research/financial_frontier_e2d/cli.mjs --mode inspect
 * node .../cli.mjs --mode forecast --data-dir DIR --asof 2026-10-11T02:00:00Z
 * node .../cli.mjs --mode evaluate --data-dir DIR --forecasts FILE --asof 2026-11-10T01:00:00Z
 *
 * Data-dir: XRP-USDT-SWAP.json, DOGE-USDT-SWAP.json, ADA-USDT-SWAP.json:
 * each is an array of original OKX hourly kline arrays from a verified source.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { HOUR, assertManifest, hash, parseOkx, forecastRecords, evaluate } from "./core.mjs";

function options(argv){
  const args={};
  for(let i=0;i<argv.length;i+=2){
    if(!["--mode","--data-dir","--asof","--forecasts"].includes(argv[i]) ||
       !argv[i+1] || argv[i+1].startsWith("--") || args[argv[i]])
      throw Error("Bad E2D CLI arguments; see README.md");
    args[argv[i]]=argv[i+1];
  }
  if(!["inspect","forecast","evaluate"].includes(args["--mode"]))
    throw Error("--mode inspect|forecast|evaluate is required");
  return args;
}
const path=fileURLToPath(new URL("./FROZEN_PROTOCOL_2026-10-10.json",import.meta.url));
const manifest=JSON.parse(readFileSync(path,"utf8"));
assertManifest(manifest);
const args=options(process.argv.slice(2));
const asOfStr=args["--asof"]||new Date().toISOString();
const asOfMs=Date.parse(asOfStr);
if(!Number.isSafeInteger(asOfMs) || asOfMs>Date.now())
  throw Error("As-of timestamp invalid or in the future");
if(args["--mode"]==="inspect"){
  console.log(JSON.stringify({
    protocol_id:manifest.protocol_id,
    preregistered_at_utc:manifest.frozen_at_utc,
    manifest_sha256:hash(manifest),
    observation_window:[manifest.targets.window_start_utc,
      manifest.targets.window_end_exclusive_utc],
    scoring_not_before_utc:manifest.future_evidence_gate.no_results_before_utc,
    no_independent_source_hash_at_freeze:true,
    research_only:true,
    trade_authority:"NONE",
    state:"WAITING_FOR_GENUINELY_FUTURE_DATA",
  },null,2));
  process.exit(0);
}
if(!args["--data-dir"])throw Error("--data-dir required");
const market={};
for(const symbol of manifest.targets.symbols){
  const filename=join(args["--data-dir"],symbol+".json");
  const raw=JSON.parse(readFileSync(filename,"utf8"));
  // Reject gaps, future disclosure, unconfirmed bars and malformed records.
  parseOkx(raw,symbol,asOfMs);
  market[symbol]=raw;
}
if(args["--mode"]==="forecast"){
  if(asOfMs<Date.parse(manifest.future_evidence_gate.first_runnable_forecast_utc))
    throw Error("Cannot forecast before E2D starts");
  const lastCompletedOpen=Math.floor(asOfMs/HOUR)*HOUR-HOUR;
  // NEVER backfill earlier hours with a freshly generated timestamp:
  // missed hourly predictions are genuinely missing, not retroactively repaired.
  const batch=manifest.targets.symbols.flatMap(s=>
    forecastRecords(manifest,s,market[s],asOfMs).filter(row=>
      row.decision_bar_open_ms===lastCompletedOpen));
  // A forecast row is a point-in-time candidate, NOT proof of timely submission.
  // To claim genuine prequential testing, externally timestamp its hash/commit
  // before any corresponding target bar closes.
  const unique=new Set();
  for(const row of batch){
    const key=row.symbol+"|"+row.decision_bar_open_ms;
    if(unique.has(key))throw Error("Duplicate row in output");
    unique.add(key);
    console.log(JSON.stringify(row));
  }
  if(!batch.length)throw Error("No valid E2D forecast rows yet");
}else{
  if(!args["--forecasts"])throw Error("An independently committed forecast log is required");
  const file=readFileSync(args["--forecasts"],"utf8");
  const predictions=file.trim().split(/\r?\n/).map(line=>JSON.parse(line));
  const result=evaluate(manifest,predictions,market,asOfMs);
  result.forecast_file_sha256=hash(file);
  // Never automatically claim a true prospective run: independent review of
  // timestamped append-only commit history is external to this offline script.
  console.log(JSON.stringify(result,null,2));
}
