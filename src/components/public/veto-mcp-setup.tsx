import {useState} from "react";
import {ArrowUpRight, Check, ClipboardCopy, ExternalLink, KeyRound, LockKeyhole, ShieldCheck} from "lucide-react";

const MCP_ENDPOINT="https://veto-decision-command.vercel.app/mcp";
const PLUGIN_LINK="https://chatgpt.com/plugins/plugins_6accd8b07ef881918fa48749917949ad";
const CHATS_LINK="https://chatgpt.com/plugins";
const actions=[
 {number:"01",title:"Open Plugins",body:"In ChatGPT, open Plugins → Add → Create custom MCP server (the wording may appear as Create MCP App). This option depends on account eligibility.",detail:"You must be signed in to the account where you want to use VETO."},
 {number:"02",title:"Add VETO's endpoint",body:"Paste the exact URL below. The current public server is read-only and does not require a personal exchange API key.",detail:"Do not upload API credentials, wallet seed phrases, trading keys or personal account data."},
 {number:"03",title:"Scan, review and authorize",body:"Choose Scan Tools. Confirm 11 read-only actions, review their descriptions and approve the connection using ChatGPT's own UI.",detail:"The scan verifies the remote tool catalog; it is different from installing our private skills plugin."},
 {number:"04",title:"Test a real tool in chat",body:"Select the authorized custom VETO MCP app in a new chat and ask for source-dated BTC public model evidence. Confirm timestamps and mark any unavailable data as unverified.",detail:"A published model observation is not a live exchange quote or approval to trade."}
] as const;

/** Public onboarding instructions only. This component never registers, authorizes,
 * or downloads a connector and never accesses the user's ChatGPT session. */
export function VetoMcpSetup(){
 const [copied,setCopied]=useState(false);
 async function copyEndpoint(){
  try { await navigator.clipboard.writeText(MCP_ENDPOINT);setCopied(true); }
  catch { setCopied(false); }
 }
 return <section aria-labelledby="veto-mcp-setup" className="mt-12 rounded-2xl border border-[#ff553d]/25 bg-[#101217] p-6 sm:p-8">
  <div className="max-w-3xl">
   <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[.2em] text-[#ff8067]">
    <KeyRound className="h-4 w-4" aria-hidden/> CHATGPT / MCP CONNECT
   </div>
   <h2 id="veto-mcp-setup" className="mt-4 text-2xl font-semibold tracking-[-.05em] sm:text-3xl">
    Bring VETO's read-only tools into ChatGPT.
   </h2>
   <p className="mt-3 text-sm leading-7 text-white/60">
    Our VETO plugin includes MCP configuration. Installing it does not necessarily connect
    the 11 backend MCP tools. ChatGPT must authorize the existing public server separately.
    The connection is made in your account — not from this website.
   </p>
  </div>
  <div className="mt-6 grid gap-3 sm:grid-cols-2">
   {actions.map(action=><div key={action.number} className="rounded-xl border border-white/10 bg-black/20 p-5">
    <div className="flex items-center gap-3"><span className="font-mono text-xs font-bold text-[#ff8067]">{action.number}</span>
     <h3 className="text-base font-semibold text-white">{action.title}</h3>
    </div>
    <p className="mt-3 text-sm leading-6 text-white/65">{action.body}</p>
    <p className="mt-3 text-xs leading-6 text-white/40">{action.detail}</p>
   </div>)}
  </div>
  <div className="mt-5 flex flex-col gap-3 rounded-xl border border-white/10 bg-black/30 p-4 sm:flex-row sm:items-center sm:justify-between">
   <div className="min-w-0">
    <span className="text-[10px] font-bold uppercase tracking-[.12em] text-white/40">SERVER URL · PUBLIC READ-ONLY</span>
    <code className="mt-2 block break-all text-xs text-white/85">{MCP_ENDPOINT}</code>
   </div>
   <button type="button" onClick={copyEndpoint} className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-[#ff553d] px-4 text-xs font-bold text-black hover:bg-[#ff715a]">
    {copied?<Check className="h-4 w-4"/>:<ClipboardCopy className="h-4 w-4"/>}
    {copied?"Copied":"Copy MCP URL"}
   </button>
  </div>
  <div className="mt-4 flex flex-wrap gap-3">
   <a href={CHATS_LINK} target="_blank" rel="noopener noreferrer"
    className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-white/20 px-4 text-xs font-semibold text-white/80 hover:border-white/50">
    Open ChatGPT Plugins <ExternalLink className="h-4 w-4"/></a>
   <a href={PLUGIN_LINK} target="_blank" rel="noopener noreferrer"
    className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-white/20 px-4 text-xs font-semibold text-white/80 hover:border-white/50">
    Open existing skills plugin <ArrowUpRight className="h-4 w-4"/></a>
  </div>
  <div className="mt-6 flex gap-3 rounded-xl border border-[#ff553d]/20 bg-[#ff553d]/[.04] p-4">
   <LockKeyhole className="mt-1 h-4 w-4 shrink-0 text-[#ff8067]"/>
   <p className="text-xs leading-6 text-white/55">
    <strong className="text-white/80">Separate publication paths.</strong> This personal skills-only plugin remains PRIVATE.
    The current plugin cannot be silently converted into an MCP-backed plugin just by changing skills or a manifest.
    To publish VETO as a public skills-only plugin, submit a separate review draft in the OpenAI Platform.
    A combined public MCP+skills submission requires its own initial MCP-backed package and review.
   </p>
  </div>
  <p className="mt-4 flex items-center gap-2 text-xs text-white/40"><ShieldCheck className="h-4 w-4 text-[#ff8067]"/> No connector is installed from this page; you control approvals in ChatGPT.</p>
 </section>;
}
