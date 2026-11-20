import {useEffect,useState} from "react";
import {api,errorCopy} from "./client";

type Post={id:string;state:string;title:string;body:string;category:string;sources:string[];observed_at:string;scheduled_at:string|null;telegram_message_id:number|null};
type Overview={posts:Post[];jobs:{kind:string;state:string;result_code:string}[];channels:{chat_id:number;username:string|null;title:string;can_post:boolean}[];
  status:{identity:string;webhookMatches:boolean;pending:number;test:boolean}|null;channelEnabled:boolean;channelId:string|null;starsBalance:number|null;verifiedWallets:number;categories:string[]};
const blank=()=>({id:"",category:"market-briefing",title:"",body:"",sources:"",observedAt:new Date().toISOString()});
export function Editor(){
  const [data,setData]=useState<Overview|null>(null),[draft,setDraft]=useState(blank),[error,setError]=useState(""),
    [schedule,setSchedule]=useState(""),[preview,setPreview]=useState(false),[busy,setBusy]=useState(false);
  async function work(action:string,input:object={}){
    setBusy(true);setError("");
    try{
      if(action!=="admin-list")await api(action,input,true);
      setData(await api<Overview>("admin-list",{},true));return true;
    }catch(e){setError(errorCopy("en",e));return false;}
    finally{setBusy(false);}
  }
  useEffect(()=>{void work("admin-list");},[]);
  return <main className="tg-shell" data-theme="dark">
    <header className="tg-brand"><img src="/veto-mark.svg" alt="" width="30" height="30"/>VETO · Editorial</header>
    {error&&<p role="alert">{error}</p>}
    {!data?<button className="tg-control" onClick={()=>void work("admin-list")} disabled={busy}>Refresh</button>:<>
      <div className="tg-grid">
        <section className="tg-panel"><h2>Bot and integrations</h2>
          <dl className="tg-dl"><dt>Bot</dt><dd>{data.status?.identity??"Unverified"}</dd>
          <dt>Webhook</dt><dd>{data.status?.webhookMatches?"Connected":"Unverified"}</dd>
          <dt>Publishing</dt><dd>{data.channelEnabled?"Enabled":"Paused"}</dd>
          <dt>Selected channel</dt><dd>{data.channelId??"Unselected"}</dd>
          <dt>Stars balance</dt><dd>{data.starsBalance??"—"}</dd>
          <dt>Verified wallets</dt><dd>{data.verifiedWallets}</dd></dl>
          {data.channels.map(c=><p key={c.chat_id}>{c.title} · {c.username?"@"+c.username:c.chat_id} · {c.can_post?"Can publish":"No publishing access"}</p>)}
        </section>
        <section className="tg-panel"><h2>Delivery log</h2>
          {data.jobs.length?data.jobs.slice(0,8).map((j,i)=><div className="tg-row" key={i}><span>{j.kind} · {j.state}</span><span>{j.result_code??"Pending"}</span></div>):<p>No deliveries yet.</p>}
        </section>
      </div>
      <section className="tg-panel">
        <div className="tg-heading"><h2>{draft.id?"Edit draft":"Create draft"}</h2>
          <button className="tg-control" disabled={busy} onClick={()=>void work("admin-market-draft")}>Draft TON briefing</button></div>
        <form className="tg-form" onSubmit={e=>{e.preventDefault();void work("admin-save",{...draft,sources:draft.sources.split(/\s+/).filter(Boolean)})
          .then(ok=>{if(ok)setDraft(blank());});}}>
          <label>Category<select value={draft.category} onChange={e=>setDraft({...draft,category:e.target.value})}>{data.categories.map(c=><option key={c}>{c}</option>)}</select></label>
          <label>Headline<input required maxLength={140} value={draft.title} onChange={e=>setDraft({...draft,title:e.target.value})}/></label>
          <label>Article<textarea required maxLength={2600} rows={6} value={draft.body} onChange={e=>setDraft({...draft,body:e.target.value})}/></label>
          <label>Public sources<textarea required rows={2} value={draft.sources} onChange={e=>setDraft({...draft,sources:e.target.value})}/></label>
          <label>Observation time (UTC)<input required value={draft.observedAt} onChange={e=>setDraft({...draft,observedAt:e.target.value})}/></label>
          <div className="tg-actions"><button type="button" className="tg-control" onClick={()=>setPreview(!preview)}>{preview?"Hide preview":"Preview"}</button>
            <button className="tg-primary" disabled={busy}>Save draft</button></div>
        </form>
        {preview&&<article className="tg-preview"><h3>{draft.title}</h3><p>{draft.body}</p><small>{draft.sources}</small></article>}
      </section>
      <section className="tg-panel">
        <h2>Editorial queue</h2>
        <label className="tg-form">Publish time (local)<input type="datetime-local" value={schedule} onChange={e=>setSchedule(e.target.value)}/></label>
        {data.posts.map(post=><article className="tg-post" key={post.id}>
          <h3>{post.title}</h3><p>{post.state} · {post.category}{post.telegram_message_id?" · Telegram #"+post.telegram_message_id:""}</p>
          <details><summary>Preview</summary><p>{post.body}</p><small>{post.sources.join(" · ")}</small></details>
          <div className="tg-actions">
            {post.state==="draft"&&<button className="tg-control" onClick={()=>setDraft({id:post.id,title:post.title,body:post.body,category:post.category,sources:post.sources.join("\n"),observedAt:post.observed_at})}>Edit</button>}
            {post.state==="draft"&&<button className="tg-control" disabled={busy} onClick={()=>void work("admin-approve",{id:post.id})}>Approve</button>}
            {["approved","scheduled"].includes(post.state)&&data.channelEnabled&&<button className="tg-control" disabled={busy||!schedule}
              onClick={()=>void work("admin-schedule",{id:post.id,scheduledAt:new Date(schedule).toISOString()})}>Schedule</button>}
            {["draft","approved","scheduled"].includes(post.state)&&<button className="tg-control" disabled={busy} onClick={()=>void work("admin-reject",{id:post.id})}>Reject</button>}
            {["draft","approved","rejected","published","failed","uncertain"].includes(post.state)&&<button className="tg-control" disabled={busy} onClick={()=>void work("admin-archive",{id:post.id})}>Archive</button>}
          </div>
        </article>)}
      </section>
    </>}
  </main>;
}
