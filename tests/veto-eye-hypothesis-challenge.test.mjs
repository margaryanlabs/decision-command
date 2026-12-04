import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {buildEyeChallengeDesk} from "../src/domain/eye-hypothesis-challenge.ts";

const observed={
  symbol:"BTC",status:"OBSERVED",snapshot:{symbol:"BTC",change24hPct:-3},
  asOf:1,newsAsOf:1,directCount:2,contextualCount:1,evidence:[],paths:[],
  peers:[
    {symbol:"ETH",change24hPct:-2.2,priceObservedAt:1},
    {symbol:"SOL",change24hPct:-1.6,priceObservedAt:1},
    {symbol:"HYPE",change24hPct:1.3,priceObservedAt:1}
  ],
  divergentPeers:["HYPE"]
};
const autopsy={
  status:"OBSERVED",
  windows:{
    "1h":{status:"OBSERVED",changePct:-.5},
    "4h":{status:"OBSERVED",changePct:1.4},
    "24h":{status:"OBSERVED",changePct:-2.6}
  }
};
const byId=(output,id)=>output.find(c=>c.id===id);

test("Challenge Desk distinguishes conflicting peer movement and direct source mentions",()=>{
  const out=buildEyeChallengeDesk(observed,autopsy);
  assert.equal(out.length,3);
  const broad=byId(out,"BROAD_PARTICIPATION");
  assert.equal(broad.status,"MIXED_PEER_DIRECTIONS");
  assert.equal(broad.counts.same,2);
  assert.equal(broad.counts.opposite,1);
  assert.equal(broad.counts.compared,3);
  const news=byId(out,"ASSET_CATALYST");
  assert.equal(news.status,"DIRECT_HEADLINE_MENTIONS");
  assert.equal(news.counts.directMentions,2);
  assert.equal(news.provenance,"SOURCE_HEADLINES");
});

test("Opposite measured 4h and 24h moves are contradictory, not a reversal signal",()=>{
  const output=buildEyeChallengeDesk(observed,autopsy);
  const time=byId(output,"HORIZON_CONTRADICTION");
  assert.equal(time.status,"TIMEFRAME_DIVERGENCE");
  assert.equal(time.observed.change4hPct,1.4);
  assert.equal(time.observed.change24hPct,-2.6);
  assert.match(time.limitation,/cannot establish a trend reversal/);
});

test("Peer alignment is observed only with sufficient same-venue peers",()=>{
  const aligned={...observed,peers:observed.peers.slice(0,2)};
  assert.equal(byId(buildEyeChallengeDesk(aligned,autopsy),"BROAD_PARTICIPATION").status,
    "DIRECTIONALLY_ALIGNED");
  const scarce={...observed,peers:[observed.peers[0]]};
  assert.equal(byId(buildEyeChallengeDesk(scarce,autopsy),"BROAD_PARTICIPATION").status,
    "INSUFFICIENT_EVIDENCE");
});

test("Unavailable feeds and closed-candle history do not produce invented narratives",()=>{
  const missing={...observed,newsAsOf:null,snapshot:null,peers:[]};
  const result=buildEyeChallengeDesk(missing,null);
  assert.equal(byId(result,"ASSET_CATALYST").status,"INSUFFICIENT_EVIDENCE");
  assert.equal(byId(result,"BROAD_PARTICIPATION").status,"INSUFFICIENT_EVIDENCE");
  assert.equal(byId(result,"HORIZON_CONTRADICTION").status,"INSUFFICIENT_EVIDENCE");
  assert.equal(byId(result,"HORIZON_CONTRADICTION").observed.change4hPct,null);
});

test("No direct mention is a limited sample observation, not proof of no catalyst",()=>{
  const result=buildEyeChallengeDesk({...observed,directCount:0},autopsy);
  assert.equal(byId(result,"ASSET_CATALYST").status,"NO_DIRECT_MENTIONS");
});

test("Small price changes never count as strong cross-venue directional evidence",()=>{
  const p={...observed,peers:[
    {symbol:"ETH",change24hPct:-.03,priceObservedAt:1},
    {symbol:"SOL",change24hPct:0,priceObservedAt:1}
  ]};
  const result=buildEyeChallengeDesk(p,autopsy);
  assert.equal(byId(result,"BROAD_PARTICIPATION").status,"INSUFFICIENT_EVIDENCE");
});

test("Challenge UI is mounted, source-first and has no order execution",()=>{
  const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
  const component=read("src/components/charts/veto-eye-challenge-desk.tsx");
  const domain=read("src/domain/eye-hypothesis-challenge.ts");
  const pulse=read("src/components/charts/veto-eye-market-pulse.tsx");
  const css=read("src/components/charts/veto-eye-challenge-desk.css");
  assert.match(component,/buildEyeChallengeDesk/);
  assert.match(component,/Challenge this interpretation/);
  assert.match(component,/What supports the move/);
  assert.match(pulse,/VetoEyeChallengeDesk/);
  assert.match(css,/@media\(max-width:580px\)/);
  assert.match(domain,/not causal attribution/);
  assert.doesNotMatch(component+domain,/Math\.random|predictReturn|buySignal|sellSignal|placeOrder|sendOrder/);
});
