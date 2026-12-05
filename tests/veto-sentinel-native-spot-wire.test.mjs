import {test} from "node:test";
import {spawnSync} from "node:child_process";
import {fileURLToPath} from "node:url";
import {projectNativeSpotFlow} from "../services/veto_sentinel/native-spot-flow.mjs";
test("Python fixture producer to Node PDI real JSON wire",()=>{
 const script=[
  "import sys, json",
  "from unittest.mock import patch",
  "sys.path.insert(0, 'tests')",
  "from test_sentinel_spot_archive_cli import fixture_envelope, cli, ENV, END, NOW",
  "with patch.dict(cli.os.environ, {**ENV, 'VETO_SENTINEL_SPOT_QA_GRANT': '{}'}, clear=True), patch.object(cli, 'time', return_value=NOW/1000), patch.object(cli, 'load_indexed_flow', side_effect=lambda *args: fixture_envelope()):",
  "    raise SystemExit(cli.main(['BTCUSDT', str(END)]))"
 ].join("\n");
 const cwd=fileURLToPath(new URL("../services/veto_research/",import.meta.url));
 const child=spawnSync("python3",["-c",script],{cwd,encoding:"utf8",timeout:10000,killSignal:"SIGKILL",maxBuffer:65536,shell:false});
 if(child.error||child.status!==0)throw Error("Python fixture process failed");
 const envelope=JSON.parse(child.stdout),now=1796464803000;
 const result=projectNativeSpotFlow(envelope,"BTCUSDT",now,now,5000);
 const cases=[
 ["actual Python wire",envelope.schema==="sentinel-native-spot-flow-v1"],
 ["PDI",result.state==="OBSERVED_FEATURES"&&result.metrics.aggressorImbalance===.2],
 ["exact source",result.instrumentId==="BINANCE_US:SPOT:BTCUSDT"],
 ["local admission",result.availableAt===1796464801000],
 ["no authority",result.score===null&&!result.tradeAuthorized&&!result.commercialReady]
 ];
 for(const [n,ok] of cases)if(!ok)throw Error(n);
});
