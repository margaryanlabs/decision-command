import type {Address} from "@ton/core";
import {env} from "./platform.server";
import {object} from "./protocol";

type Method="getAddressInformation"|"runGetMethod"|"getTransactions";

export function tonCenter(network:string){
  const test=network==="-3";
  const host=test?"testnet.toncenter.com":"toncenter.com";
  const apiKey=env(test?"VETO_TELEGRAM_TON_TESTNET_KEY":"VETO_TELEGRAM_TON_MAINNET_KEY");
  async function read(method:Method,address:Address,args:Record<string,unknown>={}){
    const response=await fetch(`https://${host}/api/v2/jsonRPC`,{
      method:"POST",redirect:"error",signal:AbortSignal.timeout(4500),
      headers:{"Content-Type":"application/json",...(apiKey?{"X-API-Key":apiKey}:{})},
      body:JSON.stringify({jsonrpc:"2.0",id:"1",method,params:{address:address.toRawString(),...args}}),
    });
    if(!response.ok||!response.body)throw new Error("TON_PROVIDER_UNAVAILABLE");
    const reader=response.body.getReader();
    const decoder=new TextDecoder();
    let bytes=0,body="";
    try{
      for(;;){
        const {done,value}=await reader.read();
        if(done)break;
        bytes+=value.byteLength;
        if(bytes>524_288)throw new Error("TON_PROVIDER_RESPONSE_LIMIT");
        body+=decoder.decode(value,{stream:true});
      }
    }finally{await reader.cancel().catch(()=>{});}
    const payload=object(JSON.parse(body+decoder.decode()));
    if(payload["ok"]!==true)throw new Error("TON_PROVIDER_UNAVAILABLE");
    return payload["result"];
  }
  return {
    async account(address:Address){
      const row=object(await read("getAddressInformation",address));
      const state=row["state"];
      const raw=row["balance"];
      const balance=typeof raw==="number"&&Number.isSafeInteger(raw)?String(raw):raw;
      if((state!=="active"&&state!=="uninitialized"&&state!=="frozen")||
        typeof balance!=="string"||!/^\d{1,40}$/.test(balance))throw new Error("TON_ACCOUNT_INVALID");
      return {state,balance};
    },
    async publicKey(address:Address){
      const row=object(await read("runGetMethod",address,{method:"get_public_key",stack:[]}));
      const stack=row["stack"];
      const value=Array.isArray(stack)&&stack.length===1?stack[0]:null;
      if(row["exit_code"]!==0||!Array.isArray(value)||value[0]!=="num"||
        typeof value[1]!=="string"||!/^0x[0-9a-f]{1,64}$/i.test(value[1]))return null;
      return Buffer.from(value[1].slice(2).padStart(64,"0"),"hex");
    },
    async recentTransactions(address:Address){
      const rows=await read("getTransactions",address,{limit:6});
      if(!Array.isArray(rows)||rows.length>6)throw new Error("TON_TRANSACTIONS_INVALID");
      return rows.flatMap(raw=>{
        const row=object(raw);
        const seconds=row["utime"],hash=object(row["transaction_id"])["hash"];
        if(typeof seconds!=="number"||!Number.isSafeInteger(seconds)||seconds<=0||seconds>4_102_444_800||
          typeof hash!=="string"||! /^[A-Za-z0-9+/]{43}=$/.test(hash))return [];
        return [{at:new Date(seconds*1000).toISOString(),hash:Buffer.from(hash,"base64").toString("hex")}];
      });
    },
  };
}
