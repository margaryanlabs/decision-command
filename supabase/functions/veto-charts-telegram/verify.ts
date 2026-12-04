/** Telegram Mini App HMAC validator; deterministic and testable in Node/Deno. */
const enc=new TextEncoder();
type TgIdentity={id:number;first_name?:string;username?:string};
const encodeHex=(v:ArrayBuffer|Uint8Array):string=>
  [...new Uint8Array(v)].map(b=>b.toString(16).padStart(2,"0")).join("");
export async function sha256(value:string):Promise<string>{
  return encodeHex(await crypto.subtle.digest("SHA-256",enc.encode(value)));
}
async function hmac(key:Uint8Array<ArrayBuffer>,data:string):Promise<Uint8Array<ArrayBuffer>>{
  const cryptoKey=await crypto.subtle.importKey("raw",key,{name:"HMAC",hash:"SHA-256"},false,["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC",cryptoKey,enc.encode(data)));
}
function equalHex(a:string,b:string):boolean {
  if(a.length!==b.length || !/^[a-f0-9]{64}$/.test(a)||!/^[a-f0-9]{64}$/.test(b))
    return false;
  let difference=0;
  for(let i=0;i<64;i++)difference|=a.charCodeAt(i)^b.charCodeAt(i);
  return difference===0;
}
export async function verifyTelegram(raw:string,botToken:string):Promise<TgIdentity|null>{
  if(typeof raw!=="string"||raw.length<24||raw.length>4096)return null;
  const params=new URLSearchParams(raw),values=[...params.entries()];
  if(values.length<3||values.length>60||
     new Set(values.map(([name])=>name)).size!==values.length)return null;
  const hash=params.get("hash")??"";
  const authDate=Number(params.get("auth_date"));
  const now=Math.floor(Date.now()/1000);
  if(!Number.isSafeInteger(authDate)||authDate<=0||authDate>now+30||now-authDate>300)
    return null;
  const check=values.filter(([key])=>key!=="hash")
    .sort(([a],[b])=>a<b?-1:a>b?1:0)
    .map(([k,v])=>k+"="+v).join("\n");
  const secret=await hmac(enc.encode("WebAppData"),botToken);
  const computed=encodeHex(await hmac(secret,check));
  if(!equalHex(hash,computed))return null;
  try{
    const user=JSON.parse(params.get("user")??"null") as TgIdentity;
    if(!user||!Number.isSafeInteger(user.id)||user.id<=0||user.id>Number.MAX_SAFE_INTEGER)
      return null;
    if(user.first_name!=null&&typeof user.first_name!=="string")return null;
    if(user.username!=null&&typeof user.username!=="string")return null;
    return {id:user.id,first_name:(user.first_name??"").slice(0,128),
      ...(user.username ? {username:user.username.slice(0,64)} : {})};
  }catch{return null;}
}
