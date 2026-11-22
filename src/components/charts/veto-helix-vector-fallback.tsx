/**
 * GPU-independent HELIX sculpture.
 * Rich, deterministic SVG illustration for WebGL2-denied browsers and context loss.
 * This is a process illustration, never a live signal or network status.
 */
import { useMemo } from "react";

type Pt = { x: number; y: number; depth: number };
function strand(u: number, side: number): Pt {
  const theta = u * Math.PI * 4.45 + side * Math.PI - .36;
  return { x: 400 + Math.cos(theta) * 97, y: 103 + u * 433, depth: Math.sin(theta) };
}

export function VetoHelixVectorFallback({ stage }: { stage: number }) {
  const curves = useMemo(() => {
    const segments: {d:string; front:number; tone:string; highlight:string}[] = [];
    for (let side=0;side<2;side++) for(let i=0;i<120;i++) {
      const a=strand(i/120,side), b=strand((i+1)/120,side);
      segments.push({
        d:"M"+a.x.toFixed(1)+" "+a.y.toFixed(1)+"L"+b.x.toFixed(1)+" "+b.y.toFixed(1),
        front:(a.depth+b.depth)/2,
        tone:side===0?"url(#vnfb-chrome)":"url(#vnfb-wine)",
        highlight:side===0?"#fff":"#ffc0cb",
      });
    }
    return segments.sort((a,b)=>a.front-b.front);
  }, []);
  const outlines=useMemo(() => [0,1].map(side =>
    Array.from({length:181},(_,i)=>{
      const p=strand(i/180,side);
      return (i===0?"M":"L")+p.x.toFixed(2)+" "+p.y.toFixed(2);
    }).join(" ")
  ),[]);
  const bars=useMemo(()=>Array.from({length:14},(_,i)=>({a:strand((i+.5)/14,0),b:strand((i+.5)/14,1)})),[]);
  const glow=stage===2?"#e5ae6f":stage===4?"#9bdeec":"#c46f87";
  return <svg className="vn-core-fallback" viewBox="0 0 800 620"
    preserveAspectRatio="xMidYMid meet" role="presentation" aria-hidden="true">
    <defs>
      <radialGradient id="vnfb-halo"><stop stopColor="#9b2947" stopOpacity=".42"/>
        <stop offset=".54" stopColor="#6e3146" stopOpacity=".16"/>
        <stop offset="1" stopColor="#0a0c12" stopOpacity="0"/></radialGradient>
      <linearGradient id="vnfb-chrome" gradientUnits="userSpaceOnUse" x1="290" y1="0" x2="510" y2="0">
        <stop stopColor="#343b46"/><stop offset=".14" stopColor="#9caaba"/>
        <stop offset=".36" stopColor="#fbfdff"/><stop offset=".55" stopColor="#7e8d9f"/>
        <stop offset=".77" stopColor="#e8edf2"/><stop offset="1" stopColor="#4b525e"/>
      </linearGradient>
      <linearGradient id="vnfb-wine" gradientUnits="userSpaceOnUse" x1="290" y1="0" x2="510" y2="0">
        <stop stopColor="#2d0c17"/><stop offset=".18" stopColor="#6e1b35"/>
        <stop offset=".41" stopColor="#d87b92"/><stop offset=".60" stopColor="#7c2841"/>
        <stop offset=".83" stopColor="#f49cae"/><stop offset="1" stopColor="#3f1424"/>
      </linearGradient>
      <linearGradient id="vnfb-brace" gradientUnits="userSpaceOnUse" x1="290" y1="0" x2="510" y2="0">
        <stop stopColor="#36424f"/><stop offset=".5" stopColor="#c9d9e2"/>
        <stop offset="1" stopColor="#3d4b58"/>
      </linearGradient>
      <filter id="vnfb-blur" x="-100%" y="-100%" width="300%" height="300%">
        <feGaussianBlur stdDeviation="10"/>
      </filter>
    </defs>
    <ellipse cx="400" cy="307" rx="280" ry="280" fill="url(#vnfb-halo)"/>
    <g fill="none" strokeLinecap="round">
      <circle cx="400" cy="313" r="212" stroke="#8399a7" strokeOpacity=".24" strokeWidth="1.3"/>
      <circle cx="400" cy="313" r="171" stroke="#b9a1ae" strokeOpacity=".17" strokeWidth="1"/>
      <ellipse cx="400" cy="313" rx="295" ry="107" transform="rotate(-24 400 313)"
        stroke="#b1c7d6" strokeOpacity=".43" strokeWidth="2.2"/>
      <ellipse cx="400" cy="313" rx="277" ry="146" transform="rotate(28 400 313)"
        stroke="#a0aab8" strokeOpacity=".27" strokeWidth="2.1"/>
      <ellipse cx="400" cy="313" rx="300" ry="92" transform="rotate(64 400 313)"
        stroke="#a3768a" strokeOpacity=".34" strokeWidth="2.2"/>
    </g>
    <g className="vn-fb-nodes">
      {Array.from({length:31},(_,i)=>{
        const theta=i*2.39996323,r=197+i%5*17;
        return <circle key={i} cx={400+Math.cos(theta)*r}
          cy={313+Math.sin(theta)*r*.7} r={i%5===0?3.1:1.6}
          opacity={i%3===0?".85":".44"} fill={i%6===0?glow:"#b5cbd6"}/>;
      })}
    </g>
    <g className="vn-fb-risk" opacity={stage===2?1:.11} stroke={glow}
      strokeWidth="3.8" strokeLinecap="round">
      {Array.from({length:28},(_,i)=>{
        const t=i*Math.PI*2/28,s=t+Math.PI*2/28-.045;
        return <line key={i} x1={400+Math.cos(t)*165}
          y1={313+Math.sin(t)*218} x2={400+Math.cos(s)*165}
          y2={313+Math.sin(s)*218}/>;
      })}
    </g>
    <g className="vn-fb-memory" opacity={stage===4?1:.12}>
      {Array.from({length:13},(_,i)=>{
        const a=i*2.39996323,r=195+i%4*23;
        const x=400+Math.cos(a)*r,y=313+Math.sin(a)*r*.71;
        return <g key={i}>
          <path d={"M400 313L"+x+" "+y} stroke="#8bdbe9"
            strokeWidth=".9" strokeOpacity=".6" fill="none"/>
          <circle cx={x} cy={y} r="5" fill="#76d8e4" fillOpacity=".2"/>
          <circle cx={x} cy={y} r="2.1" fill="#ddfaff"/>
        </g>;
      })}
    </g>
    <g className="vn-fb-sculpture">
      <ellipse cx="400" cy="310" rx="106" ry="240" fill="#bc4968"
        opacity=".27" filter="url(#vnfb-blur)"/>
      {bars.map(({a,b},i)=><line key={i}
        x1={a.x} y1={a.y} x2={b.x} y2={b.y}
        stroke="url(#vnfb-brace)" strokeWidth="2.8" strokeLinecap="round"
        opacity={.17+(.5+.5*Math.sin(i*2.8))*.27}/>)}
      {outlines.map((outline,i)=><path key={i} d={outline}
        stroke="#090a0f" strokeWidth="20" strokeLinecap="round"
        fill="none" opacity=".96"/>)}
      {curves.map((segment,i)=><g key={i}>
        <path d={segment.d} stroke={segment.tone} strokeWidth="15"
          strokeLinecap="butt" fill="none" opacity=".94"/>
        {segment.front>.24?<path d={segment.d} stroke={segment.highlight}
          strokeWidth="1.15" strokeLinecap="butt" opacity=".24" fill="none"/>:null}
      </g>)}
      <circle cx="400" cy="313" r="40" fill={glow} opacity=".22" filter="url(#vnfb-blur)"/>
    </g>
  </svg>;
}
