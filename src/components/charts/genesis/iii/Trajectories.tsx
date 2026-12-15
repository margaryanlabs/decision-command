import { useEffect, useRef } from "react";

// Render the engraved surface once at the actual layout size. Only the narrow
// signal moves. Its arc and the observation points share the same coordinates.
function engrave(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const { width, height } = canvas.getBoundingClientRect();
  if (!width || !height) return;
  const weak = navigator.hardwareConcurrency <= 4;
  const scale = Math.min(devicePixelRatio, weak ? 1.25 : 2, 3000 / width);
  canvas.width = width * scale;
  canvas.height = height * scale;
  ctx.scale(canvas.width / 1500, canvas.height / 900);
  let seed = 138;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  function glow(x: number, y: number, r: number, alpha: number) {
    const g = ctx!.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, "rgba(203,211,222," + alpha + ")");
    g.addColorStop(1, "rgba(138,148,164,0)");
    ctx!.fillStyle = g;
    ctx!.fillRect(x - r, y - r, r * 2, r * 2);
  }
  glow(1325, 348, 445, 0.12);
  glow(964, 650, 310, 0.09);
  ctx.globalCompositeOperation = "lighter";
  for (let i = 0; i < 4300; i++) {
    const x = rand() * 1540,
      y = rand() * 850;
    const s = 0.38 + rand() ** 4 * 1.5;
    ctx.fillStyle = "rgba(203,211,227," + (0.04 + rand() ** 3 * 0.46) + ")";
    ctx.fillRect(x, y, s, s);
  }
  // Multiple slices of a folded surface with non-linear spacing at the crests.
  const density = weak ? 168 : 246;
  for (let i = 0; i <= density; i++) {
    const u = i / density,
      a = Math.sin(u * Math.PI),
      b = Math.cos(u * Math.PI);
    const d = 1 - Math.cos(u * Math.PI * 0.5);
    const g = ctx.createLinearGradient(0, 0, 1500, 0);
    const light =
      (0.18 + 0.34 * (0.5 + 0.5 * Math.cos(18 * u)) ** 3 + rand() * 0.18) * (weak ? 1.24 : 1);
    for (const [stop, factor] of [
      [0, 0.06],
      [0.34, 0.16],
      [0.5, 0.54],
      [0.62, 1],
      [0.7, 0.27],
      [0.81, 0.99],
      [0.9, 0.53],
      [1, 0.86],
    ] as const)
      g.addColorStop(stop, "rgba(187,194,206," + light * factor + ")");
    ctx.strokeStyle = g;
    ctx.lineWidth = i % 13 === 0 ? 1 : 0.53;
    ctx.beginPath();
    ctx.moveTo(-30, 785 + 150 * b);
    ctx.bezierCurveTo(
      303,
      525 + 365 * u,
      531 + 94 * a,
      816 - 225 * u - 72 * a,
      773 + 143 * d,
      593 + 112 * a - 114 * u,
    );
    ctx.bezierCurveTo(
      1040 + 80 * a,
      347 + 443 * a,
      1055 + 305 * d,
      180 + 550 * d,
      1283 + 124 * d,
      205 + 500 * d,
    );
    ctx.bezierCurveTo(1415 + 123 * a, 219 + 451 * d, 1475, 370 + 240 * b, 1570, 281 + 207 * b);
    ctx.stroke();
    if (i % 3 === 0) {
      ctx.setLineDash([0.7, 4 + rand() * 3]);
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }
  for (let j = 0; j < 96; j++) {
    const u = j / 96;
    ctx.strokeStyle = "rgba(201,209,224," + (0.06 + rand() * 0.25) + ")";
    ctx.lineWidth = j % 9 ? 0.54 : 1;
    ctx.beginPath();
    ctx.moveTo(-30, 618 + u * 421);
    ctx.bezierCurveTo(375, 478 + 661 * u, 526, 930 - 279 * u, 851, 590 + u * 112);
    ctx.bezierCurveTo(1090, 340 + 393 * u, 1293, 519 + 468 * u, 1560, 109 + 564 * u);
    ctx.stroke();
  }
}

export function Trajectories() {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = canvas.current!;
    const observer = new ResizeObserver(() => engrave(el));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  const signal = "M-30 792C330 496 527 877 824 599S1149 458 1274 366S1411 243 1550 255";
  return (
    <div className="g-field" aria-hidden="true">
      <canvas ref={canvas} />
      <svg viewBox="0 0 1500 900" preserveAspectRatio="none">
        <defs>
          <radialGradient id="g-glint">
            <stop stopColor="#fff" />
            <stop offset=".09" stopColor="#eaeef4" stopOpacity=".8" />
            <stop offset=".3" stopColor="#aeb7cb" stopOpacity=".25" />
            <stop offset="1" stopColor="#aaafbe" stopOpacity="0" />
          </radialGradient>
        </defs>
        <g stroke="#a4a7b3" opacity=".32" fill="none" strokeWidth=".7">
          <path d="M534 900C769 825 1056 121 1498 152M488 843Q961 301 1520 647M437 534Q978 132 1520 756M538 900C926 667 1187 789 1530 160" />
          <path
            strokeDasharray="2 6"
            d="M900 900V229M1090 900V110M1315 900V70M557 492H1500M437 664H1500"
          />
          <path d="M630 838C1019 739 1128 157 1500 110" strokeDasharray="2 5" />
        </g>
        <path d={signal} fill="none" stroke="#681a2b" strokeWidth="3" />
        <path
          className="g-trace"
          d={signal}
          pathLength="1"
          fill="none"
          stroke="#bd465b"
          strokeWidth="1.6"
        />
        {[
          [900, 530],
          [1090, 421],
          [1315, 334],
          [900, 664],
          [1090, 492],
          [1315, 664],
          [1315, 492],
          [1090, 223],
          [1435, 519],
          [794, 731],
          [1194, 259],
          [1010, 602],
          [1382, 158],
        ].map(([x, y], i) => (
          <g key={i} transform={"translate(" + x + " " + y + ")"}>
            <path d="M-8 0H8M0 -8V8" stroke="#e6e8eb" opacity={i < 3 ? 1 : 0.65} strokeWidth=".9" />
            {(i < 3 || i > 8) && (
              <>
                <circle r={i < 3 ? 27 : 13} fill="url(#g-glint)" />
                <circle r={i < 3 ? 3.2 : 1.7} fill="#fff" />
              </>
            )}
            {i < 3 && (
              <circle r="10" stroke="#eee" fill="none" strokeOpacity=".55" strokeWidth=".8" />
            )}
          </g>
        ))}
      </svg>
    </div>
  );
}
