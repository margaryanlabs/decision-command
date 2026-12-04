import {useEffect,useMemo,useState} from "react";
import {Link} from "@tanstack/react-router";
import {Activity,ArrowRight,Database,FlaskConical,ShieldAlert,TrendingUp} from "lucide-react";
import {Line,LineChart,ResponsiveContainer,Tooltip,XAxis,YAxis,ReferenceLine} from "recharts";
import {useI18n} from "@/lib/i18n";
import {supabase} from "@/lib/supabase";
import {
  FORWARD_PUBLIC_MODELS,forwardSampleFreshness,parseForwardPublicSnapshot,
  type ForwardPublicSnapshot,
} from "@/domain/education/forward-paper-public";

const colors={
  sma:"#ff6b59",breakout:"#f0eeeb","mean-reversion":"#8caec9",
  "buy-hold":"#d4b88e",cash:"#6d8390",
} as const;
export function PublicForwardResearchTeaser(){
  const {locale}=useI18n(),ru=locale==="ru";
  const [snapshot,setSnapshot]=useState<ForwardPublicSnapshot|null>(null);
  const [status,setStatus]=useState<"loading"|"none"|"observed"|"unavailable">("loading");
  const [clock,setClock]=useState(Date.now());
  useEffect(()=>{
    let active=true;
    const load=async()=>{
      if(!supabase){if(active){setSnapshot(null);setStatus("unavailable");}return;}
      try{
        const {data,error}=await supabase.rpc("veto_research_forward_public_snapshot");
        if(error)throw error;
        const parsed=data==null?null:parseForwardPublicSnapshot(data);
        if(active){setSnapshot(parsed);setStatus(parsed?"observed":"none");setClock(Date.now());}
      }catch{
        if(active){setSnapshot(null);setStatus("unavailable");}
      }
    };
    void load();
    const interval=window.setInterval(()=>void load(),60_000);
    return ()=>{active=false;window.clearInterval(interval);};
  },[]);
  const series=useMemo(()=>{
    if(!snapshot)return [];
    return snapshot.models[0]!.equityCurve.map((bar,index)=>{
      const row:Record<string,number>={index:index+1};
      snapshot.models.forEach(m=>{row[m.strategy]=100*(m.equityCurve[index]!.equityUsd/snapshot.startingEquityUsd-1);});
      return row;
    });
  },[snapshot]);
  const fresh=snapshot&&forwardSampleFreshness(snapshot.lastMarketTs,clock).fresh&&snapshot.status==="ACTIVE";
  const gap=snapshot?Math.max(0,(clock-Date.parse(snapshot.lastMarketTs))/1000):0;
  const observations=snapshot?.observationCount??null;
  const available=status==="observed"&&snapshot;
  const label=available?(fresh?ru?"ПОСТУПАЮТ НОВЫЕ НАБЛЮДЕНИЯ":"FRESH MARKS BEING RECORDED":ru?"ДАННЫЕ ИСТОЧНИКА УСТАРЕЛИ":"SOURCE MARKS DELAYED"):ru?"ОЖИДАНИЕ ПОДТВЕРЖДЁННОГО ЭКСПЕРИМЕНТА":"AWAITING A PUBLISHED EXPERIMENT";
  return <section id="forward-research" className="min-w-0 border-y border-white/[.075] bg-[radial-gradient(ellipse_at_78%_17%,rgba(255,90,69,.095),transparent_55%)] py-12 sm:py-20">
    <div className="grid min-w-0 gap-9 xl:grid-cols-[minmax(0,.85fr)_minmax(0,1.15fr)] xl:items-center xl:gap-12">
      <div className="min-w-0">
        <div className="inline-flex items-center gap-2 font-mono text-[10px] font-black uppercase tracking-[.19em] text-[#ff816e]"><FlaskConical className="size-4"/>FINANCIAL FRONTIER / EXPERIMENT 014</div>
        <h2 className="mt-5 break-words text-[clamp(2.3rem,4.8vw,4.75rem)] font-black leading-[.96] tracking-[-.072em]">
          {ru?"ТЕОРИИ — НЕДОСТАТОЧНО.":"THEORY ISN'T ENOUGH."}<br/><span className="text-[#ff6c57]">{ru?"НУЖНЫ ДАННЫЕ.":"SHOW THE DATA."}</span>
        </h2>
        <p className="mt-6 max-w-2xl text-sm leading-8 text-muted-foreground">
          {ru?"В собственной Forward Paper лаборатории VETO проверяем пять заранее заданных виртуальных стратегий на новых ценовых наблюдениях. Показываем не только доходность, но и время получения котировок, комиссии, просадки и каждое условное исполнение.":"Five pre-defined virtual strategies meet fresh market observations in VETO's Forward Paper lab. We show price timestamps, simulated costs, drawdowns and modeled fills — not merely the winning return."}
        </p>
        <div className="mt-6 flex flex-wrap gap-2">
          <span className="inline-flex items-center gap-2 rounded-full border border-[#ff6c57]/25 bg-[#ff6c57]/[.07] px-3 py-2 font-mono text-[9px] font-extrabold tracking-[.09em] text-[#ff9788]"><span className={`size-1.5 rounded-full ${fresh?"bg-[#b1cdb3]":"bg-[#ff7162]"}`}/>{label}</span>
          <span className="rounded-full border border-white/10 px-3 py-2 font-mono text-[9px] font-extrabold tracking-[.07em] text-white/45">VIRTUAL ONLY · NOT VALIDATED</span>
        </div>
        <Link to="/forward-paper" className="mt-8 inline-flex min-h-12 items-center gap-3 rounded-xl bg-[#ff6b57] px-5 text-xs font-black text-[#08080a] shadow-[0_18px_54px_rgba(255,90,70,.16)] transition hover:-translate-y-0.5 hover:bg-[#ff8c79]">
          {ru?"Открыть лабораторию и доказательные данные":"Explore the research and evidence"}<ArrowRight className="size-4"/>
        </Link>
        <Link to="/research-health" className="ml-0 mt-4 inline-flex min-h-10 items-center gap-2 rounded-xl border border-white/15 bg-white/[.035] px-4 text-[11px] font-semibold text-white/65 transition hover:border-white/30 hover:text-white sm:ml-3">{ru?"Проверить надёжность эксперимента":"Verify research integrity"}<ArrowRight className="size-3.5"/></Link>
        <div className="mt-7 flex items-start gap-2 text-[10px] leading-6 text-white/40"><ShieldAlert className="mt-1 size-4 shrink-0 text-[#ff8072]"/>{ru?"Реальное исполнение ордеров не выполняется. Внутренние ценовые метки VETO не подтверждены независимой биржевой подписью.":"No actual order execution. VETO's internal market marks are not independently authenticated by an exchange."}</div>
      </div>
      <div className="relative min-w-0 overflow-hidden rounded-[22px] border border-white/[.11] bg-[linear-gradient(144deg,#11151a,#0b0e13)] shadow-[0_24px_80px_rgba(0,0,0,.3)]">
        <div className="pointer-events-none absolute -right-4 top-0 select-none font-mono text-[130px] font-black tracking-[-.1em] text-white/[.026]">014</div>
        <div className="relative flex flex-wrap items-start justify-between gap-3 border-b border-white/[.07] px-5 py-5 sm:px-7">
          <div><div className="font-mono text-[10px] font-extrabold tracking-[.15em] text-[#ff8474]">VETO RESEARCH / PROSPECTIVE</div><div className="mt-2 text-lg font-black tracking-[-.045em] text-white sm:text-xl">{available?ru?"Пять стратегий. Один рынок.":"Five models. One market.":ru?"Публичный эксперимент":"Public forward experiment"}</div></div>
          <span className="rounded-lg border border-white/[.1] bg-white/[.03] px-3 py-2 font-mono text-[10px] text-white/60">{available?`${snapshot.symbol} / USD`:"STANDBY"}</span>
        </div>
        <div className="relative grid grid-cols-3 gap-3 px-5 py-5 sm:px-7">
          <div><div className="font-mono text-[9px] font-bold tracking-[.06em] text-white/40">{ru?"НАБЛЮДЕНИЙ":"OBSERVATIONS"}</div><div className="mt-2 font-mono text-2xl font-bold text-white sm:text-3xl">{observations?.toLocaleString("en-US")??"—"}</div></div>
          <div><div className="font-mono text-[9px] font-bold tracking-[.06em] text-white/40">{ru?"МОДЕЛИ":"MODELS"}</div><div className="mt-2 font-mono text-2xl font-bold text-white sm:text-3xl">{available?"05":"—"}</div></div>
          <div><div className="font-mono text-[9px] font-bold tracking-[.06em] text-white/40">{ru?"ВИРТУАЛЬНЫЙ СТАРТ":"VIRTUAL START"}</div><div className="mt-2 break-all font-mono text-lg font-bold tracking-[-.05em] text-white sm:text-2xl">{available?"$"+snapshot.startingEquityUsd.toLocaleString("en-US"):"—"}</div></div>
        </div>
        <div className="relative h-[210px] w-full px-1 pb-3 sm:h-[280px] sm:px-3">
          {available&&series.length>0?
          <ResponsiveContainer width="100%" height="100%"><LineChart data={series} margin={{top:12,right:14,bottom:5,left:3}}>
            <XAxis dataKey="index" tickLine={false} axisLine={false} tick={{fontSize:10,fill:"#8692a0"}}/>
            <YAxis width={52} tickFormatter={v=>Number(v).toFixed(1)+"%"} tickLine={false} axisLine={false} tick={{fontSize:10,fill:"#8692a0"}}/>
            <Tooltip contentStyle={{background:"#0a0d11",border:"1px solid #343a43",borderRadius:10,color:"#eee",fontSize:11}} labelFormatter={v=>"#"+v} formatter={v=>[Number(v).toFixed(3)+"%"]}/>
            <ReferenceLine y={0} stroke="#fff" strokeOpacity={.2}/>
            {FORWARD_PUBLIC_MODELS.map(strategy=><Line key={strategy} type="monotone" name={strategy} dataKey={strategy} stroke={colors[strategy]} strokeWidth={strategy==="sma"?2.5:1.5} strokeOpacity={strategy==="cash"?.42:.86} dot={false} isAnimationActive={false}/>)}
          </LineChart></ResponsiveContainer>:
          <div role="status" className="flex h-full flex-col items-center justify-center gap-3 px-8 text-center text-xs leading-7 text-white/40"><Database className="size-8 text-white/20"/>{status==="unavailable"?ru?"Сейчас нельзя проверить публичные наблюдения. Никаких выдуманных графиков.":"Published observations are unavailable. No fabricated chart.":ru?"Публичные наблюдения появятся после независимой проверки запуска.":"Waiting for a genuine publicly approved observation ledger."}</div>}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[.075] px-5 py-4 sm:px-7">
          <span className="flex flex-wrap items-center gap-3 font-mono text-[9px] text-white/45"><span className="flex items-center gap-1.5"><i className="inline-block size-2 rounded-full bg-[#ff6b59]"/>SMA</span><span className="flex items-center gap-1.5"><i className="inline-block size-2 rounded-full bg-[#d4b88e]"/>Buy & Hold</span><span className="flex items-center gap-1.5"><i className="inline-block size-2 rounded-full bg-[#6d8390]"/>Cash</span></span>
          <span className="font-mono text-[9px] text-white/40">{available?`LAST MARK ${Math.floor(gap)}s AGO`:"NO TEST DATA"}</span>
        </div>
      </div>
    </div>
  </section>;
}
