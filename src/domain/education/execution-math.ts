/**
 * VETO Academy fifth lab. Deterministic educational snapshots ONLY.
 * No exchange API, funds, orders, live trading, liquidation prices or portfolio advice.
 */
export type Level={price:number;size:number};
export type Side="buy"|"sell";
export type MarketOrderInput={
  side:Side;
  quantity:number;
  bids:Level[];
  asks:Level[];
  takerFeeBps:number;
};
const bounded=(n:number,min:number,max:number)=>Number.isFinite(n)?Math.max(min,Math.min(max,n)):min;
export function simulateSnapshotExecution(input:MarketOrderInput){
  const side=input.side==="sell"?"sell":"buy";
  const quantity=bounded(input.quantity,0,100_000);
  const takerFeeBps=bounded(input.takerFeeBps,0,500);
  const normalize=(values:Level[],dir:1|-1):Level[]=>{
    const map=new Map<number,number>();
    for(const level of values.slice(0,100)){
      const price=bounded(level.price,0,1_000_000);
      const size=bounded(level.size,0,100_000);
      if(price>0&&size>0)map.set(price,(map.get(price)??0)+size);
    }
    return [...map].map(([price,size])=>({price,size})).sort((a,b)=>dir*(a.price-b.price));
  };
  const bids=normalize(input.bids,-1),asks=normalize(input.asks,1);
  const bestBid=bids[0]?.price??null,bestAsk=asks[0]?.price??null;
  const crossedBook=bestBid!==null&&bestAsk!==null&&bestBid>=bestAsk;
  const mid=bestBid!==null&&bestAsk!==null?(bestBid+bestAsk)/2:null;
  const absoluteSpread=bestBid!==null&&bestAsk!==null?bestAsk-bestBid:null;
  const spreadBps=absoluteSpread!==null&&mid&&mid>0?absoluteSpread/mid*10000:null;
  const levels=side==="buy"?asks:bids;
  let remaining=quantity,grossNotional=0;
  const fills:{price:number;size:number;notional:number}[]=[];
  for(const level of levels){
    if(remaining<=0)break;
    const size=Math.min(level.size,remaining);
    grossNotional+=size*level.price;
    fills.push({price:level.price,size,notional:size*level.price});
    remaining=Math.max(0,remaining-size);
  }
  const filled=quantity-remaining;
  const averagePrice=filled>0?grossNotional/filled:null;
  const benchmark=levels[0]?.price??null;
  const slippageBps=averagePrice!==null&&benchmark!==null&&benchmark>0
    ?(side==="buy"?(averagePrice-benchmark)/benchmark:(benchmark-averagePrice)/benchmark)*10000:null;
  const fee=grossNotional*takerFeeBps/10000;
  const totalCash=side==="buy"?grossNotional+fee:grossNotional-fee;
  return {
    side,quantity,takerFeeBps,bids,asks,bestBid,bestAsk,crossedBook,mid,absoluteSpread,spreadBps,
    fills,filled,remaining,partial:remaining>1e-8,averagePrice,benchmark,slippageBps,fee,grossNotional,totalCash,
  };
}
export type PerpIllustrationInput={
  marginUsd:number;leverage:number;adverseMovePct:number;
  feeBpsEachSide:number;fundingPctPerInterval:number;intervals:number;
};
export function simulateLinearPerpIllustration(input:PerpIllustrationInput){
  const marginUsd=bounded(input.marginUsd,1,1_000_000);
  const leverage=bounded(input.leverage,1,100);
  const adverseMovePct=bounded(input.adverseMovePct,0,100);
  const feeBpsEachSide=bounded(input.feeBpsEachSide,0,500);
  const fundingPctPerInterval=bounded(input.fundingPctPerInterval,-5,5);
  const intervals=Math.round(bounded(input.intervals,0,90));
  const notional=marginUsd*leverage;
  const grossPriceLoss=notional*adverseMovePct/100;
  const entryExitFees=notional*2*feeBpsEachSide/10000;
  // Signed cash flow for LONG: positive funding means long pays, negative means long receives.
  const longFundingPaid=notional*(fundingPctPerInterval/100)*intervals;
  const totalLongLoss=grossPriceLoss+entryExitFees+longFundingPaid;
  return {marginUsd,leverage,adverseMovePct,feeBpsEachSide,fundingPctPerInterval,intervals,notional,
    grossPriceLoss,entryExitFees,longFundingPaid,totalLongLoss,
    hypotheticalRemainingMargin:marginUsd-totalLongLoss,
    lossPctOfPostedMargin:totalLongLoss/marginUsd*100,
    // NEVER output "liquidation threshold" from this toy model.
  };
}
