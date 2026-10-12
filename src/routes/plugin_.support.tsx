import { createFileRoute, Link } from "@tanstack/react-router";
import { PublicNav } from "@/components/public/public-nav";
export const Route=createFileRoute("/plugin_/support")({head:()=>({meta:[{title:"Support — VETO ChatGPT Plugin"}]}),component:Support});
function Support(){return <main className="min-h-screen bg-[#060709] text-white"><PublicNav/><section className="mx-auto max-w-3xl px-5 py-14 sm:px-8">
<p className="text-xs font-bold uppercase tracking-[.2em] text-[#ff725c]">Margaryan Labs / Help</p><h1 className="mt-5 text-5xl font-semibold tracking-[-.07em]">VETO plugin support</h1>
<p className="mt-6 text-sm leading-7 text-white/60">For help installing VETO on mobile or web, report a calculation problem, or ask about privacy, contact <a href="mailto:margaryanlabs@gmail.com" className="text-[#ff725c] underline">margaryanlabs@gmail.com</a>.</p>
<div className="mt-10 space-y-4">
{[
 ["The plugin says Desktop only","Install the latest skills-only private preview (v0.2.0 or later) rather than an older local-MCP package. Mobile availability can depend on your ChatGPT client and permissions."],
 ["Can the plugin place an order?","No. The ChatGPT plugin has no exchange execution or custody permission. Do not share API credentials or seed phrases."],
 ["Why is a VETO market signal unavailable?","Configured asset coverage and historical research are not verified live market data. VETO does not invent a BUY/SELL/WAIT decision during an outage."],
 ["How do I get public directory access?","This plugin remains a private developer preview until separate verification, review, approval and publisher-controlled public launch."],
].map(([q,a])=><article key={q} className="rounded-2xl border border-white/10 bg-white/[.02] p-5"><h2 className="text-base font-semibold">{q}</h2><p className="mt-2 text-sm leading-7 text-white/60">{a}</p></article>)}
</div>
<footer className="mt-12 flex flex-wrap gap-5 border-t border-white/10 pt-6 text-sm"><Link to="/plugin" className="text-[#ff725c]">Back to VETO Plugin</Link><Link to="/plugin/privacy" className="text-white/60">Privacy</Link><Link to="/plugin/terms" className="text-white/60">Terms</Link></footer>
</section></main>}
