import {useEffect,useMemo,useRef,useState} from "react";
import {AUTO_CHART_INTERVALS,type AutoChartResult} from "@/domain/auto-chart-analysis";
import type {ChartIntelligenceObject} from "@/domain/chart-intelligence";
import type {RendererEvidenceContext} from "@/domain/chart-renderer-evidence";
import {buildTerminalNativeModel,nativeScenarioOverlay,nativeFormingCandle} from "@/domain/chart-terminal-native-model";
import type {ChartViewport} from "@/domain/chart-viewport";
import type {ChartStudy} from "@/domain/chart-studies";
import type {ManualChartDrawing} from "@/domain/chart-drawings";
import type {ChartScenario} from "@/domain/chart-scenarios";
import {comparisonDrawingProjection} from "../../../review/charts/engine-comparison-drawings";

type Props={
  result:AutoChartResult; objects:readonly ChartIntelligenceObject[];
  context:RendererEvidenceContext; sliceKey:string; viewport:ChartViewport;
  selectedId:string|null; studies:readonly ChartStudy[]; ru:boolean;
  drawings:readonly ManualChartDrawing[]; selectedDrawingId:string|null;
  scenario:ChartScenario|null; registry:readonly ChartIntelligenceObject[];
  replaying:boolean; liveMidPrice:number|null; ema:boolean;
  theme:"dark"|"light"; openCandle:Parameters<typeof nativeFormingCandle>[1];
};
type Mounted=ReturnType<typeof import("../../../review/charts/engine-comparison-lightweight").mountLightweight>;
const noop=()=>{};

/** Isolated, read-only follower. The existing terminal owns all interactions,
 * market requests, scenario authority, saved drawings and replay state. */
export default function VetoTerminalNativePreview(props:Props){
  const host=useRef<HTMLDivElement>(null);
  const instance=useRef<Mounted|null>(null);
  const latest=useRef(props);latest.current=props;
  const [state,setState]=useState<"loading"|"ready"|"error">("loading");
  const objectKey=props.objects.map(o=>o.id).join("|");
  const revision=props.sliceKey+"|"+objectKey;
  const model=useMemo(()=>buildTerminalNativeModel(latest.current.result,latest.current.objects,latest.current.context),[revision]);
  const projected=useMemo(()=>comparisonDrawingProjection(props.drawings,model.plot.rows,props.replaying,true,props.context),[props.drawings,model,props.replaying,props.context.symbol,props.context.interval]);
  const overlay=nativeScenarioOverlay(props.scenario,props.result,props.registry,props.context,props.sliceKey,props.replaying,props.viewport);
  const mid=props.replaying||props.viewport.endTime!=null?null:props.liveMidPrice;
  const forming=nativeFormingCandle(props.result,props.openCandle,AUTO_CHART_INTERVALS[props.context.interval],props.replaying,props.viewport);
  const dynamic=useRef({projected,overlay,mid,forming});dynamic.current={projected,overlay,mid,forming};
  useEffect(()=>{
    const target=host.current;
    if(!target)return;
    let cancelled=false;
    setState("loading");
    void import("../../../review/charts/engine-comparison-lightweight").then(({mountLightweight})=>{
      if(cancelled)return;
      const p=latest.current;
      instance.current=mountLightweight(target,model,{viewport:p.viewport,extendedLayers:true,
        studyStep:AUTO_CHART_INTERVALS[p.context.interval],readOnly:true,onViewport:noop,onEvidence:noop});
      instance.current.setTheme(p.theme);
      instance.current.select(p.selectedId);
      instance.current.setStudies(p.studies);
      instance.current.setDrawings(dynamic.current.projected,p.selectedDrawingId);
      instance.current.setScenarioOverlay(dynamic.current.overlay);
      instance.current.setLiveMid(dynamic.current.mid);
      instance.current.setAutomaticEma(p.ema);
      instance.current.setFormingCandle(dynamic.current.forming);
      setState("ready");
    }).catch(()=>{if(!cancelled)setState("error");});
    return()=>{cancelled=true;instance.current?.dispose();instance.current=null;};
  },[model]);
  useEffect(()=>{instance.current?.setViewport(props.viewport);},[props.viewport.count,props.viewport.endTime,props.viewport.futureBars]);
  useEffect(()=>{instance.current?.select(props.selectedId);},[props.selectedId]);
  useEffect(()=>{instance.current?.setStudies(props.studies);},[props.studies]);
  useEffect(()=>{instance.current?.setDrawings(projected,props.selectedDrawingId);},[projected,props.selectedDrawingId]);
  useEffect(()=>{instance.current?.setScenarioOverlay(overlay);},[overlay]);
  useEffect(()=>{instance.current?.setLiveMid(mid);},[mid]);
  useEffect(()=>{instance.current?.setAutomaticEma(props.ema);},[props.ema]);
  useEffect(()=>{instance.current?.setTheme(props.theme);},[props.theme]);
  useEffect(()=>{instance.current?.setFormingCandle(forming);},[forming]);
  return <section data-native-theme={props.theme} data-vcp-native-preview={state} data-vcp-native-source={props.context.source}
    data-vcp-native-interval={props.context.interval} data-vcp-native-symbol={props.context.symbol}
    data-vcp-native-withheld={model.withheldIds.length}
    aria-label={props.ru?"Экспериментальный Canvas":"Experimental Canvas"}>
    <header><strong>Canvas · Preview</strong><small>{props.ru?"Закрытые данные + LIVE-свеча · следует за основным графиком · только просмотр":"Closed data + forming bar · follows primary chart · read only"}</small></header>
    <div ref={host} className="vcp-native-follower"/>
    {state==="error"&&<p role="status">{props.ru?"Canvas недоступен. Основной график сохранён.":"Canvas unavailable. Primary chart remains available."}</p>}
  </section>;
}
