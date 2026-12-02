import React,{useEffect,useMemo} from "react";
import {createRootRoute,createRoute,createRouter,createMemoryHistory,RouterProvider} from "@tanstack/react-router";
import {I18nProvider} from "@/lib/i18n";
import {VetoChartsExperience} from "@/components/charts/veto-charts-experience";
import "@/components/charts/veto-charts-obsidian-glass.css";
import "@/components/charts/veto-charts-balanced-theme.css";
import {createContext,useContext} from "react";
const Settings=createContext({ru:false,market:null,light:false,active:false,ownerEpoch:0,onContext:undefined,onWatchEvents:undefined,onNavigate:undefined});
function Terminal(){const {ru,market,light,active,ownerEpoch,onContext,onWatchEvents,onNavigate}=useContext(Settings);return <I18nProvider urlLocale={ru?"ru":"en"}><VetoChartsExperience mobileEmbedded mobileActive={active} mobileOwnerEpoch={ownerEpoch} mobileOnMemory={()=>onNavigate?.('/decision-memory')} mobileMarket={market} mobileTheme={light?"light":"dark"} mobileContext={onContext} mobileWatchEvents={onWatchEvents}/></I18nProvider>}
function RestrictedRoute(){const {ru}=useContext(Settings);return <div role="status" className="embedded-restricted">{ru?"Этот раздел пока не подключён внутри терминала.":"This section is not yet connected inside the terminal."}</div>}
export default function EmbeddedTerminal({ru,market,light,active,ownerEpoch,onContext,onWatchEvents,onNavigate}){
 const router=useMemo(()=>{const root=createRootRoute({notFoundComponent:RestrictedRoute});const chart=createRoute({getParentRoute:()=>root,path:"/veto-charts",component:Terminal});return createRouter({routeTree:root.addChildren([chart]),history:createMemoryHistory({initialEntries:["/veto-charts"]})})},[]);
 useEffect(()=>{return router.subscribe("onResolved",()=>{if(router.state.location.pathname!=="/veto-charts")void router.navigate({to:"/veto-charts",replace:true})})},[router]);
 return <Settings.Provider value={{ru,market,light,active,ownerEpoch,onContext,onWatchEvents,onNavigate}}><div className="embedded-terminal" data-embedded-chart="true" onClickCapture={e=>{const a=e.target.closest?.("a[href]");if(!a)return;const href=a.getAttribute("href");if(!href||href.startsWith("#")||href.startsWith("blob:")||href.startsWith("data:"))return;const url=new URL(href,window.location.origin);if(url.pathname==="/veto-charts"&&url.origin===window.location.origin)return;e.preventDefault();e.stopPropagation();onNavigate?.(url.pathname)}}><RouterProvider router={router}/></div></Settings.Provider>
}
