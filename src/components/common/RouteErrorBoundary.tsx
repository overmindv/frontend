import { Component, type ReactNode } from "react";
import { Link } from "react-router-dom";

function focusHeading(heading: HTMLHeadingElement | null) {
  heading?.focus();
}

type Props = { children: ReactNode; navigationKey: string };
type State = { failed: boolean; navigationKey: string };

export class RouteErrorBoundary extends Component<Props, State> {
  state = { failed: false, navigationKey: this.props.navigationKey };

  static getDerivedStateFromProps({ navigationKey }: Props, state: State): State | null {
    if (navigationKey === state.navigationKey) return null;
    return { failed: false, navigationKey };
  }

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;

    return (
      <main className="page-shell">
        <h1 tabIndex={-1} ref={focusHeading}>Не удалось открыть страницу</h1>
        <p>Попробуйте перезагрузить страницу или вернитесь на главную.</p>
        <div className="route-error-actions">
          <button type="button" className="button button--primary" onClick={() => window.location.reload()}>
            Перезагрузить
          </button>
          <Link className="button" to="/">На главную</Link>
        </div>
      </main>
    );
  }
}
