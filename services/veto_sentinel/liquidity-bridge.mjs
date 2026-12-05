/** Server research adapter. Archive index, market metadata, connection epochs
 * and rights grants must be supplied by authenticated existing capture services.
 * Reuses V54 parsing and V71 math. No socket, storage, order or UI action. */
import {createHash} from "node:crypto";
import {parseVetoLiveBook} from "../../src/domain/veto-live-market.ts";
import {deriveVetoLiquidity} from "../../src/domain/veto-charts-v71-liquidity.ts";
import {projectLiquidity} from "../../src/domain/veto-sentinel-research.mjs";
const stamp=x=>Number.isSafeInteger(x)&&x>=1e12&&x<=4102444800000;
const str=x=>typeof x==="string"&&x.length>0&&x.length<=256;
const hash=x=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x);
const fail=reason=>({state:"INSUFFICIENT_DATA",reason,score:null,tradeAuthorized:false,commercialReady:false});
export function archivedLiquidity(raw,index,grant,cutoff){
 if(!Buffer.isBuffer(raw)||!raw.length||raw.length>262144||!stamp(cutoff)||!index||!hash(index.rawDataHash)||!hash(index.evidenceId)||!str(index.revision)||!str(index.contractSpecId)||!str(index.connectionEpoch)||!stamp(index.eventAt)||!stamp(index.observedAt)||!stamp(index.availableAt)||index.eventAt>index.observedAt||index.observedAt>index.availableAt||index.availableAt>cutoff||cutoff-index.eventAt>15000)return fail("INVALID_OR_STALE_INDEX");
 if(index.sourceId!=="HYPERLIQUID_L2"||index.venue!=="hyperliquid"||index.profile!=="CRYPTO_PERPETUAL"||index.marketType!=="perpetual"||index.assetClass!=="crypto"||index.quoteCurrency!=="USD"||!["BTC","ETH","SOL"].includes(index.providerSymbol)||index.instrumentId!=="HYPERLIQUID:PERP:"+index.providerSymbol||index.coverage!=="PARTIAL"||index.identityConfirmed!==true)return fail("UNSUPPORTED_SCOPE");
 if(!grant||grant.sourceId!==index.sourceId||grant.observationKind!=="L2_SNAPSHOT_SEQUENCE"||grant.research!==true||!str(grant.rightsReceiptId)||grant.rightsReceiptId!==index.rightsReceiptId||!stamp(grant.validFrom)||!stamp(grant.validUntil)||grant.validUntil<=cutoff)return fail("RIGHTS_NOT_ADMITTED");
 const bytes=Buffer.from(raw);
 if(createHash("sha256").update(bytes).digest("hex")!==index.rawDataHash)return fail("HASH_MISMATCH");
 let cap;try{cap=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes));}catch{return fail("INVALID_CAPTURE")}
 if(cap?.schema!=="sentinel-hl-l2-capture-v1"||cap.endpoint!=="wss://api.hyperliquid.xyz/ws"||cap.symbol!==index.providerSymbol||cap.quote!=="USD"||cap.connectionEpoch!==index.connectionEpoch||cap.transportContinuous!==true||!Array.isArray(cap.frames)||cap.frames.length!==3)return fail("INVALID_CONNECTION_CAPTURE");
 const books=[];let prevReceive=0,prevSequence=null;
 for(const frame of cap.frames){
  if(!frame||frame.connectionEpoch!==cap.connectionEpoch||!Number.isSafeInteger(frame.sequence)||frame.sequence<0||(prevSequence!==null&&frame.sequence!==prevSequence+1)||!stamp(frame.receivedAt)||frame.receivedAt<=prevReceive||frame.receivedAt>index.observedAt)return fail("CAPTURE_GAP_OR_CLOCK");
  const book=parseVetoLiveBook(frame.payload,index.providerSymbol,frame.receivedAt);
  if(!book||!stamp(book.observedAt)||book.observedAt>frame.receivedAt||book.observedAt<grant.validFrom)return fail("INVALID_EXCHANGE_FRAME");
  books.push(book);prevSequence=frame.sequence;prevReceive=frame.receivedAt;
 }
 if(prevReceive!==index.observedAt||books[2].observedAt!==index.eventAt)return fail("INDEX_CAPTURE_MISMATCH");
 const result=deriveVetoLiquidity({symbol:index.providerSymbol,quote:index.quoteCurrency,books,now:cutoff,connected:true,bookCurrent:true});
 if(result.state!=="OBSERVED")return fail(result.reason);
 const receipt={...index,session:"24x7",calendar:"24x7",rights:{research:true}};
 const feature=projectLiquidity(receipt,{...result,instrumentId:index.instrumentId,quoteCurrency:index.quoteCurrency,evidenceId:index.evidenceId},cutoff,15000);
 if(feature.state!=="OBSERVED_FEATURES")return fail(feature.reason);
 return {...feature,archiveIntegrity:"MATCHED",sourcePublicationAt:null,availabilityMode:"LOCAL_ADMISSION_ONLY",providerAuthenticity:"REQUIRES_TRUSTED_CAPTURE",historicalReplay:false,commercialReady:false,tradeAuthorized:false};
}
