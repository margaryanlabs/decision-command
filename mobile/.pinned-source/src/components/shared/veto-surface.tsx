import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function VetoSurface({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn("veto-surface relative overflow-hidden", className)}>
      <div className="veto-orbit veto-orbit-a" aria-hidden="true" />
      <div className="veto-orbit veto-orbit-b" aria-hidden="true" />
      <div className="veto-scanline" aria-hidden="true" />
      <div className="relative z-10">{children}</div>
    </div>
  );
}
