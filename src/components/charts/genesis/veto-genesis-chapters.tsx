import {useReducer} from "react";
import type {EnabledChartsCheckoutPlan} from "@/domain/veto-charts-billing-availability";
import {VetoGenesisEverywhere,VetoGenesisNext,VetoGenesisMembership,VetoGenesisFinal} from "./veto-genesis-final-chapters";
import {VetoGenesisHelix,VetoGenesisFoundry,VetoGenesisExecution,VetoGenesisCore,VetoGenesisLabs} from "./veto-genesis-helix-core-labs";
import {advanceGenesisPlayback,initialGenesisPlayback,type GenesisClose} from "@/domain/veto-genesis-playback";
import {VetoGenesisEvidence} from "./veto-genesis-evidence";
import {VetoGenesisAI,VetoGenesisJourney} from "./veto-genesis-dialogue-journey";
import {VetoGenesisProof,VetoGenesisAtlas,VetoGenesisToday} from "./veto-genesis-proof-atlas-today";
export function VetoGenesisChapters({ru,onNavigate,initialClose,availability,account,accountLabel}:{ru:boolean;onNavigate:(target:string)=>void;initialClose:GenesisClose;availability:readonly EnabledChartsCheckoutPlan[]|null;account:string;accountLabel:string}){
 const [playback,dispatch]=useReducer(advanceGenesisPlayback,initialClose,initialGenesisPlayback);
 const selectStep=(next:GenesisClose)=>dispatch({select:next});
 const shared={ru,playback,dispatch};
 return <>
 <VetoGenesisEvidence {...shared} onNavigate={onNavigate}/>
 <div onPointerDownCapture={()=>dispatch("PAUSE")} onKeyDownCapture={()=>dispatch("PAUSE")}><VetoGenesisAI ru={ru} onNavigate={onNavigate} step={playback.step} selectStep={selectStep}/></div>
 <VetoGenesisProof {...shared}/>
 <div onPointerDownCapture={()=>dispatch("PAUSE")} onKeyDownCapture={()=>dispatch("PAUSE")}><VetoGenesisJourney ru={ru} onNavigate={onNavigate} step={playback.step} selectStep={selectStep}/></div>
 <VetoGenesisAtlas ru={ru}/>
 <VetoGenesisToday {...shared}/>
 <VetoGenesisHelix ru={ru} onNavigate={onNavigate}/>
 <VetoGenesisFoundry ru={ru}/>
 <VetoGenesisExecution ru={ru}/>
 <VetoGenesisCore ru={ru}/>
 <VetoGenesisLabs ru={ru}/>
 <VetoGenesisEverywhere ru={ru} step={playback.step} onNavigate={onNavigate}/>
 <VetoGenesisNext ru={ru}/>
 <VetoGenesisMembership ru={ru} availability={availability}/>
 <VetoGenesisFinal ru={ru} account={account} accountLabel={accountLabel} onNavigate={onNavigate}/>
 </>;
}
