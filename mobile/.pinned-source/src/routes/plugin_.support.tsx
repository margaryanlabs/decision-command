import { createFileRoute, Link } from "@tanstack/react-router";
import { PublicNav } from "@/components/public/public-nav";
export const Route=createFileRoute("/plugin_/support")({head:()=>({meta:[{title:"Support — VETO ChatGPT Plugin"}]}),component:Support});
function Support(){return <main className="min-h-screen bg-[#060709] text-white"><PublicNav/><section className="mx-auto max-w-3xl px-5 py-14 sm:px-8">
<p className="text-xs font-bold uppercase tracking-[.2em] text-[#ff725c]">Margaryan Labs / Help</p><h1 className="mt-5 text-5xl font-semibold tracking-[-.07em]">VETO plugin support</h1>
<p className="mt-6 text-sm leading-7 text-white/60">For help installing VETO on mobile or web, report a calculation problem, or ask about privacy, contact <a href="mailto:margaryanlabs@gmail.com" className="text-[#ff725c] underline">margaryanlabs@gmail.com</a>.</p>
<div className="mt-10 space-y-4">
{[
 ["Why do I not see the 11 VETO MCP tools?","Our private VETO plugin declares an MCP server, but that alone does not prove remote tool access. If tools are not connected, separately add and approve https://veto-decision-command.vercel.app/mcp in ChatGPT Plugins → Add → Create custom MCP server, where available. On /plugin, Run live diagnostics checks the backend only, not your ChatGPT connection."],
 ["Can the plugin place an order?","No. The ChatGPT plugin has no exchange execution or custody permission. Do not share API credentials or seed phrases."],
 ["Why is a VETO market signal unavailable?","Configured asset coverage and historical research are not verified live market data. VETO does not invent a BUY/SELL/WAIT decision during an outage."],
 ["How do I get public directory access?","This plugin is PRIVATE. Submit a skills-only draft through the OpenAI Platform under your actual verified individual or business identity, complete five positive and three negative review cases, then obtain approval and manually publish. Adding an MCP server to an already-existing skills-only plugin is not supported: an initial MCP-backed submission is separate."],
].map(([q,a])=><article key={q} className="rounded-2xl border border-white/10 bg-white/[.02] p-5"><h2 className="text-base font-semibold">{q}</h2><p className="mt-2 text-sm leading-7 text-white/60">{a}</p></article>)}
</div>
<footer className="mt-12 flex flex-wrap gap-5 border-t border-white/10 pt-6 text-sm"><Link to="/plugin" className="text-[#ff725c]">Back to VETO Plugin</Link><Link to="/plugin/privacy" className="text-white/60">Privacy</Link><Link to="/plugin/terms" className="text-white/60">Terms</Link></footer>
</section></main>}
