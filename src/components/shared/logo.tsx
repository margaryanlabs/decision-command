import { cn } from "@/lib/utils";

/** VETO mark: two opposing decision vectors held inside a risk aperture. */
export function VetoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={cn("size-8", className)} aria-hidden="true">
      <rect x="1" y="1" width="38" height="38" rx="11" fill="var(--surface)" stroke="var(--hairline)" />
      <path d="M8.5 11.5 19.7 29 15 29 6.8 16.1Z" fill="var(--foreground)" />
      <path d="M31.5 11.5 20.3 29H25l8.2-12.9Z" fill="var(--primary)" />
      <path d="M18.25 22.3h3.5" stroke="var(--background)" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

export const MoneysetMark = VetoMark;

export function Wordmark({
  className,
  pro = false,
  size = "md",
}: {
  className?: string;
  pro?: boolean;
  size?: "sm" | "md" | "lg";
}) {
  const sizes = { sm: "text-sm", md: "text-base", lg: "text-2xl" }[size];
  return (
    <span className={cn("flex items-center gap-2.5", className)}>
      <VetoMark className={size === "lg" ? "size-10" : "size-8"} />
      <span className={cn("font-semibold tracking-[0.24em] uppercase", sizes)}>
        VETO{pro ? <span className="ml-1 text-primary">TRADE</span> : null}
      </span>
    </span>
  );
}
