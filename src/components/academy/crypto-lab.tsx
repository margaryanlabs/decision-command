import { AcademyBitcoinPractice } from "@/components/academy/academy-five-practice-cards";
import { AcademyLabIntro, AcademyLabMore } from "@/components/academy/academy-lab-guide";
import { useMemo, useState } from "react";
import { Bitcoin, Blocks, Fuel, TriangleAlert } from "lucide-react";
import type { AcademyLanguage } from "@/lib/academy-language";
import { bitcoinUtxoExample, ethereumGasExample, tokenValuationExample, type BitcoinExample, type GasExample, type TokenExample } from "@/domain/education/crypto-math";

type Mode="bitcoin"|"gas"|"supply";
const LABELS={
  ru:{
    eyebrow:"CRYPTO LAB / 004",title:"Механика криптовалют — без реальных денег",
    description:"Три независимых симулятора: Bitcoin UTXO, комиссия Ethereum и условная капитализация токена. Никаких кошельков, транзакций и торговых сигналов.",
    bitcoin:"Bitcoin · UTXO",gas:"Ethereum · Gas",supply:"Tokenomics",
    inputA:"Первый UTXO · sat",inputB:"Второй UTXO · sat",receiver:"Получателю · sat",fee:"Условная комиссия · sat",
    gasUsed:"Использовано gas",baseFeeGwei:"Base fee · gwei",tipGwei:"Priority fee · gwei",
    circulating:"Токенов в обращении",totalSupply:"Полностью разведённое предложение",price:"Условная цена · USD",
    inputs:"Входы",change:"Новый выход сдачи",shortfall:"Недостаточно входов",
    totalEth:"Расчётная комиссия",baseBurnedEth:"Base fee · сожжено",priorityEth:"Priority fee",
    marketCap:"Условная капитализация",illustrativeFdv:"Условная FDV",locked:"Вне обращения",circulatingSharePct:"В обращении",
    caution:"Упрощённые вычисления. UTXO не учитывает dust, weight и реальную ставку комиссии; gas не учитывает L2, blob fees и рыночное исполнение; капитализация НЕ означает доступные для продажи доллары.",
    units:"Только учебная арифметика. Не подключает кошелёк и не отправляет транзакции.",
  },
  en:{
    eyebrow:"CRYPTO LAB / 004",title:"Crypto mechanics — without risking funds",
    description:"Three independent tools: Bitcoin UTXOs, Ethereum gas and illustrative token valuations. No wallets, orders or market signals.",
    bitcoin:"Bitcoin · UTXO",gas:"Ethereum · Gas",supply:"Tokenomics",
    inputA:"UTXO one · sat",inputB:"UTXO two · sat",receiver:"Recipient · sat",fee:"Hypothetical fee · sat",
    gasUsed:"Gas used",baseFeeGwei:"Base fee · gwei",tipGwei:"Priority fee · gwei",
    circulating:"Circulating supply",totalSupply:"Assumed fully diluted supply",price:"Hypothetical price · USD",
    inputs:"Selected inputs",change:"New change output",shortfall:"Inputs insufficient",
    totalEth:"Model gas cost",baseBurnedEth:"Base fee burned",priorityEth:"Priority fee",
    marketCap:"Illustrative market cap",illustrativeFdv:"Illustrative FDV",locked:"Not circulating",circulatingSharePct:"Circulating share",
    caution:"Simplified math. UTXO model omits dust, weight and current fees; gas omits L2, blob fees and actual execution; market cap does NOT represent spendable liquidity.",
    units:"Educational arithmetic only. Does not connect wallets or broadcast transactions.",
  },
  hy:{
    eyebrow:"CRYPTO LAB / 004",title:"Կրիպտոմեխանիկա՝ առանց իրական միջոցներ վտանգելու",
    description:"Երեք անկախ ուսումնական հաշվարկ՝ Bitcoin UTXO, Ethereum gas և թոքենի պայմանական կապիտալիզացիա։ Առանց դրամապանակի կամ գործարքի։",
    bitcoin:"Bitcoin · UTXO",gas:"Ethereum · Gas",supply:"Tokenomics",
    inputA:"Առաջին UTXO · sat",inputB:"Երկրորդ UTXO · sat",receiver:"Ստացողին · sat",fee:"Պայմանական վճար · sat",
    gasUsed:"Օգտագործված gas",baseFeeGwei:"Base fee · gwei",tipGwei:"Priority fee · gwei",
    circulating:"Շրջանառվող քանակ",totalSupply:"Պայմանական ամբողջական քանակ",price:"Պայմանական գին · USD",
    inputs:"Մուտքեր",change:"Նոր մնացորդային ելք",shortfall:"Մուտքերը բավարար չեն",
    totalEth:"Հաշվարկային վճար",baseBurnedEth:"Այրված base fee",priorityEth:"Priority fee",
    marketCap:"Պայմանական կապիտալիզացիա",illustrativeFdv:"Պայմանական FDV",locked:"Շրջանառությունից դուրս",circulatingSharePct:"Շրջանառվող մասը",
    caution:"Պարզեցված հաշվարկներ։ UTXO-ն չի ներառում իրական վճարներն ու dust-ը, gas-ը չի հաշվի առնում L2-ը, իսկ կապիտալիզացիան հասանելի իրացվելիություն չէ։",
    units:"Միայն ուսումնական մաթեմատիկա։ Գործարքներ չեն ուղարկվում։",
  },
} satisfies Record<AcademyLanguage,Record<string,string>>;

function Field({label,value,onChange,max=100_000_000_000,step=1}:{label:string;value:number;onChange:(x:number)=>void;max?:number;step?:number}){
  return <label className="flex min-w-0 flex-col gap-3 rounded-xl border border-white/10 bg-[#0e1012] p-3">
    <span className="min-h-9 break-words text-xs leading-5 text-white/60">{label}</span>
    <input aria-label={label} type="number" inputMode="decimal" min={0} max={max} step={step} value={value}
      onChange={e=>{const next=Number(e.target.value);if(Number.isFinite(next))onChange(Math.max(0,Math.min(max,next)));}}
      className="min-w-0 w-full bg-transparent font-mono text-lg font-semibold text-white outline-none focus:text-[#a95270]"/>
  </label>;
}
function Metric({label,value,warning}:{label:string;value:string;warning?:boolean}){
  return <div className="min-w-0 rounded-xl border border-white/10 bg-white/[.02] p-4">
    <div className="text-xs text-white/50">{label}</div>
    <div className={`mt-2 break-all font-mono text-xl font-bold min-[400px]:text-2xl ${warning?"text-[#d58fa5]":"text-white"}`}>{value}</div>
  </div>;
}
const n=(v:number,d=2)=>new Intl.NumberFormat("en-US",{maximumFractionDigits:d}).format(v);
export function AcademyCryptoLab({language}:{language:AcademyLanguage}){
  const t=LABELS[language];
  const [mode,setMode]=useState<Mode>("bitcoin");
  const [btc,setBtc]=useState<BitcoinExample>({inputA:70000,inputB:50000,receiver:90000,fee:2000});
  const [gas,setGas]=useState<GasExample>({gasUsed:45000,baseFeeGwei:20,tipGwei:5});
  const [token,setToken]=useState<TokenExample>({circulating:1000000,totalSupply:5000000,price:2});
  const b=useMemo(()=>bitcoinUtxoExample(btc),[btc]);
  const g=useMemo(()=>ethereumGasExample(gas),[gas]);
  const x=useMemo(()=>tokenValuationExample(token),[token]);
  const btcField=(key:keyof BitcoinExample,label:string)=><Field label={label} value={btc[key]} onChange={val=>setBtc(prev=>({...prev,[key]:val}))}/>;
  const gasField=(key:keyof GasExample,label:string)=><Field label={label} value={gas[key]} step={key==="gasUsed"?1000:0.5} onChange={val=>setGas(prev=>({...prev,[key]:val}))}/>;
  const tokenField=(key:keyof TokenExample,label:string)=><Field label={label} value={token[key]} step={key==="price"?0.05:1000} onChange={val=>setToken(prev=>({...prev,[key]:val}))}/>;
  return <section id="crypto-lab" className="mt-16 min-w-0 scroll-mt-32 border-t border-white/10 pt-14">
    <div className="flex items-center gap-2 text-[10px] font-bold tracking-[.15em] text-[#a95270]"><Blocks className="size-4"/>{t.eyebrow}</div>
    <h2 className="mt-4 max-w-4xl break-words text-3xl font-bold tracking-[-.045em] sm:text-5xl">{t.title}</h2>
    <AcademyLabIntro lab="crypto" language={language} details={t.description}/>
    <div role="group" aria-label="Crypto education tools" className="mt-8 grid grid-cols-1 gap-2 min-[380px]:grid-cols-3">
      {(["bitcoin","gas","supply"] as const).map(id=><button key={id} type="button" aria-pressed={mode===id} onClick={()=>setMode(id)}
        className={`flex min-h-12 min-w-0 items-center justify-center gap-2 break-words rounded-xl border px-2 py-3 text-center text-xs font-semibold transition ${mode===id?"border-[#a95270]/60 bg-[#a95270]/[.12] text-white":"border-white/10 text-white/60 hover:bg-white/5"}`}>
        {id==="bitcoin"?<Bitcoin className="size-4 shrink-0"/>:id==="gas"?<Fuel className="size-4 shrink-0"/>:<Blocks className="size-4 shrink-0"/>}{t[id]}
      </button>)}
    </div>
    <div className="mt-4 grid min-w-0 gap-4 rounded-2xl border border-white/10 bg-white/[.025] p-3 min-[380px]:p-5 sm:p-7 lg:grid-cols-[minmax(0,1fr)_minmax(0,.9fr)]">
      <div className="grid min-w-0 grid-cols-1 content-start gap-3 min-[420px]:grid-cols-2">
        {mode==="bitcoin"&&<>{btcField("inputA",t.inputA)}{btcField("inputB",t.inputB)}{btcField("receiver",t.receiver)}{btcField("fee",t.fee)}</>}
        {mode==="gas"&&<>{gasField("gasUsed",t.gasUsed)}{gasField("baseFeeGwei",t.baseFeeGwei)}{gasField("tipGwei",t.tipGwei)}</>}
        {mode==="supply"&&<>{tokenField("circulating",t.circulating)}{tokenField("totalSupply",t.totalSupply)}{tokenField("price",t.price)}</>}
      </div>
      <div className="grid min-w-0 grid-cols-1 content-start gap-3 min-[400px]:grid-cols-2">
        {mode==="bitcoin"&&<><Metric label={t.inputs} value={n(b.inputTotal,0)+" sat"}/><Metric label={b.valid?t.change:t.shortfall} value={n(b.valid?(b.change??0):b.shortfall,0)+" sat"} warning={!b.valid}/></>}
        {mode==="gas"&&<><Metric label={t.totalEth} value={n(g.totalEth,9)+" ETH"}/><Metric label={t.baseBurnedEth} value={n(g.baseBurnedEth,9)+" ETH"}/><Metric label={t.priorityEth} value={n(g.priorityEth,9)+" ETH"}/></>}
        {mode==="supply"&&<><Metric label={t.marketCap} value={"$"+n(x.marketCap,2)}/><Metric label={t.illustrativeFdv} value={"$"+n(x.illustrativeFdv,2)}/><Metric label={t.locked} value={n(x.locked,0)}/><Metric label={t.circulatingSharePct} value={n(x.circulatingSharePct,1)+"%"}/></>}
      </div>
    </div>
    {mode==="bitcoin"&&<AcademyBitcoinPractice key={`${b.inputTotal}:${b.receiver}:${b.fee}:${b.valid}`}
      language={language} inputs={b.inputTotal} recipient={b.receiver} fee={b.fee}
      onExample={()=>setBtc(previous=>({...previous,receiver:130000}))}
      onReset={()=>setBtc(previous=>({...previous,receiver:90000}))}/>}
    <div className="mt-5 flex items-start gap-3 rounded-xl border border-white/10 bg-white/[.02] p-4">
      <TriangleAlert className="mt-1 size-4 shrink-0 text-[#a95270]"/>
      <div className="text-xs leading-6 text-white/55"><div className="font-semibold text-white/70">{t.units}</div><AcademyLabMore language={language} text={t.caution}/></div>
    </div>
  </section>;
}
