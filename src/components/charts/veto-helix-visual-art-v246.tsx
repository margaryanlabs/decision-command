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
    <g fill="none" stroke="#D4D4D8" strokeWidth=".75" opacity=".23">
      <circle cx="449" cy="112" r="118" strokeDasharray="3 7"/>
      <circle cx="449" cy="112" r="155" stroke="#681A2B" opacity=".8"/>
      <path d="M 261 184 A 159 159 0 0 1 562 176" strokeDasharray="3 8"/>
      <path d="M 370 16 V 30 M 363 23 H 377 M 584 96 V 110 M 577 103 H 591"/>
    </g>
    <circle cx="455" cy="103" r="53" fill="url(#vh246-mesh-orb)" stroke="#A9A9AF" strokeWidth=".8"/>
    <rect x="400" y="48" width="110" height="110" fill="url(#vh246-orb-dots)"
      opacity=".25" clipPath="url(#vh246-orb-clip)"/>
    <g fill="none" stroke="url(#vh246-mesh-ink)" strokeWidth=".83">
      {longitudinal.map((d,i)=><path d={d} key={"l"+i} opacity={.42+i*.028}/>)}
      {transversal.map((d,i)=><path d={d} key={"t"+i} opacity={.35+(i%4)*.11}/>)}
    </g>
    <path d={longitudinal[15]} fill="none" stroke="#B5B5BE" strokeWidth="1.05" opacity=".58"/>
    <path d={longitudinal[9]} fill="none" stroke="#681A2B" strokeWidth="1.3" opacity=".65"/>
  </svg>;
}

export function VetoHelixLayerArt({small=false}:{small?:boolean}){
  return <svg className={small?"vh246-layer vh246-layer--small":"vh246-layer"} viewBox="0 0 220 150"
    focusable="false" aria-hidden="true">
    <defs><linearGradient id="vh246-layer-fill" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stopColor="#681A2B" stopOpacity=".78"/>
      <stop offset="1" stopColor="#681A2B" stopOpacity=".08"/>
    </linearGradient></defs>
    <g fill="none" stroke="#77777F" strokeDasharray="2 5" strokeWidth=".8" opacity=".65">
      <path d="M29 44 V119 M191 44 V119"/>
    </g>
    <path d="M39 95 L109 59 L181 95 L109 132 Z" fill="#222226" stroke="#74747B" strokeWidth="1.3"/>
    <path d="M39 73 L109 37 L181 73 L109 110 Z" fill="#29292E" stroke="#939399" strokeWidth="1.25"/>
    <path d="M39 51 L109 14 L181 51 L109 88 Z" fill="url(#vh246-layer-fill)" stroke="#681A2B" strokeWidth="2"/>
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
