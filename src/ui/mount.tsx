import { render } from 'preact';
import type { UiActions } from './actions';
import { App } from './components/App';
import type { UiStore } from './store';
import { UI_CSS } from './styles';

/**
 * Render the dashboard into a shadow root on `host`, so Battlemetrics' CSS cannot
 * restyle it and ours cannot leak out. Returns an unmount function.
 */
export function mountDashboard(host: HTMLElement, store: UiStore, actions: UiActions): () => void {
  const root = host.shadowRoot || host.attachShadow({ mode: 'open' });
  const style = document.createElement('style');
  style.textContent = UI_CSS;
  const container = document.createElement('div');
  // Fills the host, whose height the page integration sets (auto when unset).
  container.className = 'root';
  root.replaceChildren(style, container);
  render(<App store={store} actions={actions} />, container);
  return () => {
    render(null, container);
    root.replaceChildren();
  };
}
