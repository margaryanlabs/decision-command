import {useEffect,useMemo,useRef,useState} from "react";
import {AUTO_CHART_INTERVALS,type AutoChartResult} from "@/domain/auto-chart-analysis";
import type {ChartIntelligenceObject} from "@/domain/chart-intelligence";
import type {RendererEvidenceContext} from "@/domain/chart-renderer-evidence";
import {buildTerminalNativeModel} from "@/domain/chart-terminal-native-model";
import type {ChartViewport} from "@/domain/chart-viewport";
import type {ChartStudy} from "@/domain/chart-studies";

type Props={
  result:AutoChartResult; objects:readonly ChartIntelligenceObject[];
  context:RendererEvidenceContext; sliceKey:string; viewport:ChartViewport;
  selectedId:string|null; studies:readonly ChartStudy[]; ru:boolean;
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
      instance.current.select(p.selectedId);
      instance.current.setStudies(p.studies);
      setState("ready");
    }).catch(()=>{if(!cancelled)setState("error");});
    return()=>{cancelled=true;instance.current?.dispose();instance.current=null;};
  },[model]);
  useEffect(()=>{instance.current?.setViewport(props.viewport);},[props.viewport.count,props.viewport.endTime,props.viewport.futureBars]);
  useEffect(()=>{instance.current?.select(props.selectedId);},[props.selectedId]);
  useEffect(()=>{instance.current?.setStudies(props.studies);},[props.studies]);
  return <section data-vcp-native-preview={state} data-vcp-native-source={props.context.source}
    data-vcp-native-interval={props.context.interval} data-vcp-native-symbol={props.context.symbol}
    data-vcp-native-withheld={model.withheldIds.length}
    aria-label={props.ru?"Экспериментальный Canvas":"Experimental Canvas"}>
    <header><strong>Canvas · Preview</strong><small>{props.ru?"Закрытые свечи · следует за основным графиком · только просмотр":"Closed bars · follows primary chart · read only"}</small></header>
    <div ref={host} className="vcp-native-follower"/>
    {state==="error"&&<p role="status">{props.ru?"Canvas недоступен. Основной график сохранён.":"Canvas unavailable. Primary chart remains available."}</p>}
  </section>;
}
