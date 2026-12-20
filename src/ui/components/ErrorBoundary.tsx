import { Component, type ComponentChildren } from 'preact';

/**
 * Keeps one part of the dashboard failing from blanking the rest: an error while
 * drawing it is logged and that part shows a short note with a retry instead.
 */
export class ErrorBoundary extends Component<
  { label: string; children: ComponentChildren },
  { failed: boolean }
> {
  override state = { failed: false };

  override componentDidCatch(err: unknown): void {
    console.error('[BM RCON Buddy] ' + this.props.label + ' failed to draw', err);
    this.setState({ failed: true });
  }

  override render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div class="panel boundary" role="alert">
        <p>
          {this.props.label} hit a problem. Classic in the top bar keeps working; a reload usually
          clears it.
        </p>
        <button class="btn" onClick={() => this.setState({ failed: false })}>
          Try again
        </button>
      </div>
    );
  }
}
