/** Archived Q-002 reported means, NOT HELIX_RESEARCH_V1 results or verified current data.
 * Source: docs/veto-mainnet-release/HELIX_PROJECT_QUANTUM.md, Q-002.
 * Values are bps per observation, not capital returns. All gates remain closed.
 */
export const HELIX_Q002 = Object.freeze({
 id:"HELIX-Q-002", engine:"veto-helix-quantum-binance-study.mjs", source:"BINANCE_USDM",
 classification:"EXPERIMENTAL_OHLC_AND_PUBLISHED_FUNDING", verifiedNow:false,
 candlesPerSymbol:2190, fundingPerSymbol:1095,
 windows:Object.freeze(["2025-01-01","2025-07-01","2025-10-01","2026-01-01"] as const),
 costsBps:Object.freeze([20,50] as const),
 hashes:Object.freeze({
 BTCUSDT:Object.freeze({candles:"2a15897d9409d0aaad82380d267ee28216a9614df0fffce4947afc6d446a2f69",funding:"f099891c722ae340d555c612b75a9f6e4ab8c60d0f6c2565953aa5254575baf1"}),
 ETHUSDT:Object.freeze({candles:"9b630d72d927ef79ecf09221b7108c75bd0328e79dd7b72b7024cfcc836682b6",funding:"6feca9bce9ec1f9cc3e9a5c990f5a7c8c162e6cb2360745169c24272f8be05a8"})
 }),
 paperAuthorized:false,liveAuthorized:false,validatedProfitability:false,
 equityCurve:null,drawdown:null,sharpe:null,walkForward:null
});
export type ArchiveSymbol=keyof typeof HELIX_Q002.hashes;
type Means=readonly [research:number,validation:number,final20:number,final50:number];
const rows=[
 {id:"baseline",label:"Always long (baseline)",BTCUSDT:[-19.22,-15.89,-34.09,-64.09],ETHUSDT:[-29.28,2.07,-42.48,-72.48]},
 {id:"breakout",label:"Close breakout",BTCUSDT:[-16.68,-33.05,-49.17,-79.17],ETHUSDT:[-29.94,93.04,-88.65,-118.65]},
 {id:"trend",label:"Trend continuation",BTCUSDT:[-28.97,-20.88,-63.42,-93.42],ETHUSDT:[-50.16,9.99,-95.75,-125.75]},
 {id:"reversion",label:"Reversion",BTCUSDT:[37.43,-36.65,-40.19,-70.19],ETHUSDT:[69.01,8.29,-30.30,-60.30]}
] as const satisfies readonly {id:string;label:string;BTCUSDT:Means;ETHUSDT:Means}[];
/** Final comparison uses only the same symbol and cost scenario; no extrapolation. */
export function archivedHelixComparison(symbol:unknown,cost:unknown){
 if((symbol!=="BTCUSDT"&&symbol!=="ETHUSDT")||(cost!==20&&cost!==50))return null;
 const index=cost===20?2:3;
 const benchmark=rows[0][symbol][index];
 return Object.freeze(rows.map(row=>Object.freeze({
  id:row.id,label:row.label,research20:row[symbol][0],validation20:row[symbol][1],
  finalBps:row[symbol][index],deltaToBaselineBps:Math.round((row[symbol][index]-benchmark)*100)/100,
  finalWindow:"2025-10-01/2026-01-01",costBps:cost,
  classification:"ARCHIVED_REPORTED_MEAN" as const
 })));
}
