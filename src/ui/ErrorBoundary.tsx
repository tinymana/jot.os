import { Component, type ErrorInfo, type ReactNode } from 'react';

/**
 * Last line of defence: a crash inside one app shows a friendly card instead of blanking the whole phone.
 * `resetKey` (e.g. the current route) clears the error when the citizen navigates elsewhere.
 */
export class ErrorBoundary extends Component<{ children: ReactNode; resetKey?: string; onHome?: () => void; label?: string }, { error: Error | null; key?: string }> {
  state: { error: Error | null; key?: string } = { error: null, key: this.props.resetKey };

  static getDerivedStateFromError(error: Error) { return { error }; }

  static getDerivedStateFromProps(props: { resetKey?: string }, state: { error: Error | null; key?: string }) {
    return props.resetKey !== state.key ? { error: null, key: props.resetKey } : null;
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[JotOS] crash in', this.props.label ?? 'app', error, info.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div role="alert" style={{ padding: '120px 24px 24px', textAlign: 'center', color: 'var(--ink, #fff)' }}>
        <div style={{ fontSize: 40 }} aria-hidden="true">🛠️</div>
        <h2 style={{ margin: '8px 0' }}>{this.props.label ? `${this.props.label} hit a snag` : 'Something went wrong'}</h2>
        <p className="note">Your Spenn is safe. Try again, and if it keeps happening, tap Send feedback in Citizen ID.</p>
        <div style={{ display: 'flex', gap: 8, justifyContent: 'center', marginTop: 12, flexWrap: 'wrap' }}>
          <button className="btn" onClick={() => this.setState({ error: null })}>Try again</button>
          {this.props.onHome && <button className="btn secondary" onClick={() => { this.setState({ error: null }); this.props.onHome!(); }}>Home screen</button>}
          <button className="btn secondary" onClick={() => window.location.reload()}>Reload</button>
        </div>
      </div>
    );
  }
}
