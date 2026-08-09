import { cn } from "@/lib/utils";

/** Moneyset mark: a bounded aperture — capital held inside a defined risk boundary. */
export function MoneysetMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn("size-7", className)} aria-hidden="true">
      <rect x="2" y="2" width="28" height="28" rx="8" fill="var(--surface-2)" stroke="var(--hairline)" />
      <path
        d="M8 22V10l8 7 8-7v12"
        fill="none"
        stroke="var(--primary)"
        strokeWidth="2.2"
        strokeLinecap="square"
        strokeLinejoin="miter"
      />
      <rect x="8" y="24.4" width="16" height="1.8" rx="0.9" fill="var(--pos)" />
    </svg>
  );
}

export function Wordmark({
  className,
  pro = true,
  size = "md",
}: {
  className?: string;
  pro?: boolean;
  size?: "sm" | "md" | "lg";
}) {
  const sizes = { sm: "text-sm", md: "text-base", lg: "text-2xl" }[size];
  return (
    <span className={cn("flex items-center gap-2", className)}>
      <MoneysetMark className={size === "lg" ? "size-9" : "size-7"} />
      <span className={cn("font-semibold tracking-[0.16em] uppercase", sizes)}>
        Moneyset
        {pro ? <span className="ml-1 text-primary">.pro</span> : null}
      </span>
    </span>
  );
}