import { useId } from "react";
/**
 * HELIX V246 visual language: original, deterministic SVG illustrations.
 * Geometry is a design motif only. It does not represent price, performance,
 * fills, model output or an exchange observation.
 */
const N=42;
const meshPoint=(u:number,v:number):[number,number]=>{
  const ridge=70*Math.exp(-Math.pow((u-.26)/.125,2))+
    49*Math.exp(-Math.pow((u-.60)/.115,2))+
    35*Math.exp(-Math.pow((u-.86)/.09,2));
  return [
    26+u*583+v*12,
    284-8*v-ridge*(.20+v*.056)+Math.sin(u*15+v*.24)*2.8,
  ];
};
const line=(points:[number,number][]):string=>
  points.map(([x,y],i)=>(i?"L":"M")+x.toFixed(1)+" "+y.toFixed(1)).join(" ");
const longitudinal=Array.from({length:19},(_,v)=>line(Array.from({length:N},(_,i)=>meshPoint(i/(N-1),v))));
const transversal=Array.from({length:33},(_,u)=>line(Array.from({length:19},(_,v)=>meshPoint(u/32,v))));
const candle=[4,5,3,6,8,7,9,11,12,10,13,15,14,16,19,18,21,22];

export function VetoHelixMeshArt({compact=false}:{compact?:boolean}){
  return <svg className={compact?"vh246-mesh vh246-mesh--compact":"vh246-mesh"}
    viewBox="0 0 640 340" role="img"
    aria-label="Abstract geometric VETO research illustration; not a market price chart"
    focusable="false">
    <defs>
      <linearGradient id="vh246-mesh-ink" x1="0" x2=".9" y1="0" y2="1">
        <stop offset="0" stopColor="#F5F5F6" stopOpacity=".06"/>
        <stop offset=".55" stopColor="#D7D7DD" stopOpacity=".55"/>
        <stop offset="1" stopColor="#681A2B" stopOpacity=".35"/>
      </linearGradient>
      <radialGradient id="vh246-mesh-orb" cx=".30" cy=".28" r=".8">
        <stop offset="0" stopColor="#C6C6CC" stopOpacity=".65"/>
        <stop offset=".40" stopColor="#4D4D54" stopOpacity=".8"/>
        <stop offset=".82" stopColor="#121216"/>
        <stop offset="1" stopColor="#681A2B" stopOpacity=".7"/>
      </radialGradient>
      <pattern id="vh246-orb-dots" width="6" height="6" patternUnits="userSpaceOnUse">
        <circle cx="1.5" cy="1.5" r=".55" fill="#F5F5F6" opacity=".6"/>
      </pattern>
      <clipPath id="vh246-orb-clip"><circle cx="455" cy="103" r="53"/></clipPath>
    </defs>
    <g className="vh248-orbit-motion" fill="none" stroke="#D4D4D8" strokeWidth=".75" opacity=".23">
      <circle cx="449" cy="112" r="118" strokeDasharray="3 7"/>
      <circle cx="449" cy="112" r="155" stroke="#681A2B" opacity=".8"/>
      <path d="M 261 184 A 159 159 0 0 1 562 176" strokeDasharray="3 8"/>
      <path d="M 370 16 V 30 M 363 23 H 377 M 584 96 V 110 M 577 103 H 591"/>
    </g>
    <circle className="vh248-sphere" cx="455" cy="103" r="53" fill="url(#vh246-mesh-orb)" stroke="#A9A9AF" strokeWidth=".8"/>
    <rect className="vh248-sphere-dots" x="400" y="48" width="110" height="110" fill="url(#vh246-orb-dots)"
      opacity=".25" clipPath="url(#vh246-orb-clip)"/>
    <g className="vh248-mesh-light" fill="none" stroke="url(#vh246-mesh-ink)" strokeWidth=".83">
      {longitudinal.map((d,i)=><path d={d} key={"l"+i} opacity={.42+i*.028}/>)}
      {transversal.map((d,i)=><path d={d} key={"t"+i} opacity={.35+(i%4)*.11}/>)}
    </g>
    <path d={longitudinal[15]} fill="none" stroke="#B5B5BE" strokeWidth="1.05" opacity=".58"/>
    <path d={longitudinal[9]} fill="none" stroke="#681A2B" strokeWidth="1.3" opacity=".65"/>
  </svg>;
}

/**
 * Exact-to-approved Paper empty-state motif: three floating rounded lozenges.
 * The upper layer uses VETO Burgundy; the lower two are translucent graphite.
 * No clock/time, trading PnL, simulated position or fake order is depicted.
 */
export function VetoHelixLayerArt({small=false}:{small?:boolean}){
  const uid=useId().replace(/:/g,"");
  const top=`vh247-top-${uid}`;
  const graphite=`vh247-graphite-${uid}`;
  const graphiteBottom=`vh247-bottom-${uid}`;
  const rim=`vh247-rim-${uid}`;
  const glow=`vh247-glow-${uid}`;
  const shadow=`vh247-shadow-${uid}`;
  return <svg
    className={small?"vh246-layer vh246-layer--small":"vh246-layer"}
    viewBox="0 0 220 154" focusable="false" aria-hidden="true"
    data-helix-paper-stack-v247>
    <defs>
      <linearGradient id={top} x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#681A2B" stopOpacity=".92"/>
        <stop offset=".49" stopColor="#681A2B" stopOpacity=".68"/>
        <stop offset="1" stopColor="#1C1519" stopOpacity=".76"/>
      </linearGradient>
      <linearGradient id={graphite} x1=".05" y1="0" x2=".9" y2="1">
        <stop offset="0" stopColor="#3A3A40" stopOpacity=".88"/>
        <stop offset=".55" stopColor="#252529" stopOpacity=".56"/>
        <stop offset="1" stopColor="#5B5B62" stopOpacity=".18"/>
      </linearGradient>
      <linearGradient id={graphiteBottom} x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#39393F" stopOpacity=".58"/>
        <stop offset=".5" stopColor="#29292E" stopOpacity=".39"/>
        <stop offset="1" stopColor="#202025" stopOpacity=".17"/>
      </linearGradient>
      <linearGradient id={rim} x1="0" y1=".2" x2="1" y2="1">
        <stop offset="0" stopColor="#D6D6DB" stopOpacity=".78"/>
        <stop offset=".50" stopColor="#B2B2B9" stopOpacity=".48"/>
        <stop offset="1" stopColor="#F5F5F6" stopOpacity=".58"/>
      </linearGradient>
      <filter id={glow} x="-20%" y="-35%" width="140%" height="180%">
        <feGaussianBlur stdDeviation="2.4"/>
      </filter>
      <filter id={shadow} x="-30%" y="-40%" width="160%" height="180%">
        <feGaussianBlur stdDeviation="3.8"/>
      </filter>
    </defs>
    {/* Vertical markers on both sides appear in both approved mockup uses. */}
    <g fill="none" stroke="#D8D8DE" strokeWidth="1.2" opacity=".78"
      strokeDasharray="1.2 5.8" strokeLinecap="round">
      <path d="M 21 43 V 130"/>
      <path d="M 199 43 V 130"/>
    </g>
    {/* A neutral floating shadow gives the three sheets depth on Obsidian. */}
    <ellipse cx="110" cy="138" rx="61" ry="7" fill="#000000" opacity=".40"
      filter={`url(#${shadow})`}/>
    {/* Bottom graphite sheet, with a luminous but restrained edge. */}
    <path d="M 105 68 Q 110 65 115 68 L 183 101 Q 190 105 183 110
      L 115 143 Q 110 146 105 143 L 37 110 Q 30 105 37 101 Z"
      fill={`url(#${graphiteBottom})`}
      stroke={`url(#${rim})`} strokeWidth="1.7" strokeLinejoin="round"/>
    {/* Middle layer is visible through the Burgundy top sheet. */}
    <path d="M 105 40 Q 110 37 115 40 L 183 73 Q 190 77 183 82
      L 115 115 Q 110 118 105 115 L 37 82 Q 30 77 37 73 Z"
      fill={`url(#${graphite})`} fillOpacity=".94"
      stroke={`url(#${rim})`} strokeWidth="1.7" strokeLinejoin="round"/>
    {/* Soft halo, then exact rounded VETO Burgundy sheet on top. */}
    <path d="M 105 14 Q 110 11 115 14 L 183 47 Q 190 51 183 56
      L 115 89 Q 110 92 105 89 L 37 56 Q 30 51 37 47 Z"
      fill="#681A2B" fillOpacity=".17" stroke="#681A2B" strokeWidth="3.8"
      filter={`url(#${glow})`}/>
    <path d="M 105 14 Q 110 11 115 14 L 183 47 Q 190 51 183 56
      L 115 89 Q 110 92 105 89 L 37 56 Q 30 51 37 47 Z"
      fill={`url(#${top})`} stroke="#681A2B" strokeWidth="2.1"
      strokeLinejoin="round"/>
    <path d="M 36 49 Q 32 52 38 56 L 105 89 Q 110 92 115 89"
      fill="none" stroke="#B7B7BE" strokeOpacity=".25" strokeWidth=".7"/>
  </svg>;
}
export function VetoHelixMiniCandles(){
  return <svg className="vh246-mini-candles" viewBox="0 0 260 110" focusable="false"
    aria-hidden="true">
    <g fill="none" stroke="#74747D" strokeWidth=".7">
      <path d="M8 20 V4 H25 M235 4 H252 V20 M8 92 V106 H25 M235 106 H252 V92"/>
    </g>
    {candle.map((v,i)=>{
      const x=20+i*12.1;
      const y=90-v*2.45;
      const rise=i%4!==0;
      return <g key={i} stroke={rise?"#AAAAAF":"#74747D"} opacity=".77">
        <line x1={x} x2={x} y1={y-7} y2={y+17} strokeWidth="1.15"/>
        <rect x={x-3.1} y={rise?y:y+3} width="6.2" height="12"
          fill={rise?"#AFAFB6":"#34343A"} strokeWidth=".5"/>
      </g>;
    })}
  </svg>;
}
