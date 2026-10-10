/**
 * Run the real Python forward-core unit suite during the Vercel/Node build.
 * Fail closed if Python is missing; never report unexecuted tests as passed.
 */
import {spawnSync} from "node:child_process";
import {resolve} from "node:path";
const root=resolve("services/veto_intelligence");
const outcome=spawnSync("python3",[
  "-m","unittest","discover","-s",resolve(root,"tests"),
  "-p","test_research_*.py","-v",
],{
  encoding:"utf8",
  timeout:60_000,
  env:{...process.env,PYTHONPATH:root},
});
if(outcome.stdout)process.stdout.write(outcome.stdout);
if(outcome.stderr)process.stderr.write(outcome.stderr);
if(outcome.error){
  console.error("Forward Python test runner unavailable:",outcome.error.message);
  process.exit(1);
}
if(outcome.status!==0)process.exit(outcome.status??1);
console.log("Forward Paper + H017 prospective research Python unit suites passed.");
