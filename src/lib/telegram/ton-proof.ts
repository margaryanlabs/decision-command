import {createHash} from "node:crypto";
import {Address, Cell, WalletContractV4, WalletContractV5R1, contractAddress, loadStateInit} from "@ton/ton";
import {signVerify} from "@ton/crypto";
import {object, text, TOKEN} from "./protocol.ts";

const hash=(buf:Buffer)=>createHash("sha256").update(buf).digest();
const zero=Buffer.alloc(32);
const v4Code=WalletContractV4.create({workchain:0,publicKey:zero}).init.code;
const v5Code=WalletContractV5R1.create({publicKey:zero}).init.code;
export function readTonProof(raw:unknown,domain:string,now=Date.now()){
  const body=object(raw),p=object(body["proof"]),d=object(p["domain"]);
  const network=body["chain"],nonce=text(p["payload"],80);
  const timestamp=p["timestamp"],sig=text(p["signature"],100),state=text(body["walletStateInit"],16001);
  if((network!=="-239"&&network!=="-3")||!TOKEN.test(nonce)||d["value"]!==domain||
    d["lengthBytes"]!==Buffer.byteLength(domain)||typeof timestamp!=="number"||!Number.isSafeInteger(timestamp)||
    timestamp*1000>now+30_000||timestamp*1000<now-300_000||
    !/^[A-Za-z0-9+/]{86}==$/.test(sig)||!state||state.length>16000)return null;
  try {
    const address=Address.parseRaw(text(body["address"],100));
    if(address.workChain!==0)return null;
    const root=Cell.fromBase64(state);
    const slice=root.beginParse();
    const init=loadStateInit(slice);
    slice.endParse();
    if(!init.code||!init.data||!contractAddress(address.workChain,init).equals(address))return null;
    let initialKey:Buffer|null=null;
    const data=init.data.beginParse();
    if(init.code.equals(v4Code)){
      data.skip(64);
      initialKey=data.loadBuffer(32);
    }
    if(init.code.equals(v5Code)){
      data.skip(65);
      initialKey=data.loadBuffer(32);
    }
    const wc=Buffer.alloc(4),length=Buffer.alloc(4),time=Buffer.alloc(8);
    wc.writeInt32BE(address.workChain);
    length.writeUInt32LE(Buffer.byteLength(domain));
    time.writeBigUInt64LE(BigInt(timestamp));
    const payload=Buffer.concat([Buffer.from("ton-proof-item-v2/"),wc,address.hash,length,Buffer.from(domain),time,Buffer.from(nonce)]);
    const signature=Buffer.from(sig,"base64");
    const digest=hash(Buffer.concat([Buffer.from([255,255]),Buffer.from("ton-connect"),hash(payload)]));
    const publicKey=text(body["publicKey"],65);
    if(publicKey&&!/^[a-f0-9]{64}$/i.test(publicKey))return null;
    return {address,network,nonce,initialKey,signature,digest,
      advertisedKey:publicKey?Buffer.from(publicKey,"hex"):null};
  }catch{return null;}
}
export function verifyTonSignature(proof:NonNullable<ReturnType<typeof readTonProof>>,key:Buffer){
  return key.length===32&&(!proof.advertisedKey||proof.advertisedKey.equals(key))&&signVerify(proof.digest,proof.signature,key);
}
