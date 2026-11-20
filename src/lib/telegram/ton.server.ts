import {Address} from "@ton/core";
import {db, env, reply} from "./platform.server";
import {digest, secret, SITE} from "./protocol";
import {readTonProof,verifyTonSignature} from "./ton-proof";
import {tonCenter} from "./ton-center.server";
import type {Identity} from "./identity.server";

export const tonEnabled=()=>env("VETO_TELEGRAM_TON") === "true";
export async function tonAction(identity:Identity,session:string,action:unknown,input:unknown){
  if(!tonEnabled()||!identity.owner_id)return reply({code:"TON_UNAVAILABLE"},409);
  const tid=identity.telegram_id;
  const wallet=db().from("vc_telegram_wallets");
  if(action==="ton-nonce"){
    const nonce=secret();
    const {error}=await db().from("vc_telegram_wallet_challenges").insert({nonce_hash:digest(nonce),telegram_id:tid,session_hash:session});
    if(error)throw new Error("TON_STORAGE_UNAVAILABLE");
    return reply({nonce});
  }
  if(action==="ton-verify"){
    const proof=readTonProof(input,new URL(SITE).hostname);
    if(!proof||proof.network==="-3"&&env("VETO_TELEGRAM_TON_TESTNET")!=="true")
      return reply({code:"TON_PROOF_INVALID"},422);
    const chain=tonCenter(proof.network);
    const account=await chain.account(proof.address);
    let key=proof.initialKey;
    if(account.state==="active"){
      key=await chain.publicKey(proof.address).catch(()=>null);
      if(!key)return reply({code:"TON_KEY_UNAVAILABLE"},422);
    }
    if(account.state==="frozen"||!key||!verifyTonSignature(proof,key))return reply({code:"TON_PROOF_INVALID"},422);
    const {data,error}=await db().rpc("vc_telegram_wallet_verify",{p_id:tid,p_session:session,p_nonce:digest(proof.nonce),
      p_address:proof.address.toRawString(),p_network:proof.network});
    if(error)throw new Error("TON_STORAGE_UNAVAILABLE");
    return data===true?reply({ok:true}):reply({code:"TON_PROOF_EXPIRED"},409);
  }
  if(action==="ton-disconnect"){
    const r=await wallet.delete().eq("telegram_id",tid);
    if(r.error)throw new Error("TON_STORAGE_UNAVAILABLE");
    return reply({ok:true});
  }
  const {data,error}=await wallet.select("address,network,verified_at").eq("telegram_id",tid).maybeSingle();
  if(error)throw new Error("TON_STORAGE_UNAVAILABLE");
  if(!data)return reply({wallet:null});
  const chain=tonCenter(data.network);
  const address=Address.parseRaw(data.address);
  const [balance,transactions]=await Promise.allSettled([
    chain.account(address),chain.recentTransactions(address),
  ]);
  return reply({wallet:{address:address.toString({testOnly:data.network==="-3"}),network:data.network,verifiedAt:data.verified_at,
    balance:balance.status==="fulfilled"?balance.value.balance:null,
    history:transactions.status==="fulfilled"?transactions.value:null}});
}

type Point=[number,number];
let snapshot:{loaded:number;points:Point[]}|null=null;
let inflight:Promise<Point[]>|null=null;
export async function tonMarket(){
  if(snapshot&&Date.now()-snapshot.loaded<600_000)return snapshot;
  inflight??=(async()=>{
    const r=await fetch("https://api.coingecko.com/api/v3/coins/the-open-network/market_chart?vs_currency=usd&days=1",
      {redirect:"error",signal:AbortSignal.timeout(5000)});
    if(!r.ok)throw new Error("MARKET_SOURCE_UNAVAILABLE");
    const v:unknown=(await r.json())?.prices;
    if(!Array.isArray(v))throw new Error("MARKET_SOURCE_INVALID");
    const points=v.filter((p):p is Point=>Array.isArray(p)&&p.length===2&&Number.isSafeInteger(p[0])&&
      p[0]>Date.now()-90_000_000&&p[0]<=Date.now()+30_000&&typeof p[1]==="number"&&Number.isFinite(p[1])&&p[1]>0)
      .sort((a,b)=>a[0]-b[0]).slice(-300);
    if(points.length<2)throw new Error("MARKET_SOURCE_INVALID");
    return points;
  })().finally(()=>{inflight=null;});
  try {snapshot={loaded:Date.now(),points:await inflight};return snapshot;}
  catch{return snapshot;}
}
