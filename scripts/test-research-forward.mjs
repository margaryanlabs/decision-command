/**
 * Deterministic Python scientific-core tests in Vercel build, no optional
 * pytest-only institutional suites. Every specified suite MUST execute.
 */
import {spawnSync} from "node:child_process";
import {resolve} from "node:path";
const root=resolve("services/veto_intelligence");
const suites=["test_research_forward_paper.py","test_research_h017.py","test_research_h017_audit.py","test_research_replication_022.py","test_research_h023_capture.py","test_offline_evidence_ledger.py","test_offline_risk_forecaster.py","test_offline_candle_snapshot.py","test_offline_risk_settlement.py","test_offline_risk_evaluation.py","test_offline_reproduce.py","test_offline_walk_forward.py","test_offline_research_gate.py","test_offline_end_to_end.py","test_offline_parity.py","test_offline_real_archive_gate.py"];
for(const file of suites){
  const result=spawnSync("python3",[
    "-m","unittest","discover","-s",resolve(root,"tests"),"-p",file,"-v",
  ],{encoding:"utf8",timeout:60_000,env:{...process.env,PYTHONPATH:root}});
  if(result.stdout)process.stdout.write(result.stdout);
  if(result.stderr)process.stderr.write(result.stderr);
  if(result.error){
    console.error("Python scientific suite failed to start:",file,result.error.message);
    process.exit(1);
  }
  if(result.status!==0)process.exit(result.status??1);
  console.log("PASS:",file);
}
// This additional Node suite re-fits and re-scores the exact REAL frozen Binance
// source archive; unlike the synthetic Python fixtures, it verifies empirical
// reproducibility of the saved JS diagnostic, NOT independent alpha.
const js=spawnSync(process.execPath,["--test","tests/reproduce-veto-zero-js.test.mjs"],
  {encoding:"utf8",timeout:60_000});
if(js.stdout)process.stdout.write(js.stdout);
if(js.stderr)process.stderr.write(js.stderr);
if(js.error || js.status!==0){
  console.error("Frozen-source JS reproduction did not pass",js.error?.message??js.status);
  process.exit(js.status??1);
}
console.log("PASS: frozen real-source JS risk reproduction (retrospective only)");
console.log("Forward, Frontier and VETO ZERO ledger, risk-model, public source outcome settlement, and chronological evaluation, frozen-source integrity and walk-forward, research governance and true SQLite end-to-end and two-engine parity tests passed.");
