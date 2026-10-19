import { useEffect, useRef } from "react";
import "./veto-genesis-orb.css";

type Dot3 = { x: number; y: number; z: number; weight: number };
type ProjectedDot = { x: number; y: number; z: number; weight: number };
const TWO_PI = Math.PI * 2;
const NUM_DOTS = 280;

// Deterministic *illustrative* lights, not participant counts or customer data.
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

export function GenesisLivingOrb({ ru }: { ru: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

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
    let pointerX = 0;
    let pointerY = 0;
    let smoothX = 0;
    let smoothY = 0;

    function render(now: number) {
      const ctx = renderer;
      const cx = width * 0.5;
      const cy = height * 0.46;
      const radius = Math.min(width * 0.40, height * 0.40);
      const yaw = -0.52 + phase + smoothX * 0.32;
      const tilt = -0.21 + Math.sin(phase * 0.75) * 0.08 + smoothY * 0.23;
      ctx.clearRect(0, 0, width, height);

      // A restrained warm halo. Drawn on the canvas rather than layered CSS filters.
      const atmosphere = ctx.createRadialGradient(cx, cy, radius * 0.08, cx, cy, radius * 1.65);
      atmosphere.addColorStop(0, "rgba(170,68,63,0.075)");
      atmosphere.addColorStop(0.48, "rgba(179,87,73,0.045)");
      atmosphere.addColorStop(1, "rgba(170,74,64,0)");
      ctx.fillStyle = atmosphere;
      ctx.fillRect(0, 0, width, height);

      const sphere = ctx.createRadialGradient(cx - radius * 0.30, cy - radius * 0.26, radius * 0.06, cx, cy, radius * 1.14);
      sphere.addColorStop(0, "rgba(207,121,108,0.105)");
      sphere.addColorStop(0.56, "rgba(65,40,43,0.065)");
      sphere.addColorStop(0.94, "rgba(10,12,17,0.35)");
      sphere.addColorStop(1, "rgba(0,0,0,0)");
      ctx.beginPath();
      ctx.arc(cx, cy, radius * 1.03, 0, TWO_PI);
      ctx.fillStyle = sphere;
      ctx.fill();

      // Slow great-circle orbits make the construction feel spatial rather than like spinning wallpaper.
      for (let orbit = 0; orbit < 2; orbit++) {
        const inclination = orbit === 0 ? 0.51 : -0.87;
        for (let t = 0; t < 120; t++) {
          const a = (t / 120) * TWO_PI;
          const b = ((t + 1) / 120) * TWO_PI;
          const orbitPoint = (angle: number): Dot3 => ({
            x: Math.cos(angle) * 1.11,
            y: Math.sin(angle) * Math.sin(inclination) * 1.11,
            z: Math.sin(angle) * Math.cos(inclination) * 1.11,
            weight: 1,
          });
          const p1 = project(orbitPoint(a), yaw * (orbit === 0 ? 0.55 : -0.37), tilt, cx, cy, radius);
          const p2 = project(orbitPoint(b), yaw * (orbit === 0 ? 0.55 : -0.37), tilt, cx, cy, radius);
          ctx.strokeStyle = `rgba(222,154,141,${p1.z > 0 ? 0.22 : 0.06})`;
          ctx.lineWidth = 0.85;
          ctx.beginPath();
          ctx.moveTo(p1.x, p1.y);
          ctx.lineTo(p2.x, p2.y);
          ctx.stroke();
        }
      }

      const dots = SPHERE_DOTS.map(dot => project(dot, yaw, tilt, cx, cy, radius));

      // Constellations are purely decorative and cannot be mistaken for active members.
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

      // Far points first, foreground points last; dots brighten as they rotate into view.
      dots.sort((a, b) => a.z - b.z);
      for (let i = 0; i < dots.length; i++) {
        const dot = dots[i]!;
        const front = Math.max(0, (dot.z + 1) / 2);
        const twinkle = reduced ? 1 : 0.87 + 0.13 * Math.sin(now * 0.0011 + i * 1.37);
        const alpha = (0.11 + front * front * 0.72) * twinkle;
        const dotRadius = (0.7 + front * 1.35) * dot.weight * (width < 380 ? 0.8 : 1);
        if (front > 0.65 && dot.weight > 1.5) glow(ctx, dot.x, dot.y, dotRadius * 6.5, 0.35 * front);
        ctx.fillStyle = `rgba(255,210,193,${alpha})`;
        ctx.beginPath();
        ctx.arc(dot.x, dot.y, dotRadius, 0, TWO_PI);
        ctx.fill();
      }

      // Rare light travelers sweep across the two orbits; static in reduced-motion mode.
      for (let i = 0; i < 2; i++) {
        const v = (reduced ? (i * 0.39 + 0.23) : (phase * (i ? -0.31 : 0.45) + i * 2.8)) % TWO_PI;
        const inclination = i ? -0.87 : 0.51;
        const traveler = project({
          x: Math.cos(v) * 1.11,
          y: Math.sin(v) * Math.sin(inclination) * 1.11,
          z: Math.sin(v) * Math.cos(inclination) * 1.11,
          weight: 1,
        }, yaw * (i ? -0.37 : 0.55), tilt, cx, cy, radius);
        glow(ctx, traveler.x, traveler.y, 16, 0.7);
        ctx.fillStyle = "rgba(255,232,214,0.94)";
        ctx.beginPath();
        ctx.arc(traveler.x, traveler.y, 1.8, 0, TWO_PI);
        ctx.fill();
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

    function canRun() {
      return !stopped && !reduced && inView && !document.hidden;
    }

    function stop() {
      running = false;
      window.cancelAnimationFrame(raf);
      lastFrame = 0;
    }

    function tick(now: number) {
      if (!canRun()) { stop(); return; }
      if (!lastFrame) lastFrame = now;
      const dt = Math.min(now - lastFrame, 60);
      // Throttle to around 30fps; avoid waking the GPU at 120Hz on mobile.
      if (dt < 32) { raf = window.requestAnimationFrame(tick); return; }
      lastFrame = now;
      phase += dt * 0.000105; // One slow revolution approximately every 60 seconds.
      smoothX += (pointerX - smoothX) * 0.055;
      smoothY += (pointerY - smoothY) * 0.055;
      render(now);
      raf = window.requestAnimationFrame(tick);
    }

    function sync() {
      if (canRun() && !running) {
        running = true;
        lastFrame = 0;
        raf = window.requestAnimationFrame(tick);
      } else if (!canRun() && running) {
        stop();
        render(performance.now());
      }
    }

    function pointerMove(event: PointerEvent) {
      if (event.pointerType === "touch") return;
      const rect = root!.getBoundingClientRect();
      pointerX = Math.max(-1, Math.min(1, ((event.clientX - rect.left) / rect.width - 0.5) * 2));
      pointerY = Math.max(-1, Math.min(1, ((event.clientY - rect.top) / rect.height - 0.5) * 2));
    }
    function pointerLeave() { pointerX = 0; pointerY = 0; }
    function motionChange(event: MediaQueryListEvent) {
      reduced = event.matches;
      if (reduced) {
        phase = 0;
        smoothX = 0;
        smoothY = 0;
      }
      sync();
    }

    const observer = typeof IntersectionObserver !== "undefined"
      ? new IntersectionObserver((entries) => {
        inView = !!entries[0]?.isIntersecting;
        sync();
      }, { rootMargin: "140px" })
      : null;
    observer?.observe(root);
    const resizeObserver = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
    resizeObserver?.observe(root);
    root.addEventListener("pointermove", pointerMove, { passive: true });
    root.addEventListener("pointerleave", pointerLeave);
    document.addEventListener("visibilitychange", sync);
    media.addEventListener("change", motionChange);
    measure();
    sync();
    return () => {
      stopped = true;
      stop();
      observer?.disconnect();
      resizeObserver?.disconnect();
      root.removeEventListener("pointermove", pointerMove);
      root.removeEventListener("pointerleave", pointerLeave);
      document.removeEventListener("visibilitychange", sync);
      media.removeEventListener("change", motionChange);
    };
  }, []);

  return (
    <div className="vg-hero-orb vg-living-orb" ref={containerRef}
      role="img"
      aria-label={ru
        ? "Анимированная художественная сфера из светящихся точек. Это концепт, не реальные участники."
        : "An animated artistic sphere of lights. Concept visual, not real participants."}>
      <div className="vg-living-backdrop" aria-hidden="true" />
      <canvas ref={canvasRef} className="vg-living-canvas" aria-hidden="true" />
      <div className="vg-orb-caption" aria-hidden="true">
        <span>VETO / GENESIS</span>
        <strong>THE FIRST 10,000</strong>
        <small>CONCEPT VISUAL · NO PAID MEMBERS</small>
      </div>
    </div>
  );
}
