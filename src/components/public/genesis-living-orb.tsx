import { useCallback, useEffect, useRef, useState } from "react";
import { GENESIS_MINDS, GENESIS_MIND_CATEGORIES, type GenesisMindCategory } from "./genesis-orb-minds";
import { GenesisOrbInsightCard } from "./genesis-orb-insight-card";
import { GenesisPersonalInsight } from "./genesis-personal-insight";
import { relatedGenesisMind, type GenesisPersonalStar } from "./genesis-your-star";
import { Sparkles, MousePointerClick, ArrowRight, ChevronDown, Compass } from "lucide-react";
import { GENESIS_GUIDED_PATH, advanceGenesisJourney, type GenesisJourneyDirection } from "./genesis-guided-path";
import { resolveOrbTap, type OrbTapNode } from "./genesis-orb-hit-testing";
import "./veto-genesis-orb.css";
import "./genesis-orb-reveal.css";
import "./genesis-guided-path.css";

type Dot3 = { x: number; y: number; z: number; weight: number };
type ProjectedDot = { x: number; y: number; z: number; weight: number };
const TWO_PI = Math.PI * 2;
const NUM_DOTS = 280;
const EDITORIAL_STAR_HALO = 36;

// Deterministic *illustrative* lights, not participant counts or customer data.
// These featured positions are editorial illustrations, not real participants.
const SPHERE_DOTS: Dot3[] = Array.from({ length: NUM_DOTS }, (_, i) => {
  const y = 1 - (i + 0.5) * 2 / NUM_DOTS;
  const a = i * Math.PI * (3 - Math.sqrt(5));
  const radius = Math.sqrt(1 - y * y);
  return { x: Math.cos(a) * radius, y, z: Math.sin(a) * radius, weight: i % 29 === 0 ? 1.75 : i % 9 === 0 ? 1.3 : 1 };
});

const CONNECTIONS: Array<[number, number]> = [];
for (let i = 0; i < SPHERE_DOTS.length; i += 5) {
  let nearest = -1;
  let distance = 0.13;
  for (let j = 0; j < SPHERE_DOTS.length; j++) {
    if (i === j) continue;
    const a = SPHERE_DOTS[i]!;
    const b = SPHERE_DOTS[j]!;
    const squared = (a.x - b.x) ** 2 + (a.y - b.y) ** 2 + (a.z - b.z) ** 2;
    if (squared < distance) { nearest = j; distance = squared; }
  }
  if (nearest >= 0) CONNECTIONS.push([i, nearest]);
}

function project(dot: Dot3, yaw: number, tilt: number, cx: number, cy: number, radius: number): ProjectedDot {
  const cosY = Math.cos(yaw);
  const sinY = Math.sin(yaw);
  const cosX = Math.cos(tilt);
  const sinX = Math.sin(tilt);
  const x = dot.x * cosY + dot.z * sinY;
  const depth = dot.z * cosY - dot.x * sinY;
  const y = dot.y * cosX - depth * sinX;
  const z = dot.y * sinX + depth * cosX;
  const perspective = 1 + z * 0.11;
  return { x: cx + x * radius * perspective, y: cy + y * radius * perspective, z, weight: dot.weight };
}

function glow(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, alpha: number) {
  const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
  gradient.addColorStop(0, `rgba(251,211,193,${Math.min(alpha, 1)})`);
  gradient.addColorStop(0.25, `rgba(244,149,129,${alpha * 0.4})`);
  gradient.addColorStop(1, "rgba(225,103,83,0)");
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, TWO_PI);
  ctx.fill();
}

type ActiveCategory = "all" | GenesisMindCategory;
type ScreenNode = { id: string; x: number; y: number; z: number; name: string };

// Visual lights are intentionally abstract. Each is associated with the nearest
// editorial principle, so decorative star taps never behave like broken buttons.
const EDITORIAL_ASSOCIATIONS: Record<ActiveCategory, readonly string[]> = {
  all: [], trader: [], investor: [], risk: [], macro: [],
};
for (const category of ["all","trader","investor","risk","macro"] as const) {
  const candidates = GENESIS_MINDS.filter(mind => category === "all" || mind.category === category);
  EDITORIAL_ASSOCIATIONS[category] = SPHERE_DOTS.map(dot => {
    let chosen = candidates[0]!;
    let bestDistance = Number.POSITIVE_INFINITY;
    for (const mind of candidates) {
      const target = SPHERE_DOTS[mind.dotIndex]!;
      const distance = (target.x-dot.x)**2 + (target.y-dot.y)**2 + (target.z-dot.z)**2;
      if (distance < bestDistance) { bestDistance=distance; chosen=mind; }
    }
    return chosen.id;
  });
}

export function GenesisLivingOrb({ ru, personalStar }: { ru: boolean; personalStar?: GenesisPersonalStar | null }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const filterRef = useRef<ActiveCategory>("all");
  const activeRef = useRef<string | null>(null);
  const personalRef = useRef<GenesisPersonalStar | null>(personalStar ?? null);
  const [showPersonal, setShowPersonal] = useState(false);
  const repaintRef = useRef<(() => void) | null>(null);
  const controlsRef = useRef<{ turn: (direction: number) => void; select: () => void; focusPersonal: () => void; focusMind: (id: string) => void } | null>(null);
  const [category, setCategory] = useState<ActiveCategory>("all");
  const [activeId, setActiveId] = useState<string | null>(null);
  const [journeyActive, setJourneyActive] = useState(false);
  const [journeyStep, setJourneyStep] = useState(0);
  const [journeyComplete, setJourneyComplete] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const showPersonalRef = useRef(false);
  const closePersonal = useCallback(() => setShowPersonal(false), []);
  const availableMinds = GENESIS_MINDS.filter(mind => category === "all" || mind.category === category);
  const selectedMind = GENESIS_MINDS.find(mind => mind.id === activeId) ?? null;
  const selectedIndex = availableMinds.findIndex(mind => mind.id === activeId);

  const closeMind = useCallback(() => setActiveId(null), []);
  const startJourney = () => {
    filterRef.current = "all";
    setCategory("all");
    setShowPersonal(false);
    setJourneyActive(true);
    setJourneyComplete(false);
    setJourneyStep(0);
    setActiveId(GENESIS_GUIDED_PATH[0].id);
  };
  const stopJourney = () => {
    setJourneyActive(false);
    setJourneyComplete(false);
  };
  const resumeJourney = () => {
    setShowPersonal(false);
    setActiveId(GENESIS_GUIDED_PATH[journeyStep]!.id);
  };
  const cycleMind = (direction: GenesisJourneyDirection) => {
    if (journeyActive) {
      const nextStep = advanceGenesisJourney(journeyStep, direction);
      if (nextStep === "complete") {
        setJourneyActive(false);
        setJourneyComplete(true);
        setActiveId(null);
      } else {
        setJourneyStep(nextStep);
        setActiveId(GENESIS_GUIDED_PATH[nextStep]!.id);
      }
      return;
    }
    if (!availableMinds.length) return;
    const next = (selectedIndex + direction + availableMinds.length) % availableMinds.length;
    setActiveId(availableMinds[next]!.id);
  };
  const changeCategory = (next: ActiveCategory) => {
    filterRef.current = next;
    activeRef.current = null;
    setCategory(next);
    stopJourney();
    setActiveId(null);
    repaintRef.current?.();
  };

  useEffect(() => {
    personalRef.current = personalStar ?? null;
    if (!personalStar) setShowPersonal(false);
    if (personalStar) controlsRef.current?.focusPersonal();
    else repaintRef.current?.();
  }, [personalStar]);

  useEffect(() => {
    showPersonalRef.current = showPersonal;
    repaintRef.current?.();
  }, [showPersonal]);

  useEffect(() => {
    filterRef.current = category;
    activeRef.current = activeId;
    if (activeId) controlsRef.current?.focusMind(activeId);
    else repaintRef.current?.();
  }, [category, activeId]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const root = containerRef.current;
    const context = canvas?.getContext("2d", { alpha: true });
    if (!canvas || !root || !context) return;

    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const renderer: CanvasRenderingContext2D = context;
    let reduced = media.matches;
    let inView = true;
    let running = false;
    let stopped = false;
    let raf = 0;
    let lastFrame = 0;
    let phase = 0;
    let width = 400;
    let height = 400;
    let yaw = -0.52;
    let tilt = -0.21;
    let momentumYaw = 0;
    let momentumTilt = 0;
    let lastInteraction = 0;
    let pointerX = 0;
    let pointerY = 0;
    let smoothX = 0;
    let smoothY = 0;
    let hoveredId: string | null = null;
    let selectionBurst: {id:string;started:number} | null = null;
    let focusTarget: {yaw:number;tilt:number} | null = null;
    let screenNodes: ScreenNode[] = [];
    let screenDots: OrbTapNode[] = [];
    let personalScreen: { x: number; y: number; z: number } | null = null;
    let drag: { pointerId: number; x: number; y: number; downX: number; downY: number; moved: boolean } | null = null;

    function render(now: number) {
      const ctx = renderer;
      const cx = width * 0.5;
      const cy = height * 0.46;
      const radius = Math.min(width * 0.40, height * 0.40);
      const angle = yaw + smoothX * 0.14;
      const pitch = tilt + smoothY * 0.10;
      ctx.clearRect(0, 0, width, height);

      const atmosphere = ctx.createRadialGradient(cx, cy, radius * 0.08, cx, cy, radius * 1.65);
      atmosphere.addColorStop(0, "rgba(170,68,63,0.075)");
      atmosphere.addColorStop(0.48, "rgba(179,87,73,0.045)");
      atmosphere.addColorStop(1, "rgba(170,74,64,0)");
      ctx.fillStyle = atmosphere;
      ctx.fillRect(0, 0, width, height);

      const sphere = ctx.createRadialGradient(cx - radius * 0.30, cy - radius * 0.26, radius * 0.06, cx, cy, radius * 1.14);
      sphere.addColorStop(0, "rgba(245,166,141,0.145)");
      sphere.addColorStop(0.21, "rgba(197,103,91,0.075)");
      sphere.addColorStop(0.62, "rgba(63,39,44,0.075)");
      sphere.addColorStop(0.94, "rgba(10,12,17,0.32)");
      sphere.addColorStop(1, "rgba(0,0,0,0)");
      ctx.beginPath();
      ctx.arc(cx, cy, radius * 1.03, 0, TWO_PI);
      ctx.fillStyle = sphere;
      ctx.fill();

      // Three elegantly tilted orbital rails, translucent behind the sphere.
      for (let orbit = 0; orbit < 3; orbit++) {
        const inclination = orbit === 0 ? 0.51 : orbit === 1 ? -0.87 : 0.14;
        for (let t = 0; t < 120; t++) {
          const a = (t / 120) * TWO_PI;
          const b = ((t + 1) / 120) * TWO_PI;
          const orbitPoint = (a: number): Dot3 => ({
            x: Math.cos(a) * (orbit === 2 ? 1.16 : 1.11),
            y: Math.sin(a) * Math.sin(inclination) * (orbit === 2 ? 1.16 : 1.11),
            z: Math.sin(a) * Math.cos(inclination) * (orbit === 2 ? 1.16 : 1.11),
            weight: 1,
          });
          const p1 = project(orbitPoint(a), angle * (orbit === 0 ? 0.55 : -0.37), pitch, cx, cy, radius);
          const p2 = project(orbitPoint(b), angle * (orbit === 0 ? 0.55 : -0.37), pitch, cx, cy, radius);
          ctx.strokeStyle = `rgba(234,168,150,${p1.z > 0 ? (orbit===2 ? 0.12 : 0.21) : 0.035})`;
          ctx.lineWidth = 0.85;
          ctx.beginPath();
          ctx.moveTo(p1.x, p1.y);
          ctx.lineTo(p2.x, p2.y);
          ctx.stroke();
        }
      }

      // Dim dust and delicate core filaments add real depth, not false activity.
      const innerGlow = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius*.62);
      innerGlow.addColorStop(0, "rgba(234,165,143,0.075)");
      innerGlow.addColorStop(.47, "rgba(207,125,112,0.025)");
      innerGlow.addColorStop(1, "rgba(207,125,112,0)");
      ctx.fillStyle=innerGlow;
      ctx.beginPath();ctx.arc(cx,cy,radius*.64,0,TWO_PI);ctx.fill();
      for(let i=0;i<25;i++){
        const a=i*2.399963+angle*.18;
        const spread=.18+(i%8)*.083;
        const xa=cx+Math.cos(a)*radius*spread;
        const ya=cy+Math.sin(a)*radius*spread*.76;
        ctx.strokeStyle="rgba(251,191,170,.031)";
        ctx.lineWidth=.55;
        ctx.beginPath();ctx.moveTo(cx,cy);ctx.lineTo(xa,ya);ctx.stroke();
      }
      for(let i=1;i<68;i++){
        const p=project({...SPHERE_DOTS[(i*37)%NUM_DOTS]!,weight:1},angle*.72,pitch,cx,cy,radius*1.22);
        ctx.fillStyle=`rgba(239,178,156,${p.z>0?.16:.055})`;
        ctx.beginPath();ctx.arc(p.x,p.y,.55,0,TWO_PI);ctx.fill();
      }

      const dots = SPHERE_DOTS.map(dot => project(dot, angle, pitch, cx, cy, radius));
      // Preserve dot identity before depth sorting for reliable live hit testing.
      screenDots = dots.map((dot,index) => ({
        x:dot.x,y:dot.y,z:dot.z,
        id:EDITORIAL_ASSOCIATIONS[filterRef.current][index]!,
      }));
      for (const [i, j] of CONNECTIONS) {
        const a = dots[i]!;
        const b = dots[j]!;
        if (a.z < -0.12 || b.z < -0.12) continue;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.strokeStyle = `rgba(240,163,148,${0.045 + Math.max(0,Math.min(a.z,b.z)) * 0.19})`;
        ctx.lineWidth = 0.8;
        ctx.stroke();
      }

      dots.sort((a, b) => a.z - b.z);
      for (let i = 0; i < dots.length; i++) {
        const dot = dots[i]!;
        const front = Math.max(0, (dot.z + 1) / 2);
        const twinkle = reduced ? 1 : 0.87 + 0.13 * Math.sin(now * 0.0011 + i * 1.37);
        const alpha = (0.11 + front * front * 0.72) * twinkle * (activeRef.current ? .48 : 1);
        const dotRadius = (0.7 + front * 1.35) * dot.weight * (width < 380 ? 0.8 : 1);
        if (front > 0.65 && dot.weight > 1.5) glow(ctx, dot.x, dot.y, dotRadius * 6.5, 0.35 * front);
        ctx.fillStyle = `rgba(255,210,193,${alpha})`;
        ctx.beginPath();
        ctx.arc(dot.x, dot.y, dotRadius, 0, TWO_PI);
        ctx.fill();
      }

      // Named editorial stars, distinct from decorative "members": selected/hovered stars remain clear.
      const filter = filterRef.current;
      const named = GENESIS_MINDS.map(mind => ({
        ...project(SPHERE_DOTS[mind.dotIndex]!, angle, pitch, cx, cy, radius),
        id: mind.id, category: mind.category, name: mind.name,
      }));
      screenNodes = named.map(item => ({ id:item.id,x:item.x,y:item.y,z:item.z,name:item.name }));
      // Focus constellation: related editorial *categories*, never actual relationships.
      // The selected node connects to up to two nearby same-theme minds in view.
      const focusedMind=GENESIS_MINDS.find(item=>item.id===activeRef.current);
      const focusNode=named.find(item=>item.id===activeRef.current);
      if(focusedMind && focusNode && focusNode.z>-.1){
        const relatedNodes=named
          .filter(item=>item.id!==focusedMind.id && item.category===focusedMind.category && item.z>-.1)
          .sort((a,b)=>Math.hypot(a.x-focusNode.x,a.y-focusNode.y)-Math.hypot(b.x-focusNode.x,b.y-focusNode.y))
          .slice(0,2);
        for(const [i,node] of relatedNodes.entries()){
          const controlX=(focusNode.x+node.x)*.5 +(cy-(focusNode.y+node.y)*.5)*.09*(i?1:-1);
          const controlY=(focusNode.y+node.y)*.5 +(cx-(focusNode.x+node.x)*.5)*.09*(i?-1:1);
          ctx.beginPath();
          ctx.moveTo(focusNode.x,focusNode.y);
          ctx.quadraticCurveTo(controlX,controlY,node.x,node.y);
          ctx.strokeStyle="rgba(255,191,166,.69)";
          ctx.lineWidth=1.45;
          ctx.stroke();
          glow(ctx,node.x,node.y,14,.29);
        }
        const haloRadius=focusNode.z>.3?47:38;
        glow(ctx,focusNode.x,focusNode.y,haloRadius,.56);
        ctx.strokeStyle="rgba(255,213,189,.15)";
        ctx.lineWidth=1;
        ctx.beginPath();ctx.arc(focusNode.x,focusNode.y,haloRadius*.89,0,TWO_PI);ctx.stroke();
      }
      // A single temporary star is derived from the user's LOCAL card; never inserted into the gallery.
      const localStar = personalRef.current;
      if (localStar) {
        const related = relatedGenesisMind(localStar);
        const anchor = SPHERE_DOTS[related.dotIndex]!;
        const starPoint: Dot3 = {
          x: anchor.x * .95 - .095,
          y: Math.max(-.98, Math.min(.98, anchor.y * .94 + .11)),
          z: anchor.z * .95 + .12,
          weight: 2,
        };
        const projected = project(starPoint,angle,pitch,cx,cy,radius);
        const relative = named.find(item=>item.id===related.id);
        personalScreen = {x:projected.x,y:projected.y,z:projected.z};
        if (projected.z > -.12) {
          if (relative && relative.z > -.12) {
            ctx.strokeStyle = "rgba(255,224,195,.67)";
            ctx.setLineDash([3,5]);
            ctx.beginPath();ctx.moveTo(projected.x,projected.y);ctx.lineTo(relative.x,relative.y);ctx.stroke();
            ctx.setLineDash([]);
          }
          // Local resonance: the featured point emits a warm aura; no fake user data is involved.
          const pulse = reduced ? 0 : Math.sin(now * .0024) * 2.5;
          const ring = showPersonalRef.current ? 23 : 19 + pulse;
          ctx.beginPath();
          ctx.arc(projected.x,projected.y,ring + 9,0,TWO_PI);
          ctx.strokeStyle = "rgba(245,175,148,.12)";
          ctx.lineWidth = 1;
          ctx.stroke();
          glow(ctx,projected.x,projected.y,showPersonalRef.current?65:47,showPersonalRef.current?.97:.82);
          ctx.strokeStyle = "rgba(255,223,205,.88)";
          ctx.lineWidth = showPersonalRef.current?2.2:1.45;
          ctx.beginPath();ctx.arc(projected.x,projected.y,showPersonalRef.current?20:15,0,TWO_PI);ctx.stroke();
          ctx.fillStyle = "#ffead0";
          ctx.beginPath();ctx.arc(projected.x,projected.y,showPersonalRef.current?7:6,0,TWO_PI);ctx.fill();
          ctx.font = "700 10px system-ui, sans-serif";
          ctx.fillStyle = "rgba(255,225,209,.92)";
          ctx.fillText("YOUR STAR",projected.x+18,projected.y-16);
        }
      } else { personalScreen = null; }
      for (let i = 0; i < named.length; i++) {
        const a = named[i]!;
        if (a.z < 0.04 || (filter !== "all" && a.category !== filter)) continue;
        for (let j = i+1; j < named.length; j++) {
          const b = named[j]!;
          if (a.category !== b.category || b.z < 0.04) continue;
          const len = Math.hypot(a.x-b.x,a.y-b.y);
          if (len > radius * 1.35) continue;
          ctx.strokeStyle = `rgba(244,183,164,${activeRef.current === a.id || activeRef.current === b.id ? .58 : hoveredId === a.id || hoveredId === b.id ? .29 : .085})`;
          ctx.lineWidth = 1;
          ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();
        }
      }
      for (const dot of named) {
        if (dot.z < -0.10) continue;
        const relevant = filter === "all" || dot.category === filter;
        const focus = activeRef.current === dot.id;
        const hover = hoveredId === dot.id;
        const alpha = relevant ? (activeRef.current && !focus ? .42 : Math.max(0.35, 0.52 + dot.z * 0.35)) : 0.10;
        const radiusDot = focus ? 6.7 : hover ? 5.4 : dot.z > .3 ? 4.25 : 3.45;
        if (relevant) {
          glow(ctx, dot.x, dot.y, focus ? 53 : hover ? 38 : EDITORIAL_STAR_HALO, focus ? .97 : hover ? .79 : .48);
          ctx.beginPath();
          ctx.arc(dot.x,dot.y,focus ? 17 : hover ? 12 : 9,0,TWO_PI);
          ctx.strokeStyle = `rgba(255,216,202,${focus ? .92 : hover ? .75 : .33})`;
          ctx.lineWidth = focus ? 1.7 : .8;ctx.stroke();
        }
        ctx.beginPath();ctx.arc(dot.x,dot.y,radiusDot,0,TWO_PI);
        ctx.fillStyle = `rgba(255,225,210,${alpha})`;ctx.fill();
        if(relevant && (hover||focus)){
          ctx.strokeStyle=`rgba(255,221,202,${focus?.76:.43})`;
          ctx.lineWidth=.8;
          ctx.beginPath();ctx.moveTo(dot.x-13,dot.y);ctx.lineTo(dot.x+13,dot.y);ctx.moveTo(dot.x,dot.y-13);ctx.lineTo(dot.x,dot.y+13);ctx.stroke();
        }
      }
      // Selection light wave originates from the clicked star; finite lifetime and no timers.
      if(selectionBurst){
        const elapsed=now-selectionBurst.started;
        const point=named.find(item=>item.id===selectionBurst?.id);
        if(elapsed > 1500){selectionBurst=null;}
        else if(point && point.z > -.12){
          const progress=Math.max(0,Math.min(1,elapsed/1250));
          const outRadius=15+progress*radius*.48;
          ctx.beginPath();ctx.arc(point.x,point.y,outRadius,0,TWO_PI);
          ctx.strokeStyle=`rgba(255,204,177,${(1-progress)*.65})`;
          ctx.lineWidth=1.25*(1-progress)+.5;ctx.stroke();
          const smaller=11+progress*radius*.22;
          ctx.beginPath();ctx.arc(point.x,point.y,smaller,0,TWO_PI);
          ctx.strokeStyle=`rgba(246,174,145,${(1-progress)*.42})`;
          ctx.lineWidth=1;ctx.stroke();
          glow(ctx,point.x,point.y,26+progress*28,(1-progress)*.72);
        }
      }

      const hovered = named.find(item => item.id === hoveredId && item.z > -.10 && (filter === "all" || item.category === filter));
      if (hovered && !drag) {
        ctx.font = "600 12px system-ui, sans-serif";
        const w = Math.min(width - 20, ctx.measureText(hovered.name).width + 28);
        const x = Math.max(8, Math.min(width - w - 8, hovered.x - w / 2));
        const y = Math.max(8, hovered.y - 44);
        ctx.fillStyle = "rgba(19,19,24,0.95)";
        ctx.fillRect(x,y,w,30);
        ctx.strokeStyle = "rgba(233,152,139,0.55)";
        ctx.strokeRect(x,y,w,30);
        ctx.fillStyle = "#f8eee9";
        ctx.textBaseline = "middle";
        ctx.fillText(hovered.name,x+14,y+15);
        ctx.textBaseline = "alphabetic";
      }

      for (let i = 0; i < 2; i++) {
        const v = (reduced ? (i * 0.39 + 0.23) : (phase * (i ? -0.31 : 0.45) + i * 2.8)) % TWO_PI;
        const inclination = i ? -0.87 : 0.51;
        const traveler = project({
          x: Math.cos(v) * 1.11,
          y: Math.sin(v) * Math.sin(inclination) * 1.11,
          z: Math.sin(v) * Math.cos(inclination) * 1.11,
          weight: 1,
        }, angle * (i ? -0.37 : 0.55), pitch, cx, cy, radius);
        glow(ctx, traveler.x, traveler.y, 16, 0.7);
        ctx.fillStyle = "rgba(255,232,214,0.94)";
        ctx.beginPath();ctx.arc(traveler.x, traveler.y, 1.8, 0, TWO_PI);ctx.fill();
      }
    }

    function measure() {
      const bounds = root!.getBoundingClientRect();
      width = Math.max(1, Math.round(bounds.width));
      height = Math.max(1, Math.round(bounds.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 1.8);
      canvas!.width = Math.round(width * dpr);
      canvas!.height = Math.round(height * dpr);
      renderer.setTransform(dpr, 0, 0, dpr, 0, 0);
      render(performance.now());
    }

    function canRun() { return !stopped && !reduced && inView && !document.hidden; }
    function stop() {
      running = false;
      window.cancelAnimationFrame(raf);
      lastFrame = 0;
    }
    function tick(now: number) {
      if (!canRun()) { stop(); return; }
      if (!lastFrame) lastFrame = now;
      const dt = Math.min(now - lastFrame, 60);
      if (dt < 32) { raf = window.requestAnimationFrame(tick); return; }
      lastFrame = now;
      if (!drag) {
        if(focusTarget){
          const delta=Math.atan2(Math.sin(focusTarget.yaw-yaw),Math.cos(focusTarget.yaw-yaw));
          yaw+=delta*.12;
          tilt+=(focusTarget.tilt-tilt)*.1;
          if(Math.abs(delta)<.012&&Math.abs(tilt-focusTarget.tilt)<.012) focusTarget=null;
        }
        yaw += momentumYaw;
        tilt = Math.max(-1.15,Math.min(1.15,tilt + momentumTilt));
        momentumYaw *= .89;
        momentumTilt *= .86;
        if (Math.abs(momentumYaw)<.00015) momentumYaw=0;
        if (Math.abs(momentumTilt)<.00015) momentumTilt=0;
        // Autospin rests while a user is interacting, then resumes quietly.
        if (now - lastInteraction > 3800 && !activeRef.current && !showPersonalRef.current) { yaw += dt * .00009; phase += dt * .00008; }
        smoothX += (pointerX - smoothX) * .045;
        smoothY += (pointerY - smoothY) * .045;
      }
      render(now);
      raf = window.requestAnimationFrame(tick);
    }
    function sync() {
      if (canRun() && !running) {
        running = true;lastFrame = 0;raf = window.requestAnimationFrame(tick);
      } else if (!canRun() && running) {
        stop();render(performance.now());
      }
    }
    function pick(clientX: number, clientY: number) {
      const rect = canvas!.getBoundingClientRect();
      // A cinematic CSS transform can scale the canvas while opening. Convert
      // client coordinates back to canvas-local CSS pixels to prevent missed taps.
      const x = (clientX - rect.left) * (width / Math.max(1,rect.width));
      const y = (clientY - rect.top) * (height / Math.max(1,rect.height));
      const featured: OrbTapNode[] = screenNodes
        .filter(node => filterRef.current === "all" || GENESIS_MINDS.some(mind => mind.id === node.id && mind.category === filterRef.current))
        .map(node => ({id:node.id,x:node.x,y:node.y,z:node.z}));
      return resolveOrbTap({
        x,y,cx:width*.5,cy:height*.46,radius:Math.min(width*.4,height*.4),
        personal:personalScreen ? {...personalScreen,id:"your-star"} : null,
        featured,
        decorative:screenDots,
        coarsePointer:window.matchMedia("(pointer: coarse)").matches || width <= 430,
      });
    }
    function onDown(event: PointerEvent) {
      if (!event.isPrimary || event.button !== 0) return;
      focusTarget=null;
      drag={pointerId:event.pointerId,downX:event.clientX,downY:event.clientY,x:event.clientX,y:event.clientY,moved:false};
      lastInteraction=performance.now();
      hoveredId=null;
      momentumYaw=0;momentumTilt=0;
      canvas!.setPointerCapture(event.pointerId);
      canvas!.classList.add("vg-is-dragging");
    }
    function onMove(event: PointerEvent) {
      if (drag && event.pointerId === drag.pointerId) {
        const dx=event.clientX - drag.x;
        const dy=event.clientY - drag.y;
        drag.x=event.clientX;drag.y=event.clientY;
        if (Math.hypot(event.clientX-drag.downX,event.clientY-drag.downY)>8) drag.moved=true;
        if (drag.moved) {
          yaw += dx / Math.max(250,width) * 3.7;
          tilt = Math.max(-1.15,Math.min(1.15,tilt + dy / Math.max(250,height) * 3.2));
          momentumYaw = Math.max(-.075,Math.min(.075,dx / Math.max(250,width) * 2));
          momentumTilt = Math.max(-.05,Math.min(.05,dy / Math.max(250,height) * 1.9));
          if (reduced || !running) render(performance.now());
        }
        lastInteraction=performance.now();
        return;
      }
      if (event.pointerType === "touch") return;
      const rect = canvas!.getBoundingClientRect();
      pointerX = Math.max(-1,Math.min(1,((event.clientX - rect.left) / rect.width - .5)*2));
      pointerY = Math.max(-1,Math.min(1,((event.clientY - rect.top) / rect.height - .5)*2));
      const newHover=pick(event.clientX,event.clientY);
      if(newHover!==hoveredId){hoveredId=newHover;canvas!.classList.toggle("vg-has-mind-hover",!!newHover);if(reduced || !running)render(performance.now());}
    }
    function onUp(event:PointerEvent) {
      if (!drag || drag.pointerId!==event.pointerId) return;
      const pointer=drag;drag=null;
      lastInteraction=performance.now();
      canvas!.classList.remove("vg-is-dragging");
      if(canvas!.hasPointerCapture(event.pointerId))canvas!.releasePointerCapture(event.pointerId);
      if(!pointer.moved){
        const clicked=pick(event.clientX,event.clientY);
        if(clicked==="your-star"){setJourneyActive(false);setActiveId(null);setShowPersonal(true);}
        else if(clicked){setJourneyActive(false);setJourneyComplete(false);setShowPersonal(false);setActiveId(clicked);}
      }
      if(reduced || !running)render(performance.now());
    }
    function onCancel(event:PointerEvent) {
      if(drag?.pointerId!==event.pointerId)return;
      drag=null;momentumYaw=0;momentumTilt=0;
      canvas!.classList.remove("vg-is-dragging");
      if(canvas!.hasPointerCapture(event.pointerId))canvas!.releasePointerCapture(event.pointerId);
    }
    function pointerLeave() { pointerX=0;pointerY=0;hoveredId=null;canvas!.classList.remove("vg-has-mind-hover"); }
    function motionChange(event: MediaQueryListEvent) {
      reduced = event.matches;
      if(reduced){momentumYaw=0;momentumTilt=0;pointerX=0;pointerY=0;smoothX=0;smoothY=0;}
      sync();render(performance.now());
    }

    const observer = typeof IntersectionObserver !== "undefined"
      ? new IntersectionObserver(entries => {inView=!!entries[0]?.isIntersecting;sync();},{rootMargin:"140px"})
      : null;
    observer?.observe(root);
    const resizeObserver = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
    resizeObserver?.observe(root);
    canvas.addEventListener("pointerdown",onDown);
    canvas.addEventListener("pointermove",onMove);
    canvas.addEventListener("pointerup",onUp);
    canvas.addEventListener("pointercancel",onCancel);
    canvas.addEventListener("pointerleave",pointerLeave);
    document.addEventListener("visibilitychange", sync);
    media.addEventListener("change", motionChange);
    repaintRef.current=()=>render(performance.now());
    controlsRef.current={
      focusMind(id:string){
        const mind=GENESIS_MINDS.find(m=>m.id===id);
        if(!mind)return;
        const dot=SPHERE_DOTS[mind.dotIndex]!;
        const targetYaw=Math.atan2(-dot.x,dot.z);
        const projected=project(dot,yaw,tilt,width*.5,height*.46,Math.min(width*.40,height*.40));
        if(projected.z<.33) focusTarget={yaw:targetYaw,tilt:dot.y>0.35?.13:dot.y<-.35?-.13:0};
        momentumYaw=0;momentumTilt=0;lastInteraction=performance.now();
        selectionBurst={id,started:performance.now()};
        render(performance.now());
      },
      focusPersonal(){
        const star=personalRef.current;if(!star)return;
        const related=relatedGenesisMind(star);
        const anchor=SPHERE_DOTS[related.dotIndex]!;
        yaw=Math.atan2(-(anchor.x*.95-.095),anchor.z*.95+.12);
        tilt=anchor.y>0.3?.3:anchor.y<-.3?-.3:0;
        momentumYaw=0;momentumTilt=0;lastInteraction=performance.now();
        render(performance.now());
      },
      turn(direction:number){yaw += direction * .25;lastInteraction=performance.now();render(performance.now());},
      select(){const visible=screenNodes.filter(node=>node.z>0).sort((a,b)=>b.z-a.z);
        if(visible[0]){setJourneyActive(false);setShowPersonal(false);setActiveId(visible[0].id);}}
    };
    measure();sync();
    return () => {
      stopped=true;stop();
      observer?.disconnect();resizeObserver?.disconnect();
      canvas.removeEventListener("pointerdown",onDown);
      canvas.removeEventListener("pointermove",onMove);
      canvas.removeEventListener("pointerup",onUp);
      canvas.removeEventListener("pointercancel",onCancel);
      canvas.removeEventListener("pointerleave",pointerLeave);
      document.removeEventListener("visibilitychange", sync);
      media.removeEventListener("change", motionChange);
      controlsRef.current=null;repaintRef.current=null;
    };
  }, []);

  return (
    <div className="vg-orb-experience" id="genesis-minds">
      <div className="vg-orb-caption-top">
        <span>{ru ? "ГОЛОСА, ПОВЛИЯВШИЕ НА РЫНКИ" : "VOICES THAT SHAPED MARKETS"}</span>
        <small>{ru ? "Нажми на любую звезду · крути сферу пальцем" : "Tap any star · drag to rotate"}</small>
      </div>
      <div className="vg-orb-filters" role="group" aria-label={ru ? "Фильтр известных инвесторов" : "Filter market thinkers"}>
        {GENESIS_MIND_CATEGORIES.map(item=><button type="button" key={item.id}
          className={category===item.id?"vg-orb-filter is-active":"vg-orb-filter"}
          aria-pressed={category===item.id} onClick={()=>changeCategory(item.id)}>
          {ru?item.ru:item.en}
        </button>)}
      </div>
      <div className="vg-hero-orb vg-living-orb" ref={containerRef}
        role="group"
        aria-label={ru
          ? "Интерактивная художественная сфера с двенадцатью знаменитыми мыслителями. Не реальные участники Genesis."
          : "Interactive artistic sphere with twelve market thinkers. Not real Genesis participants."}>
        <div className="vg-living-backdrop" aria-hidden="true" />
        <canvas ref={canvasRef} className="vg-living-canvas" tabIndex={0}
          onKeyDown={event=>{
            if(event.key==="ArrowLeft"||event.key==="ArrowRight"){
              event.preventDefault();controlsRef.current?.turn(event.key==="ArrowLeft"?-1:1);
            }else if(event.key==="Enter"||event.key===" "){
              event.preventDefault();controlsRef.current?.select();
            }
          }}
          aria-label={ru?"Перетаскивай мышкой или пальцем для вращения. Стрелки поворачивают сферу, Enter открывает ближайшую звезду.":"Drag with mouse or finger to rotate. Arrow keys turn the sphere; Enter opens a nearby star."}/>
        <div className="vg-orb-caption" aria-hidden="true">
          <span>VETO / GENESIS</span>
          <strong>THE FIRST 10,000</strong>
          <small>CONCEPT VISUAL · NO PAID MEMBERS</small>
        </div>
      </div>
      <div className="vg-your-star-discovery">
        <span className="vg-your-star-emoji"><Sparkles size={19}/></span>
        <div className="vg-your-star-text"><strong>{personalStar?(ru?"Твоя звезда появилась":"Your star is here"):(ru?"А где будет твоя звезда?":"Where will your star appear?")}</strong>
          <span>{personalStar?(ru?"Локальная точка связана с одной из идей рынка.":"A private preview linked to an editorial market principle."):(ru?"Напиши свою мысль и посмотри, с кем она перекликается.":"Write a thought and discover an editorial connection.")}</span>
        </div>
        {personalStar
          ? <button type="button" onClick={()=>{setJourneyActive(false);setActiveId(null);setShowPersonal(true)}}>{ru?"Посмотреть":"View star"}</button>
          : <a href="#genesis-create">{ru?"Создать":"Create"}</a>}
      </div>
      <section className="vg-orb-pathway" aria-label={ru ? "Маршрут трёх идей" : "Three ideas guided journey"}>
        <div className="vg-pathway-heading">
          <div className="vg-pathway-identity">
            <span className="vg-pathway-icon"><Compass size={17}/></span>
            <div>
              <span className="vg-pathway-kicker">THE THREE PRINCIPLES / 01–03</span>
              <strong>{journeyComplete ? (ru ? "Теперь очередь твоей мысли" : "Now it's your turn")
                : (ru ? "Три идеи, которые меняют решения" : "Three ideas that change decisions")}</strong>
              <small>{journeyComplete ? (ru ? "Оставь свой принцип среди звёзд" : "Add your own thought to the constellation")
                : (ru ? "Риск. Терпение. Суждение." : "Risk. Patience. Judgment.")}</small>
            </div>
          </div>
          {journeyComplete
            ? <a href="#genesis-create" className="vg-pathway-start">{ru ? "Моя звезда" : "My star"}<ArrowRight size={16}/></a>
            : <button type="button" className="vg-pathway-start" onClick={journeyActive ? resumeJourney : startJourney}>
                {journeyActive ? (ru ? "Продолжить" : "Continue") : (ru ? "Исследовать" : "Discover")}
                <ArrowRight size={16}/>
              </button>}
        </div>
        <div className="vg-pathway-steps" aria-label={ru ? "Этапы путешествия" : "Journey chapters"}>
          {GENESIS_GUIDED_PATH.map((step,index)=><button key={step.id} type="button"
            className={journeyActive && journeyStep===index ? "vg-pathway-step is-active" : "vg-pathway-step"}
            aria-label={step.chapter + " " + step.topic[ru?"ru":"en"]}
            aria-current={journeyActive && journeyStep===index ? "step" : undefined}
            onClick={() => {
              filterRef.current="all";setCategory("all");setShowPersonal(false);
              setJourneyActive(true);setJourneyComplete(false);setJourneyStep(index);setActiveId(step.id);
            }}>
            <span>{step.chapter}</span><strong>{step.topic[ru?"ru":"en"]}</strong>
          </button>)}
        </div>
      </section>
      <div className="vg-orb-tap-guide vg-orb-tap-guide-compact">
        <span><MousePointerClick size={15}/>{ru ? "Нажми на любую звезду — откроется мысль" : "Tap any star to reveal a thought"}</span>
        <button type="button" onClick={() => {
          const next = availableMinds.find(mind=>mind.id!==activeId) ?? availableMinds[0];
          if(next){stopJourney();setShowPersonal(false);setActiveId(next.id);}
        }}><Sparkles size={14}/>{ru ? "Случайная мысль" : "Another thought"}</button>
      </div>
      <div className="vg-orb-bottom">
        <button type="button" className="vg-orb-archive-toggle" aria-expanded={archiveOpen}
          aria-controls="vg-orb-archive-minds" onClick={()=>setArchiveOpen(open=>!open)}>
          <span>{ru ? "АРХИВ 12 МЫСЛИТЕЛЕЙ" : "THE ARCHIVE · 12 THINKERS"}</span>
          <ChevronDown size={17} className={archiveOpen?"is-open":""}/>
        </button>
        {archiveOpen&&<div id="vg-orb-archive-minds" className="vg-orb-mind-list">
          {availableMinds.map(mind=><button type="button" key={mind.id}
            className={activeId===mind.id?"is-active":""} onClick={()=>{stopJourney();setShowPersonal(false);setActiveId(mind.id);}}>
            <span className="vg-orb-chip-dot"/>{mind.name}
          </button>)}
        </div>}
      </div>
      {showPersonal&&personalStar&&<GenesisPersonalInsight star={personalStar} ru={ru} onClose={closePersonal}/>}
      {selectedMind&&<GenesisOrbInsightCard
        mind={selectedMind} ru={ru} index={journeyActive?journeyStep:(selectedIndex<0?0:selectedIndex)} total={journeyActive?GENESIS_GUIDED_PATH.length:availableMinds.length}
        onClose={closeMind} onPrev={()=>cycleMind(-1)} onNext={()=>cycleMind(1)}
      />}
      <p className="vg-orb-editorial-note">{ru
        ? "Исторические фигуры представлены через редакционные пересказы принципов, не дословные цитаты и не реальных участников VETO."
        : "Historical thinkers appear through editorial interpretations, not verbatim quotes or actual VETO members."}</p>
    </div>
  );
}
