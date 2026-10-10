import {useMemo} from "react";
import {Activity,ChartNoAxesCombined,ShieldAlert,TrendingDown} from "lucide-react";
import {Area,AreaChart,CartesianGrid,Line,LineChart,ReferenceLine,ResponsiveContainer,Tooltip,XAxis,YAxis} from "recharts";
import type {AcademyLanguage} from "@/lib/academy-language";
import {replayPerformanceSeries,type ReplaySession} from "@/domain/education/paper-replay";

const C={
  ru:{
    tag:"VETO / PERFORMANCE ANALYSIS",title:"КАПИТАЛ ПОД МИКРОСКОПОМ.",
    summary:"Сравниваем виртуальные сделки с пассивным удержанием актива, а просадку — с худшими периодами собственной истории.",
    equity:"КРИВАЯ ВИРТУАЛЬНОГО КАПИТАЛА",equitySub:"Чистый результат выбранной модели с комиссиями и условным проскальзыванием против простого Buy & Hold без расходов.",
    underwater:"КАРТА ПРОСАДОК",underwaterSub:"Насколько виртуальный капитал находится ниже своего исторического максимума на каждом раскрытом шаге.",
    account:"Эксперимент",market:"Buy & Hold / без расходов",pct:"Доходность",risks:"Только раскрытые свечи. Исполнение по следующему закрытию условно и не гарантируется на реальном рынке. Для настоящего paper trading нужны bid/ask, задержки и непрерывный серверный журнал.",
  },
  en:{
    tag:"VETO / PERFORMANCE ANALYSIS",title:"CAPITAL UNDER THE MICROSCOPE.",
    summary:"Contrast cost-accounted virtual execution against passively holding the underlying, then inspect its drawdown path.",
    equity:"VIRTUAL EQUITY CURVE",equitySub:"Model's virtual P&L after fees and adverse slippage, versus gross buy and hold without costs.",
    underwater:"DRAWDOWN MAP",underwaterSub:"Distance from each portfolio's own historical peak during the revealed simulation.",
    account:"Experiment",market:"Buy & Hold / gross",pct:"Return",risks:"Revealed candles only. Filling at a future candle close is hypothetical and may not be executable. Forward paper trading requires real quotes, latency models and a durable server-side event log.",
  },
  hy:{
    tag:"VETO / PERFORMANCE ANALYSIS",title:"ԿԱՊԻՏԱԼԸ ԽՈՇՈՐԱՑՈՒՅՑԻ ՏԱԿ։",
    summary:"Համեմատում ենք վիրտուալ գործարքները ակտիվի պասիվ պահման հետ և դիտարկում անկումները։",
    equity:"ՎԻՐՏՈՒԱԼ ԿԱՊԻՏԱԼԻ ԿՈՐ",equitySub:"Պայմանական գործարքների արդյունքը ծախսերից հետո՝ համեմատված առանց ծախսերի Buy & Hold-ի հետ։",
    underwater:"ԱՆԿՄԱՆ ՔԱՐՏԵԶ",underwaterSub:"Յուրաքանչյուր բացված քայլում սեփական պատմական առավելագույնից շեղումը։",
    account:"Փորձարկում",market:"Buy & Hold / առանց ծախսերի",pct:"Եկամտաբերություն",risks:"Միայն բացված պատմական մոմեր։ Հաջորդ փակման գնով պայմանական կատարումը չի երաշխավորվում իրական շուկայում։",
  },
} satisfies Record<AcademyLanguage,Record<string,string>>;
const style={contentStyle:{backgroundColor:"#0c1118",border:"1px solid #323a45",borderRadius:12,fontSize:11,color:"#fff"},labelStyle:{color:"#b0b6c2"}};
const red="#ff6958",slate="#94a1b5";
export function PaperLabAnalytics({session,language}:{session:ReplaySession;language:AcademyLanguage}){
  const t=C[language];
  const series=useMemo(()=>replayPerformanceSeries(session),[session]);
  return <section id="paper-lab-analytics" className="min-w-0 rounded-2xl border border-white/10 bg-[#0a0e14]">
    <header className="border-b border-white/10 p-5 sm:p-7">
      <div className="flex items-center gap-2 text-[10px] font-extrabold tracking-[.15em] text-[#ff8674]"><Activity className="size-4"/>{t.tag}</div>
      <h2 className="mt-3 text-[clamp(1.25rem,3vw,2.4rem)] font-black leading-[1.04] tracking-[-.052em]">{t.title}</h2>
      <p className="mt-3 max-w-3xl text-xs leading-6 text-white/45">{t.summary}</p>
    </header>
    <div className="grid gap-4 p-3 sm:p-5 2xl:grid-cols-2">
      <article className="min-w-0 rounded-xl border border-white/10 bg-[#0e1219]">
        <div className="px-4 pb-2 pt-5 sm:px-5"><h3 className="flex items-center gap-2 text-[11px] font-black tracking-[.09em]"><ChartNoAxesCombined className="size-4 text-[#ff8674]"/>{t.equity}</h3><p className="mt-2 text-[11px] leading-5 text-white/40">{t.equitySub}</p></div>
        <div className="h-[220px] w-full px-1 pb-3 pt-3 sm:h-[290px] sm:px-3">
          <ResponsiveContainer height="100%" width="100%">
            <LineChart data={series} margin={{top:10,right:10,bottom:0,left:1}}>
              <CartesianGrid vertical={false} stroke="#fff" strokeOpacity={.07} strokeDasharray="3 7"/>
              <XAxis dataKey="step" type="number" domain={["dataMin","dataMax"]} tick={{fontSize:10,fill:"#8793a2"}} tickLine={false} axisLine={false}/>
              <YAxis tickFormatter={v=>v+"%"} width={49} tick={{fontSize:10,fill:"#8793a2"}} tickLine={false} axisLine={false}/>
              <Tooltip {...style} labelFormatter={v=>`#${v}`} formatter={(value,name)=>[Number(value).toFixed(2)+"%",name==="netReturnPct"?t.account:t.market]}/>
              <ReferenceLine y={0} stroke="#fff" strokeOpacity={.2} strokeDasharray="4 5"/>
              <Line type="monotone" dataKey="grossBenchmarkPct" stroke={slate} strokeWidth={1.6} strokeDasharray="5 4" dot={false} isAnimationActive={false}/>
              <Line type="monotone" dataKey="netReturnPct" stroke={red} strokeWidth={2.8} dot={false} activeDot={{r:4}} isAnimationActive={false}/>
            </LineChart>
          </ResponsiveContainer>
        </div>
        <div className="flex flex-wrap gap-4 border-t border-white/10 px-4 py-3 text-[10px] text-white/45"><span className="flex items-center gap-2"><b className="inline-block h-1 w-4" style={{backgroundColor:red}}/>{t.account}</span><span className="flex items-center gap-2"><b className="inline-block h-1 w-4" style={{backgroundColor:slate}}/>{t.market}</span></div>
      </article>
      <article className="min-w-0 rounded-xl border border-white/10 bg-[#0e1219]">
        <div className="px-4 pb-2 pt-5 sm:px-5"><h3 className="flex items-center gap-2 text-[11px] font-black tracking-[.09em]"><TrendingDown className="size-4 text-[#ff8674]"/>{t.underwater}</h3><p className="mt-2 text-[11px] leading-5 text-white/40">{t.underwaterSub}</p></div>
        <div className="h-[220px] w-full px-1 pb-3 pt-3 sm:h-[290px] sm:px-3">
          <ResponsiveContainer height="100%" width="100%">
            <AreaChart data={series} margin={{top:10,right:10,bottom:0,left:1}}>
              <defs><linearGradient id="paper-risk-area-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#ff6958" stopOpacity=".02"/><stop offset="100%" stopColor="#ff6958" stopOpacity=".28"/></linearGradient></defs>
              <CartesianGrid vertical={false} stroke="#fff" strokeOpacity={.07} strokeDasharray="3 7"/>
              <XAxis dataKey="step" type="number" domain={["dataMin","dataMax"]} tick={{fontSize:10,fill:"#8793a2"}} tickLine={false} axisLine={false}/>
              <YAxis tickFormatter={v=>v+"%"} width={49} tick={{fontSize:10,fill:"#8793a2"}} tickLine={false} axisLine={false}/>
              <Tooltip {...style} labelFormatter={v=>`#${v}`} formatter={(value,name)=>[Number(value).toFixed(2)+"%",name==="drawdownPct"?t.account:t.market]}/>
              <ReferenceLine y={0} stroke="#fff" strokeOpacity={.24}/>
              <Area type="monotone" dataKey="drawdownPct" stroke={red} strokeWidth={2.4} fill="url(#paper-risk-area-fill)" isAnimationActive={false}/>
              <Area type="monotone" dataKey="benchmarkDrawdownPct" stroke={slate} strokeDasharray="4 5" strokeWidth={1.3} fill="none" isAnimationActive={false}/>
            </AreaChart>
          </ResponsiveContainer>
        </div>
        <div className="flex flex-wrap gap-4 border-t border-white/10 px-4 py-3 text-[10px] text-white/45"><span>{t.account}</span><span>{t.market}</span></div>
      </article>
    </div>
    <div className="flex items-start gap-3 border-t border-white/10 px-5 py-4 text-[11px] leading-6 text-white/45"><ShieldAlert className="mt-1 size-4 shrink-0 text-[#ff8674]"/>{t.risks}</div>
  </section>;
}
