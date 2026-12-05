import React,{useEffect,useMemo,useRef} from "react";
import {workspaceBounds,applyWorkspaceMeasurement,clearWorkspaceMeasurement} from "./workspace-bounds.mjs";
import {createRootRoute,createRoute,createRouter,createMemoryHistory,RouterProvider} from "@tanstack/react-router";
import {I18nProvider} from "@/lib/i18n";
import {NativeChartController} from "./native-chart-controller.tsx";
import "@/components/charts/veto-charts-obsidian-glass.css";
import "@/components/charts/veto-charts-balanced-theme.css";
import {createContext,useContext} from "react";
const Settings=createContext({ru:false,market:null,light:false,active:false,ownerEpoch:0,onContext:undefined,onWatchEvents:undefined,onObserverEvents:undefined,onNavigate:undefined,onAsk:undefined});
function Terminal(){const {ru,market,light,active,ownerEpoch,onContext,onWatchEvents,onObserverEvents,onNavigate,onAsk}=useContext(Settings);return <I18nProvider urlLocale={ru?"ru":"en"}><NativeChartController mobileOnAsk={onAsk} mobileActive={active} mobileOwnerEpoch={ownerEpoch} mobileOnMemory={()=>onNavigate?.('/decision-memory')} mobileMarket={market} mobileTheme={light?"light":"dark"} mobileContext={onContext} mobileWatchEvents={onWatchEvents} mobileObserverEvents={onObserverEvents}/></I18nProvider>}
function RestrictedRoute(){const {ru}=useContext(Settings);return <div role="status" className="embedded-restricted">{ru?"Этот раздел пока не подключён внутри терминала.":"This section is not yet connected inside the terminal."}</div>}
export default function EmbeddedTerminal({ru,market,light,active,ownerEpoch,onContext,onWatchEvents,onObserverEvents,onNavigate,onAsk}){
 const hostRef=useRef(null);
 useEffect(()=>{
  const host=hostRef.current,main=host?.closest(".app>main"),pane=host?.closest(".pane-slot");
  if(!active||!host||!main)return;
  let frame=null;
  const visual=window.visualViewport;
  const sync=()=>{if(frame!==null)return;frame=requestAnimationFrame(()=>{
   frame=null;
   const layout={width:window.innerWidth,height:window.innerHeight};
   const left=visual?.offsetLeft??0,top=visual?.offsetTop??0;
   const h=host.getBoundingClientRect(),p=pane?.getBoundingClientRect()??h;
   const bounds=workspaceBounds(main.getBoundingClientRect(),{left:h.left,right:h.right,top:p.top,bottom:p.bottom},{left,top,right:left+(visual?.width??layout.width),bottom:top+(visual?.height??layout.height)},layout);
   applyWorkspaceMeasurement(host,h.width,bounds);
  });};
  const resize=new ResizeObserver(sync);
  resize.observe(main);resize.observe(host);if(pane)resize.observe(pane);
  main.addEventListener("scroll",sync,{passive:true});pane?.addEventListener("scroll",sync,{passive:true});
  const nav=main.parentElement?.querySelector(":scope>nav");if(nav)resize.observe(nav);
  window.addEventListener("resize",sync);visual?.addEventListener("resize",sync);visual?.addEventListener("scroll",sync);sync();
  return()=>{if(frame!==null)cancelAnimationFrame(frame);resize.disconnect();main.removeEventListener("scroll",sync);pane?.removeEventListener("scroll",sync);window.removeEventListener("resize",sync);visual?.removeEventListener("resize",sync);visual?.removeEventListener("scroll",sync);clearWorkspaceMeasurement(host);};
 },[active]);
 const router=useMemo(()=>{const root=createRootRoute({notFoundComponent:RestrictedRoute});const chart=createRoute({getParentRoute:()=>root,path:"/veto-charts",component:Terminal});return createRouter({routeTree:root.addChildren([chart]),history:createMemoryHistory({initialEntries:["/veto-charts"]})})},[]);
 useEffect(()=>{return router.subscribe("onResolved",()=>{if(router.state.location.pathname!=="/veto-charts")void router.navigate({to:"/veto-charts",replace:true})})},[router]);
 return <Settings.Provider value={{ru,market,light,active,ownerEpoch,onContext,onWatchEvents,onObserverEvents,onNavigate,onAsk}}><div ref={hostRef} className="embedded-terminal" data-embedded-chart="true" onClickCapture={e=>{const a=e.target.closest?.("a[href]");if(!a)return;const href=a.getAttribute("href");if(!href||href.startsWith("#")||href.startsWith("blob:")||href.startsWith("data:"))return;const url=new URL(href,window.location.origin);if(url.pathname==="/veto-charts"&&url.origin===window.location.origin)return;e.preventDefault();e.stopPropagation();onNavigate?.(url.pathname)}}><RouterProvider router={router}/></div></Settings.Provider>
}
