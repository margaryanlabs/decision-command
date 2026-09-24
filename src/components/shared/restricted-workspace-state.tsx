import { LockKeyhole } from "lucide-react";
import { Panel } from "@/components/shared/primitives";

export function RestrictedWorkspaceState({
  title,
  message,
  error,
  diagnosticsLabel = "Technical diagnostics",
}: {
  title: string;
  message: string;
  error?: string | null;
  diagnosticsLabel?: string;
}) {
  return (
    <Panel>
      <div className="py-8 text-center sm:py-10">
        <span className="mx-auto grid size-11 place-items-center rounded-2xl border border-primary/20 bg-primary/[.055] text-primary">
          <LockKeyhole className="size-4.5" />
        </span>
        <h2 className="mt-4 text-lg font-semibold">{title}</h2>
        <p className="mx-auto mt-2 max-w-xl text-xs leading-5 text-muted-foreground">{message}</p>
        {error ? (
          <details className="workspace-disclosure mx-auto mt-5 max-w-2xl text-left">
            <summary>{diagnosticsLabel}</summary>
            <pre className="mt-3 overflow-x-auto whitespace-pre-wrap break-words rounded-xl border border-white/[.07] bg-black/30 p-3 text-[10px] leading-5 text-muted-foreground">
              {error}
            </pre>
          </details>
        ) : null}
      </div>
    </Panel>
  );
}
