import { Component, type ErrorInfo, type ReactNode } from "react";
import { translate, type Locale } from "./i18n";

interface Props {
  children: ReactNode;
}

interface State {
  error: Error | null;
}

/** Keeps a render failure in one panel from blanking the whole reader. */
export default class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("UI error:", error, info.componentStack);
  }

  private reload = () => {
    this.setState({ error: null });
    window.location.reload();
  };

  render() {
    if (!this.state.error) return this.props.children;

    const lang = document.documentElement.lang;
    const locale: Locale = lang === "ar" ? "ar" : lang === "ur" ? "ur" : "en";
    return (
      <div className="error-boundary" role="alert">
        <h2>{translate(locale, "error.crash")}</h2>
        <p className="muted">{translate(locale, "error.crashHint")}</p>
        <button className="pill-btn primary" onClick={this.reload}>
          {translate(locale, "error.reload")}
        </button>
      </div>
    );
  }
}
