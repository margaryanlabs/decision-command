import {useEffect,useRef,useState} from "react";
import {Copy, ShieldCheck, Wallet} from "lucide-react";
import type {TonConnectUI} from "@tonconnect/ui";
import {api,errorCopy,words,type Lang} from "./client";

type Wallet={address:string;network:string;balance:string|null;history:{at:string;hash:string}[]|null};
function tonAmount(n:string){
  const x=BigInt(n);
  return (x/1_000_000_000n).toString()+"."+(x%1_000_000_000n).toString().padStart(9,"0").slice(0,4);
}
export function WalletPanel({lang}:{lang:Lang}){
  const ref=useRef<TonConnectUI|null>(null);
  const [wallet,setWallet]=useState<Wallet|null>(null),[error,setError]=useState(""),[busy,setBusy]=useState(false),[copied,setCopied]=useState(false);
  useEffect(()=>{
    let current=true,unsubscribe=()=>{};
    void api<{wallet:Wallet|null}>("ton-wallet").then(a=>{if(current)setWallet(a.wallet);}).catch(e=>{if(current)setError(errorCopy(lang,e));});
    void import("@tonconnect/ui").then(({TonConnectUI})=>{
      if(!current)return;
      ref.current??=new TonConnectUI({manifestUrl:window.location.origin+"/tonconnect-manifest.json",
        actionsConfiguration:{twaReturnUrl:"https://t.me/vetointelligence_bot?startapp=wallet"}});
      unsubscribe=ref.current.onStatusChange(w=>{
        if(!w||!current)return;
        const item=w.connectItems?.tonProof;
        if(!item || !("proof" in item))return;
        setBusy(true);
        void api("ton-verify",{wallet:{...w.account,proof:item.proof}})
          .then(()=>api<{wallet:Wallet|null}>("ton-wallet"))
          .then(a=>{if(current)setWallet(a.wallet);})
          .catch(e=>{if(current)setError(errorCopy(lang,e));})
          .finally(()=>{if(current)setBusy(false);});
      },e=>{if(current)setError(errorCopy(lang,e));});
    }).catch(e=>{if(current)setError(errorCopy(lang,e));});
    return ()=>{current=false;unsubscribe();};
  },[lang]);
  async function connect(){
    setBusy(true);setError("");
    try{
      const sdk=ref.current;
      if(!sdk)throw new Error("SDK_LOADING");
      if(sdk.connected)await sdk.disconnect();
      const {nonce}=await api<{nonce:string}>("ton-nonce");
      sdk.setConnectRequestParameters({state:"ready",value:{tonProof:nonce}});
      await sdk.openModal();
    }catch(e){setError(errorCopy(lang,e));}
    finally{setBusy(false);}
  }
  return <section className="tg-panel">
    <div className="tg-heading"><h2>TON Connect</h2><span className="tg-status"><ShieldCheck size={13}/>{words(lang,"Read-only","Просмотр")}</span></div>
    {wallet?<><strong className="tg-value">{wallet.balance===null?"—":tonAmount(wallet.balance)+" TON"}</strong>
      <p>{wallet.network==="-3"?"Testnet":"Mainnet"}</p><code className="tg-code">{wallet.address}</code>
      <button className="tg-control" onClick={()=>{void navigator.clipboard.writeText(wallet.address).then(()=>setCopied(true)).catch(e=>setError(errorCopy(lang,e)));}}>
        <Copy size={15}/>{copied?words(lang,"Copied","Скопировано"):words(lang,"Copy address","Копировать адрес")}</button>
      <h3>{words(lang,"Recent activity","Последние операции")}</h3>
      {wallet.history?.length?wallet.history.map(tx=><div className="tg-row" key={tx.hash}><span>{tx.hash.slice(0,12)}…</span><time>{new Date(tx.at).toLocaleString(lang)}</time></div>):
        <p>{words(lang,"No confirmed transactions to display","Нет подтверждённых операций для показа")}</p>}
      <button className="tg-control" disabled={busy} onClick={()=>void (async()=>{
        setBusy(true);setError("");
        try{await api("ton-disconnect");setWallet(null);if(ref.current?.connected)await ref.current.disconnect();}
        catch(e){setError(errorCopy(lang,e));}finally{setBusy(false);}
      })()}>{words(lang,"Disconnect wallet","Отключить кошелёк")}</button>
      </>:<><span className="tg-tile-icon"><Wallet size={18}/></span><p>{words(lang,"Verify ownership and view your TON balance.","Подтвердите владение адресом и просматривайте баланс TON.")}</p>
      <button className="tg-primary" disabled={busy} onClick={()=>void connect()}>{words(lang,"Connect wallet","Подключить кошелёк")}</button></>}
    {error&&<p role="alert">{error}</p>}
  </section>;
}
