/**
 * HELIX Intelligence Nexus — isolated, illustrative landing scene.
 * Native WebGL2; no third-party runtime, private endpoints or execution effects.
 * Market values, trade outcomes and source connectivity are deliberately NOT simulated.
 */
import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, BrainCircuit, Database, Eye, Pause, Play, ShieldCheck, Workflow } from "lucide-react";
import { VetoHelixOriginalMark } from "./veto-helix-original-mark";
import "./veto-helix-intelligence-nexus.css";

type SceneStep = 0 | 1 | 2 | 3 | 4;
type Vertex = number[];
type RGB = readonly [number, number, number];
type LayerName = "world" | "orbits" | "helix" | "rungs" | "streams" | "firewall" | "memory" | "stars";
type Geometry = { name: LayerName; points: number[]; buffer?: WebGLBuffer | null; count?: number; mode: number };
const white: RGB = [0.96, 0.96, 0.98];
const silver: RGB = [0.51, 0.59, 0.65];
const burgundy: RGB = [0.65, 0.16, 0.29];
const ice: RGB = [0.42, 0.75, 0.84];
const amber: RGB = [0.93, 0.64, 0.31];
const mint: RGB = [0.46, 0.83, 0.69];
const sources = [
  [-2.55, 0.95, 0.55], [-2.32, -1.12, -0.24], [2.47, 1.05, -0.18],
  [2.57, -0.98, 0.5], [-0.34, 1.96, -1.08], [0.58, -1.91, -0.98],
] as const;

const chapters = [
  { id: "observe", title: ["Observe", "Наблюдение"], eyebrow: ["01 / OBSERVE", "01 / НАБЛЮДЕНИЕ"],
    desc: ["Market structure, exchange feeds and source freshness become evidence, not unquestioned signals.", "Рыночная структура, биржевые потоки и свежесть источников превращаются в проверяемые наблюдения."],
    trace: ["SOURCE → CONTEXT", "ИСТОЧНИК → КОНТЕКСТ"], Icon: Eye },
  { id: "reason", title: ["Reason", "Анализ"], eyebrow: ["02 / REASON", "02 / АНАЛИЗ"],
    desc: ["Regimes, competing hypotheses and invalidation conditions are evaluated before a decision.", "Режимы рынка, альтернативные гипотезы и условия отмены проверяются до принятия решения."],
    trace: ["CONTEXT → HYPOTHESIS", "КОНТЕКСТ → ГИПОТЕЗА"], Icon: BrainCircuit },
  { id: "protect", title: ["Protect", "Защита"], eyebrow: ["03 / RISK FIREWALL", "03 / КОНТРОЛЬ РИСКА"],
    desc: ["Independent risk gates can refuse an otherwise attractive setup. WAIT is a legitimate outcome.", "Независимые ограничения риска могут отклонить привлекательную идею. WAIT — полноценное решение."],
    trace: ["CHECK → WAIT / PASS", "ПРОВЕРКА → WAIT / PASS"], Icon: ShieldCheck },
  { id: "act", title: ["Act", "Действие"], eyebrow: ["04 / CONTROLLED EXECUTION", "04 / КОНТРОЛЬ ИСПОЛНЕНИЯ"],
    desc: ["Paper observations and separately authorized execution follow distinct, controlled paths.", "Paper-исследования и отдельно разрешённое торговое исполнение идут по разным контролируемым маршрутам."],
    trace: ["AUTHORITY → ACTION", "РАЗРЕШЕНИЕ → ДЕЙСТВИЕ"], Icon: Workflow },
  { id: "remember", title: ["Remember", "Память"], eyebrow: ["05 / DECISION MEMORY", "05 / ПАМЯТЬ РЕШЕНИЙ"],
    desc: ["The original thesis, evidence and measured outcome remain linked for review and future comparisons.", "Первоначальная гипотеза, доказательства и измеренный результат сохраняют связь для анализа следующих решений."],
    trace: ["OUTCOME → MEMORY", "РЕЗУЛЬТАТ → ПАМЯТЬ"], Icon: Database },
] as const;

function addSegment(out: number[], a: readonly number[], b: readonly number[], color: RGB) {
  out.push(a[0]!, a[1]!, a[2]!, ...color, b[0]!, b[1]!, b[2]!, ...color);
}
function addPoint(out: number[], a: readonly number[], color: RGB) {
  out.push(a[0]!, a[1]!, a[2]!, ...color);
}
function curvePoint(source: readonly number[], u: number): [number, number, number] {
  const bend = Math.sin(u * Math.PI);
  return [
    source[0]! * (1 - u) + 0.22 * bend * Math.sign(source[1]!),
    source[1]! * (1 - u) + 0.12 * bend,
    source[2]! * (1 - u) + 0.46 * bend,
  ];
}
function geometry(): Record<LayerName, number[]> {
  const result: Record<LayerName, number[]> = {
    world: [], orbits: [], helix: [], rungs: [], streams: [], firewall: [], memory: [], stars: [],
  };
  const line = (key: LayerName, a: readonly number[], b: readonly number[], color: RGB) =>
    addSegment(result[key], a, b, color);
  const n = 98;
  // A distant meridian/latitude globe, not a geographic connectivity claim.
  for (let longitude = 0; longitude < 13; longitude++) {
    const phi = longitude * Math.PI / 13;
    for (let i = 0; i < n; i++) {
      const sphere = (t: number) => {
        const y = Math.cos(t) * 1.85;
        const ring = Math.sin(t) * 1.85;
        return [ring * Math.sin(phi), y, -1.17 + ring * Math.cos(phi)] as const;
      };
      line("world", sphere(i * Math.PI / n), sphere((i + 1) * Math.PI / n), silver);
    }
  }
  for (let latitude = -4; latitude <= 4; latitude++) {
    const elevation = latitude * Math.PI / 13;
    for (let i = 0; i < n; i++) {
      const circle = (t: number) =>
        [Math.cos(t) * Math.cos(elevation) * 1.85, Math.sin(elevation) * 1.85, -1.17 + Math.sin(t) * Math.cos(elevation) * 1.85] as const;
      line("world", circle(i * Math.PI * 2 / n), circle((i + 1) * Math.PI * 2 / n), silver);
    }
  }
  for (let ring = 0; ring < 3; ring++) {
    const radius = 1.85 + ring * 0.29;
    const p = (t: number) => {
      const x = Math.cos(t) * radius, y = Math.sin(t) * radius * (ring === 1 ? 0.55 : 0.78);
      return [x * Math.cos(ring * 0.45), y, -0.15 + x * Math.sin(ring * 0.45)] as const;
    };
    for (let i = 0; i < 180; i++)
      line("orbits", p(i * Math.PI / 90), p((i + 1) * Math.PI / 90), ring === 1 ? burgundy : silver);
  }
  const helixPos = (t: number, phase: number) =>
    [Math.cos(t * 3.35 + phase) * 0.61, t * 0.8, Math.sin(t * 3.35 + phase) * 0.61 + 0.68] as const;
  for (let i = 0; i < 200; i++) {
    const a = -1.8 + i * 3.6 / 200;
    const b = -1.8 + (i + 1) * 3.6 / 200;
    line("helix", helixPos(a, 0), helixPos(b, 0), white);
    line("helix", helixPos(a, Math.PI), helixPos(b, Math.PI), burgundy);
  }
  for (let i = 0; i <= 30; i++) {
    const t = -1.8 + i * 3.6 / 30;
    line("rungs", helixPos(t, 0), helixPos(t, Math.PI), silver);
  }
  for (const s of sources) {
    for (let i = 0; i < 60; i++) {
      const a = curvePoint(s, i / 60), b = curvePoint(s, (i + 1) / 60);
      line("streams", a, b, ice);
    }
    addPoint(result.stars, s, white);
  }
  for (let i = 0; i < 150; i++) {
    const t = i * Math.PI / 75;
    const r = 1.28 + 0.08 * Math.sin(8 * t);
    const p = (offset: number) => [r * Math.cos(t + offset), 0.09 * Math.sin(3 * (t + offset)), 0.68 + r * Math.sin(t + offset)] as const;
    line("firewall", p(0), p(Math.PI / 75), i % 7 === 0 ? amber : mint);
  }
  for (let k = 0; k < 9; k++) {
    const x = Math.cos(k * 2.4) * (1.1 + k * 0.105);
    const z = Math.sin(k * 2.4) * (1.1 + k * 0.105);
    const a = [x * 0.36, 0.12, z * 0.36 + 0.3];
    const b = [x, -0.24 + 0.11 * k, z];
    line("memory", a, b, ice);
    addPoint(result.stars, b, ice);
  }
  for (let i = 0; i < 220; i++) {
    const theta = i * 2.39996323;
    const y = 1 - (i / 219) * 2;
    const r = Math.sqrt(1 - y * y) * (2.35 + (i % 5) * 0.11);
    addPoint(result.stars, [Math.cos(theta) * r, y * 2.1, Math.sin(theta) * r - 0.48], i % 9 === 0 ? ice : silver);
  }
  return result;
}

const VERTEX = [
  "#version 300 es", "precision highp float;",
  "in vec3 aPosition; in vec3 aColor;",
  "uniform float uTime; uniform float uAspect; uniform float uSize; uniform vec2 uPointer;",
  "out vec3 vColor;",
  "void main(){",
  "  vec3 p=aPosition;",
  "  float angle=uTime*0.075 + uPointer.x*0.14;",
  "  float c=cos(angle), s=sin(angle);",
  "  p.xz=mat2(c,-s,s,c)*p.xz;",
  "  float tilt=0.18+uPointer.y*0.10;",
  "  p.yz=mat2(cos(tilt),-sin(tilt),sin(tilt),cos(tilt))*p.yz;",
  "  float perspective=3.65/(6.6-p.z);",
  "  gl_Position=vec4(p.x*perspective*1.45/uAspect, p.y*perspective*1.32, p.z/14.0, 1.0);",
  "  gl_PointSize=max(1.0, uSize*perspective);",
  "  vColor=aColor;",
  "}",
].join("\n");
const FRAGMENT = [
  "#version 300 es", "precision mediump float;",
  "in vec3 vColor; uniform float uOpacity; uniform float uIsPoint;",
  "out vec4 fragmentColor;",
  "void main(){",
  "  float fade=1.0;",
  "  if(uIsPoint>0.5){",
  "    float d=length(gl_PointCoord*2.0-1.0);",
  "    fade=1.0-smoothstep(0.22,1.0,d);",
  "    if(d>=1.0) discard;",
  "  }",
  "  fragmentColor=vec4(vColor,uOpacity*fade);",
  "}",
].join("\n");

function compile(gl: WebGL2RenderingContext, kind: number, source: string) {
  const shader = gl.createShader(kind);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) { gl.deleteShader(shader); return null; }
  return shader;
}

function HelixWebGL({ step, running }: { step: SceneStep; running: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const stage = useRef<SceneStep>(step);
  const runningRef = useRef(running);
  const pointer = useRef<[number, number]>([0, 0]);
  const paint = useRef<(() => void) | null>(null);
  useEffect(() => { stage.current = step; paint.current?.(); }, [step]);
  useEffect(() => { runningRef.current = running; }, [running]);

  useEffect(() => {
    const element = canvas.current!;
    if (!element) return;
    let gl: WebGL2RenderingContext | null = null;
    try { gl = element.getContext("webgl2", { alpha: true, antialias: true, depth: false, powerPreference: "low-power" }); }
    catch { return; }
    if (!gl) return;
    const ctx = gl;
    const vertex = compile(ctx, ctx.VERTEX_SHADER, VERTEX);
    const fragment = compile(ctx, ctx.FRAGMENT_SHADER, FRAGMENT);
    if (!vertex || !fragment) return;
    const program = ctx.createProgram();
    if (!program) return;
    ctx.attachShader(program, vertex); ctx.attachShader(program, fragment); ctx.linkProgram(program);
    if (!ctx.getProgramParameter(program, ctx.LINK_STATUS)) {
      ctx.deleteShader(vertex); ctx.deleteShader(fragment); ctx.deleteProgram(program); return;
    }
    const position = ctx.getAttribLocation(program, "aPosition");
    const color = ctx.getAttribLocation(program, "aColor");
    if (position < 0 || color < 0) return;
    const uniforms = {
      time: ctx.getUniformLocation(program, "uTime"),
      aspect: ctx.getUniformLocation(program, "uAspect"),
      size: ctx.getUniformLocation(program, "uSize"),
      pointer: ctx.getUniformLocation(program, "uPointer"),
      opacity: ctx.getUniformLocation(program, "uOpacity"),
      point: ctx.getUniformLocation(program, "uIsPoint"),
    };
    const data = geometry();
    const order: LayerName[] = ["world", "orbits", "streams", "memory", "firewall", "rungs", "helix", "stars"];
    const layers: Geometry[] = order.map(name => ({ name, points: data[name], mode: name === "stars" ? ctx.POINTS : ctx.LINES }));
    for (const layer of layers) {
      layer.buffer = ctx.createBuffer();
      if (!layer.buffer) continue;
      layer.count = layer.points.length / 6;
      ctx.bindBuffer(ctx.ARRAY_BUFFER, layer.buffer);
      ctx.bufferData(ctx.ARRAY_BUFFER, new Float32Array(layer.points), ctx.STATIC_DRAW);
    }
    const pulseBuffer = ctx.createBuffer();
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const mobile = window.matchMedia("(max-width: 700px)").matches;
    const maxFps = mobile ? 30 : 45;
    let raf = 0, visible = false, lastTime = 0, tick = 0, elapsed = 0, width = 1, height = 1;

    function resize() {
      const rect = element.getBoundingClientRect();
      width = Math.max(1, rect.width); height = Math.max(1, rect.height);
      const ratio = Math.min(window.devicePixelRatio || 1, mobile ? 1.45 : 1.8);
      element.width = Math.min(2304, Math.round(width * ratio));
      element.height = Math.min(1440, Math.round(height * ratio));
      ctx.viewport(0, 0, element.width, element.height);
      paint.current?.();
    }
    function bind(buffer: WebGLBuffer | null | undefined) {
      if (!buffer) return false;
      ctx.bindBuffer(ctx.ARRAY_BUFFER, buffer);
      ctx.vertexAttribPointer(position, 3, ctx.FLOAT, false, 24, 0);
      ctx.vertexAttribPointer(color, 3, ctx.FLOAT, false, 24, 12);
      return true;
    }
    function draw() {
      ctx.clearColor(0, 0, 0, 0); ctx.clear(ctx.COLOR_BUFFER_BIT);
      ctx.useProgram(program);
      ctx.enable(ctx.BLEND); ctx.blendFunc(ctx.SRC_ALPHA, ctx.ONE);
      ctx.enableVertexAttribArray(position); ctx.enableVertexAttribArray(color);
      ctx.uniform1f(uniforms.time, elapsed);
      ctx.uniform1f(uniforms.aspect, width / height);
      ctx.uniform2f(uniforms.pointer, pointer.current[0], pointer.current[1]);
      const focus = stage.current;
      const strength: Record<LayerName, number> = {
        world: focus === 0 ? 0.31 : 0.13,
        orbits: focus === 2 ? 0.59 : 0.29,
        streams: focus === 0 ? 0.52 : 0.18,
        helix: focus === 1 ? 0.94 : 0.74,
        rungs: focus === 1 ? 0.51 : 0.31,
        firewall: focus === 2 ? 0.81 : 0.12,
        memory: focus === 4 ? 0.76 : 0.11,
        stars: focus === 4 ? 0.75 : 0.48,
      };
      for (const layer of layers) {
        if (!layer.buffer || !layer.count || !bind(layer.buffer)) continue;
        ctx.uniform1f(uniforms.opacity, strength[layer.name]);
        ctx.uniform1f(uniforms.point, layer.mode === ctx.POINTS ? 1 : 0);
        ctx.uniform1f(uniforms.size, layer.name === "stars" ? (mobile ? 3.0 : 4.6) : 1);
        ctx.drawArrays(layer.mode, 0, layer.count);
      }
      if (pulseBuffer) {
        const pts: number[] = [];
        for (const source of sources) {
          for (let p = 0; p < (mobile ? 3 : 7); p++) {
            const u = (elapsed * (focus === 0 ? 0.32 : 0.18) + p / (mobile ? 3 : 7) + source[0] * 0.032) % 1;
            addPoint(pts, curvePoint(source, u < 0 ? u + 1 : u), focus === 2 ? amber : ice);
          }
        }
        ctx.bindBuffer(ctx.ARRAY_BUFFER, pulseBuffer);
        ctx.bufferData(ctx.ARRAY_BUFFER, new Float32Array(pts), ctx.DYNAMIC_DRAW);
        if (bind(pulseBuffer)) {
          ctx.uniform1f(uniforms.opacity, focus === 0 ? 0.97 : 0.48);
          ctx.uniform1f(uniforms.point, 1);
          ctx.uniform1f(uniforms.size, mobile ? 7 : 10);
          ctx.drawArrays(ctx.POINTS, 0, pts.length / 6);
        }
      }
    }
    paint.current = draw;
    function loop(now: number) {
      if (!visible || document.hidden) { raf = 0; return; }
      raf = requestAnimationFrame(loop);
      if (now - lastTime < 1000 / maxFps) return;
      const delta = lastTime ? Math.min((now - lastTime) / 1000, 0.06) : 0;
      lastTime = now;
      if (runningRef.current && !reduced) elapsed += delta;
      if (runningRef.current || tick++ === 0) draw();
      if (tick > 60) tick = 1;
    }
    function start() {
      if (!visible || document.hidden) return;
      lastTime = 0; draw();
      if (!reduced && !raf) raf = requestAnimationFrame(loop);
    }
    const intersection = new IntersectionObserver(([entry]) => {
      visible = Boolean(entry?.isIntersecting);
      if (visible) start();
      else { cancelAnimationFrame(raf); raf = 0; }
    }, { rootMargin: "110px 0px" });
    intersection.observe(element);
    const observer = new ResizeObserver(resize);
    observer.observe(element);
    const visibility = () => {
      if (document.hidden) { cancelAnimationFrame(raf); raf = 0; }
      else start();
    };
    document.addEventListener("visibilitychange", visibility);
    element.dataset["webgl"] = "ready";
    resize();
    return () => {
      cancelAnimationFrame(raf); intersection.disconnect(); observer.disconnect();
      document.removeEventListener("visibilitychange", visibility);
      paint.current = null;
      layers.forEach(layer => { if (layer.buffer) ctx.deleteBuffer(layer.buffer); });
      if (pulseBuffer) ctx.deleteBuffer(pulseBuffer);
      ctx.deleteProgram(program); ctx.deleteShader(vertex); ctx.deleteShader(fragment);
    };
  }, []);

  return <canvas ref={canvas} className="vn-core-webgl"
    aria-hidden="true" onPointerMove={event => {
      if (event.pointerType !== "mouse") return;
      const r = event.currentTarget.getBoundingClientRect();
      pointer.current = [((event.clientX - r.left) / r.width - 0.5) * 2, ((event.clientY - r.top) / r.height - 0.5) * 2];
    }} onPointerLeave={() => { pointer.current = [0, 0]; }}
  />;
}

export function VetoHelixIntelligenceNexus({ ru }: { ru: boolean }) {
  const [step, setStep] = useState<SceneStep>(0);
  const [playing, setPlaying] = useState(true);
  const [manual, setManual] = useState(false);
  const [visible, setVisible] = useState(false);
  const section = useRef<HTMLElement>(null);
  const reduced = useRef(false);
  useEffect(() => {
    reduced.current = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced.current) setPlaying(false);
    const root = section.current;
    if (!root) return;
    const observer = new IntersectionObserver(([entry]) => setVisible(Boolean(entry?.isIntersecting)), { rootMargin: "-10% 0px" });
    observer.observe(root);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (!playing || !visible || manual) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) setStep(prev => ((prev + 1) % chapters.length) as SceneStep);
    }, 5300);
    return () => window.clearInterval(timer);
  }, [playing, visible, manual]);
  const chapter = chapters[step];
  const index = ru ? 1 : 0;
  const select = (value: SceneStep) => { setStep(value); setManual(true); };
  return <section ref={section} id="inside-helix" className="vn-nexus vl-section"
    aria-labelledby="vn-nexus-title" data-nexus-stage={chapter.id}>
    <div className="vn-intro">
      <div>
        <p className="vn-eyebrow"><span className="vn-eyebrow-dot"/> VETO / HELIX PRIVATE <span className="vn-divider">/</span> INTELLIGENCE ARCHITECTURE</p>
        <h2 id="vn-nexus-title">{ru ? "Внутри интеллекта HELIX." : "Inside HELIX Intelligence."}</h2>
      </div>
      <p>{ru
        ? "От мировых рыночных данных до проверяемого решения: посмотрите, как связаны наблюдение, анализ, защита, действия и память."
        : "From market observations to accountable decisions: explore the connection between evidence, reasoning, risk, controlled action and memory."}</p>
    </div>
    <div className="vn-stage-shell">
      <div className="vn-stage-header">
        <div className="vn-mini-brand"><span className="vn-logo"><VetoHelixOriginalMark/></span><span>H E L I X <small>INTELLIGENCE NEXUS</small></span></div>
        <div className="vn-stage-state"><span className="vn-pulse"/> {ru ? "СИСТЕМНАЯ ВИЗУАЛИЗАЦИЯ" : "SYSTEM VISUALIZATION"} <span> / 0{step + 1}</span></div>
      </div>
      <div className="vn-theatre">
        <div className="vn-theatre-geometry" aria-hidden="true">
          <div className="vn-aura vn-aura-one"/><div className="vn-aura vn-aura-two"/>
          <HelixWebGL step={step} running={playing && visible}/>
          <svg className="vn-core-fallback" viewBox="0 0 620 480" aria-hidden="true">
            <circle cx="310" cy="240" r="145"/><circle cx="310" cy="240" r="192"/>
            <ellipse cx="310" cy="240" rx="236" ry="94" transform="rotate(-18 310 240)"/>
            <path d="M310 75 C462 116 186 181 310 240 S462 366 310 406 M310 75 C158 116 434 181 310 240 S158 366 310 406"/>
          </svg>
        </div>
        <div className="vn-telemetry vn-telemetry-left">
          <span>01 / INGESTION</span><strong>MARKET DATA</strong><small>{ru ? "Биржи · цена · объём" : "Venues · price · volume"}</small>
          <div className="vn-meter"><i/><i/><i/><i/><i/><i/><i/><i/><i/></div>
          <span>02 / CONTEXT</span><strong>REGIME ENGINE</strong><small>{ru ? "Структура · режим" : "Structure · regime"}</small>
        </div>
        <div className="vn-telemetry vn-telemetry-right">
          <span>03 / GOVERNANCE</span><strong>RISK FIREWALL</strong>
          <small className={step === 2 ? "vn-amber" : ""}>{step === 2 ? "WAIT / NO TRADE" : "LIMITS · EVIDENCE"}</small>
          <div className="vn-telemetry-rule"/>
          <span>04 / CONTINUITY</span><strong>DECISION MEMORY</strong><small>{ru ? "История · результат" : "Trace · outcome"}</small>
        </div>
        <div className="vn-focus-label"><span className="vn-focus-line"/><span>{chapter.trace[index]}</span></div>
        <div className="vn-theatre-footer"><span><i/> {ru ? "ИЛЛЮСТРАЦИЯ ПРОЦЕССА · НЕ ТОРГОВЫЙ СИГНАЛ" : "PROCESS ILLUSTRATION · NOT A TRADING SIGNAL"}</span><span>VETO / 01—05</span></div>
      </div>
      <div className="vn-control">
        <div className="vn-control-copy" id="vn-nexus-detail">
          <span>{chapter.eyebrow[index]}</span>
          <h3>{chapter.title[index]}</h3>
          <p>{chapter.desc[index]}</p>
        </div>
        <div className="vn-control-buttons" role="group" aria-label={ru ? "Этапы работы HELIX" : "HELIX processing stages"}>
          {chapters.map(({ id, title, Icon }, i) => <button key={id} type="button"
            className={i === step ? "is-selected" : ""} aria-pressed={i === step}
            aria-controls="vn-nexus-detail" onClick={() => select(i as SceneStep)}>
            <Icon aria-hidden="true" size={16}/><span>0{i + 1}</span><strong>{title[index]}</strong>
          </button>)}
        </div>
        <button type="button" className="vn-play" aria-label={playing ? (ru ? "Остановить анимацию" : "Pause animation") : (ru ? "Включить анимацию" : "Play animation")}
          aria-pressed={playing} onClick={() => { setPlaying(prev => !prev); setManual(false); }}>
          {playing ? <Pause size={16} aria-hidden="true"/> : <Play size={16} aria-hidden="true"/>}
        </button>
      </div>
    </div>
    <div className="vn-outro">
      <p>{ru ? "Важен не каждый сигнал. Важно каждое обоснованное решение." : "Not every signal deserves action. Every decision deserves evidence."}</p>
      <a href="#veto-helix">{ru ? "Исследовать HELIX Private" : "Explore HELIX Private"} <ArrowUpRight size={17} aria-hidden="true"/></a>
    </div>
  </section>;
}
