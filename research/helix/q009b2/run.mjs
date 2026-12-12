// Q009B2 reproduction from hash-verified local research captures.
import {load2023,compare2023} from "./three-year.mjs";
import {simulateAlpha} from "../q008a/alpha.mjs";
import {simulateCostAware} from "../q008b/cost.mjs";
const data=["BTCUSDT","ETHUSDT","SOLUSDT"].map(s=>load2023(s,process.argv[2]??"research/helix"));
console.log(JSON.stringify(compare2023(data,simulateAlpha,simulateCostAware),null,2));
