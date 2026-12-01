import { Component, type ReactNode } from "react";

/** Recover the renderer without losing the parent's market, drawings or replay.
 * Source failures have their own explicit state; this catches render failures. */
export class VetoChartsErrorBoundary extends Component<
  {
    children: ReactNode;
    ru: boolean;
    onRendererError?: () => void;
  },
  { failed: boolean }
> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override componentDidCatch() { this.props.onRendererError?.(); }
  override render() {
    if (!this.state.failed) return this.props.children;
    const { ru } = this.props;
    return (
      <section className="v11-chart-failure" role="alert">
        <h2>{ru ? "Не удалось отобразить график" : "Chart rendering unavailable"}</h2>
        <p>
          {ru
            ? "Рабочее пространство сохранено. Повторите отрисовку; если ошибка повторяется, обновите источник."
            : "Your workspace is preserved. Retry rendering; if the error persists, refresh the source."}
        </p>
        <button type="button" onClick={() => this.setState({ failed: false })}>
          {ru ? "Повторить отрисовку" : "Retry chart rendering"}
        </button>
      </section>
    );
  }
}
