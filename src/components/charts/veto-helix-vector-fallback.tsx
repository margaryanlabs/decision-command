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

export function VetoHelixVectorFallback({ stage, xray, xrayLayer }: { stage: number; xray: boolean; xrayLayer: number }) {
  // Join hundreds of points into broad, smooth, depth-sorted sections.
  // Per-segment shadow strokes produced striped bands in the previous preview.
  const curves = useMemo(() => {
    type Piece = { d: string; near: boolean; tone: string; highlight: string };
    const pieces: Piece[] = [];
    for (let side=0;side<2;side++) {
      let near: boolean | null = null;
      let points: string[] = [];
      const addPiece = () => {
        if (points.length < 2 || near === null) return;
        pieces.push({
          d: points.map((p,i) => (i===0?"M":"L")+p).join(" "),
          near,
          tone: side===0 ? "url(#vnfb-chrome)" : "url(#vnfb-wine)",
          highlight: side===0 ? "#e1ecf4" : "#e9a7bb",
        });
      };
      for (let i=0;i<=600;i++) {
        const p=strand(i/600,side);
        const front=p.depth>=0;
        if(near!==null && front!==near) {
          addPiece();
          points=points.slice(-1);
        }
        points.push(p.x.toFixed(2)+" "+p.y.toFixed(2));
        near=front;
      }
      addPiece();
    }
    return pieces.sort((a,b) => Number(a.near)-Number(b.near));
  }, []);
  const bars=useMemo(()=>Array.from({length:16},(_,i)=>({a:strand((i+.5)/16,0),b:strand((i+.5)/16,1)})),[]);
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
    <g className="vn-fb-sculpture" opacity={xray ? .26 : 1}>
      <ellipse cx="400" cy="310" rx="106" ry="240" fill="#bc4968"
        opacity=".27" filter="url(#vnfb-blur)"/>
      {bars.map(({a,b},i)=><line key={i}
        x1={a.x} y1={a.y} x2={b.x} y2={b.y}
        stroke="url(#vnfb-brace)" strokeWidth="1.8" strokeLinecap="round"
        opacity=".23"/>)}
      {curves.map((piece,i)=><g key={i}>
        <path d={piece.d} stroke="#080a0e" strokeWidth="20"
          strokeLinejoin="round" strokeLinecap="round" opacity=".95" fill="none"/>
        <path d={piece.d} stroke={piece.tone} strokeWidth="15"
          strokeLinejoin="round" strokeLinecap="round" opacity={piece.near?1:.52} fill="none"/>
        {piece.near?<path d={piece.d} stroke={piece.highlight}
          strokeWidth="1.3" strokeLinejoin="round" strokeLinecap="round" opacity=".13" fill="none"/>:null}
      </g>)}
      <circle cx="400" cy="313" r="40" fill={glow} opacity=".22" filter="url(#vnfb-blur)"/>
    </g>
    <g className="vn-fb-xray" opacity={xray ? 1 : 0} pointerEvents="none">
      {[
        { r: 38, color:"#78c4d7", tilt:-18 },
        { r: 58, color:"#e4e8ed", tilt:32 },
        { r: 81, color:"#e6ad67", tilt:-46 },
        { r: 101, color:"#b75f7a", tilt:60 },
      ].map((layer,i) => <g key={i} opacity={xrayLayer === i ? 1 : .23}>
        <ellipse cx="400" cy="313" rx={layer.r} ry={layer.r * .49}
          fill="none" stroke={layer.color} strokeWidth={xrayLayer === i ? 5 : 2.5}
          transform={"rotate("+layer.tilt+" 400 313)"} />
        <circle cx={400+layer.r} cy="313" r={xrayLayer===i?6:3}
          fill={layer.color} />
      </g>)}
      <circle cx="400" cy="313" r="12" fill="#d4eaf1"/>
      <circle cx="400" cy="313" r="25" fill="#93c9d9" opacity=".15"/>
    </g>
  </svg>;
}
