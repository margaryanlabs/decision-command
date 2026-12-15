import { VetoMark } from "@/components/shared/logo";
export function Pulse({ state }: { state: string }) {
  return (
    <div className="g-pulse" aria-hidden data-state={state}>
      <svg viewBox="0 0 520 320">
        <g transform="translate(260 160)">
          {Array.from({ length: 64 }, (_, i) => (
            <ellipse
              key={i}
              rx={136 + 28 * Math.sin(i * 0.1)}
              ry={80 + 15 * Math.cos(i * 0.15)}
              fill="none"
              stroke={i === 8 ? "#94304a" : "#d9deea"}
              strokeWidth={i === 8 ? 2 : 0.6}
              opacity={i === 8 ? 1 : 0.13 + i * 0.005}
              transform={"rotate(" + i * 2.82 + ")"}
            />
          ))}
        </g>
      </svg>
      <VetoMark />
    </div>
  );
}
