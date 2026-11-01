import { Component, type ReactNode } from "react";

type Props = { children: ReactNode; ru: boolean };
type State = { failed: boolean };

/**
 * An optional workspace may fail to load on intermittent Telegram WebView
 * networks. Keep the shell/navigation usable rather than blanking the app.
 * Failed dynamic imports may be cached by the browser, so a full reload is
 * the reliable retry path instead of silently retrying a rejected module.
 */
export class VetoMiniBoundary extends Component<Props, State> {
  override state: State = { failed: false };
  static getDerivedStateFromError(): State { return { failed: true }; }

  override render() {
    if (!this.state.failed) return this.props.children;
    const ru = this.props.ru;
    return <section className="vc-workspace-failed" role="alert">
      <strong>{ru ? "Раздел не открылся" : "Workspace failed to open"}</strong>
      <p>{ru
        ? "Не удалось загрузить модуль. Остальные разделы VETO доступны. Проверьте интернет и откройте приложение заново."
        : "This module could not load. Other VETO workspaces remain available. Check your connection and reload the app."}</p>
      <button type="button" onClick={() => window.location.reload()}>
        {ru ? "Перезагрузить приложение" : "Reload application"}
      </button>
    </section>;
  }
}
