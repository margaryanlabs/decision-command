/** Focused offline server/client envelope parity, not HTTP or persistence acceptance. */
import test from "node:test";
import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {fileURLToPath} from "node:url";
import {decodeReply} from "../../src/domain/veto-ai-dialogue.ts";

const asset="BTCUSDT";
const unavailable={tool:"market",payload:{state:"UNAVAILABLE"}};
const observed={tool:"market",payload:{state:"OBSERVED",context:{instrument:asset},evidence_id:"a".repeat(64),observed_ms:1800000000000,available_ms:1800000001000}};
const valid={version:"contextual-agent-v1",decision:"WAIT",grants_execution_authority:false,mode:"RULE_BASED",llm_calls_attempted:0,quality_claim:"NOT_ESTABLISHED",answer:"Native research fixture",evidence:[unavailable]};
const cases=[
 ["unavailable",{},true],
 ["observed",{evidence:[observed]},true],
 ["historical",{evidence:[{...observed,payload:{...observed.payload,state:"HISTORICAL_STALE"}}]},true],
 ["empty inventory",{evidence:[]},false],
 ["duplicate tools",{evidence:[unavailable,unavailable]},false],
 ["unknown tool",{evidence:[{tool:"unknown",payload:{state:"UNAVAILABLE"}}]},false],
 ["missing facts",{evidence:[{tool:"market",payload:{state:"UNAVAILABLE",facts:{close:1}}}]},false],
 ["ASCII boundary",{answer:"a".repeat(16000)},true],
 ["ASCII overflow",{answer:"a".repeat(16001)},false],
 ["Cyrillic boundary",{answer:"я".repeat(16000)},true],
 ["astral boundary",{answer:"😀".repeat(8000)},true],
 ["astral overflow",{answer:"😀".repeat(8001)},false],
 ["empty answer",{answer:"  "},false],
 ["execution authority",{grants_execution_authority:true},false],
];
const python=`
import json, sys, types
# The test exercises only validation. Any storage use must fail.
def forbidden(*args, **kwargs):
    raise RuntimeError("Storage forbidden in offline contract test")
db=types.ModuleType("veto_research.db")
db.session=forbidden
sys.modules[db.__name__]=db
for name in ("psycopg", "psycopg.types", "psycopg.types.json"):
    sys.modules[name]=types.ModuleType(name)
sys.modules["psycopg.types.json"].Jsonb=forbidden
from veto_research.dialogue import validate_reply
results=[]
for reply in json.load(sys.stdin):
    try:
        validate_reply(reply)
        results.append(True)
    except ValueError:
        results.append(False)
print(json.dumps(results))
`;
const replies=cases.map(([,patch])=>({...valid,...patch}));
const run=spawnSync(process.env.PYTHON||"python",["-c",python],{
 cwd:fileURLToPath(new URL("../../services/veto_research/",import.meta.url)),
 input:JSON.stringify(replies),encoding:"utf8",maxBuffer:1024*1024,
});
assert.equal(run.status,0,run.error?.message||run.stderr);
const server=JSON.parse(run.stdout);
for(const [i,[label,,expected]] of cases.entries())test(label,()=>{
 assert.equal(Boolean(decodeReply(replies[i],asset)),expected,"client");
 assert.equal(server[i],expected,"server");
});
