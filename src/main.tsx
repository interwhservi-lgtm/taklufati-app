import { Component, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

class ErrorBoundary extends Component<
  { children: ReactNode },
  { error: Error | null }
> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  render() {
    if (this.state.error) {
      return (
        <pre style={{ padding: 16, color: '#b91c1c', whiteSpace: 'pre-wrap', direction: 'ltr' }}>
          {this.state.error.message}
          {'\n'}
          {this.state.error.stack}
        </pre>
      );
    }
    return this.props.children;
  }
}

window.addEventListener('error', (e) => {
  const root = document.getElementById('root');
  if (root) {
    root.innerHTML = `<pre style="padding:16px;color:#b91c1c;white-space:pre-wrap;direction:ltr">WINDOW ERROR: ${e.message}\n${e.filename}:${e.lineno}</pre>`;
  }
});

window.addEventListener('unhandledrejection', (e) => {
  const root = document.getElementById('root');
  if (root) {
    root.innerHTML = `<pre style="padding:16px;color:#b91c1c;white-space:pre-wrap;direction:ltr">PROMISE ERROR: ${String(e.reason)}</pre>`;
  }
});

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
);
