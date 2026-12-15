import { useEffect, useRef, useState, Component, type ReactNode, Suspense } from "react";
import { ArrowUpRight, ArrowRight, X } from "lucide-react";
import { useG } from "./context";
import { Wordmark } from "@/components/shared/logo";
export function Logo() {
  return <Wordmark className="g-logo" size="lg" />;
}
type Action = {
  children: ReactNode;
  primary?: boolean;
  plain?: boolean;
  onClick?: () => void;
  href?: string;
  disabled?: boolean;
  download?: string;
};
export function Action({ children, onClick, href, primary, plain, disabled, download }: Action) {
  const { url } = useG();
  const style = "g-action" + (primary ? " g-primary" : plain ? " g-text" : "");
  const body = (
    <>
      {children}
      {href && !href.startsWith("#") ? (
        <ArrowUpRight aria-hidden size={17} />
      ) : (
        <ArrowRight aria-hidden size={17} />
      )}
    </>
  );
  return href ? (
    <a className={style} href={url(href)} download={download} onClick={onClick}>
      {body}
    </a>
  ) : (
    <button className={style} onClick={onClick} disabled={disabled}>
      {body}
    </button>
  );
}

export function Scene({
  id,
  num,
  kicker,
  title,
  intro,
  children,
  style = "",
}: {
  id: string;
  num: string;
  kicker: string;
  title: string;
  intro?: string;
  children: ReactNode;
  style?: string;
}) {
  return (
    <section
      className={"g-scene " + style}
      id={id}
      data-scene={num}
      aria-labelledby={id + "-heading"}
    >
      <div className="g-wrap">
        <div className="g-heading">
          <div className="g-kicker">
            <span>{num}</span>
            {kicker}
          </div>
          <h2 id={id + "-heading"}>{title}</h2>
          {intro && <p>{intro}</p>}
        </div>
        {children}
      </div>
    </section>
  );
}
export function Choices({
  name,
  items,
  value,
  select,
}: {
  name: string;
  items: readonly string[];
  value: number;
  select: (i: number) => void;
}) {
  return (
    <div className="g-tabs" role="group" aria-label={name}>
      {items.map((item, i) => (
        <button key={item} aria-pressed={i === value} onClick={() => select(i)}>
          {item}
        </button>
      ))}
    </div>
  );
}

export function Modal({
  title,
  children,
  close,
  style = "",
}: {
  title: string;
  children: ReactNode;
  close: () => void;
  style?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const { t } = useG();
  useEffect(() => {
    const dlg = ref.current!,
      prev = document.body.style.overflow;
    const trigger = document.activeElement;
    dlg.showModal();
    document.body.style.overflow = "hidden";
    return () => {
      dlg.close();
      if (trigger instanceof HTMLElement) trigger.focus({ preventScroll: true });
      document.body.style.overflow = prev;
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className={"g-modal " + style}
      aria-label={title}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div>
        <div className="g-row">
          <strong>{title}</strong>
          <button className="g-icon" onClick={close} aria-label={t("Close", "Закрыть")}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

class DemoBoundary extends Component<{ children: ReactNode; fallback: ReactNode }> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

export function Deferred({ children, label }: { children: ReactNode; label: string }) {
  const host = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  const { t } = useG();
  useEffect(() => {
    if (!window.IntersectionObserver) {
      setReady(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          io.disconnect();
          setReady(true);
        }
      },
      { rootMargin: "360px" },
    );
    io.observe(host.current!);
    return () => io.disconnect();
  }, []);
  const wait = (
    <div className="g-wait" role="status">
      {label} · {t("Loading chart…", "Загружаем график…")}
    </div>
  );
  return (
    <div ref={host} className="g-defer">
      {ready ? (
        <DemoBoundary
          fallback={
            <div className="g-wait" role="alert">
              {t("The chart is unavailable.", "График недоступен.")}
              <Action onClick={() => location.reload()}>{t("Reload", "Перезагрузить")}</Action>
            </div>
          }
        >
          <Suspense fallback={wait}>{children}</Suspense>
        </DemoBoundary>
      ) : (
        wait
      )}
    </div>
  );
}
