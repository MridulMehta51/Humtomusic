import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './styles.css';

class AppErrorBoundary extends React.Component<
  React.PropsWithChildren,
  { error: Error | null }
> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('Humtomusic startup error:', error, info.componentStack);
  }

  render() {
    if (this.state.error) {
      return (
        <main style={{ minHeight: '100vh', padding: '32px 20px', background: '#090b12', color: '#edf0f8', fontFamily: 'system-ui, sans-serif' }}>
          <div style={{ maxWidth: 760, margin: '10vh auto', padding: 24, border: '1px solid #704b55', borderRadius: 12, background: '#151521' }}>
            <h1 style={{ marginTop: 0 }}>Humtomusic couldn't start</h1>
            <p>The page loaded, but the app encountered a startup error. Send this diagnostic to the developer:</p>
            <pre style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', padding: 16, borderRadius: 8, background: '#090b12', color: '#ffb7bd' }}>{this.state.error.message}{'\\n'}{this.state.error.stack}</pre>
            <button onClick={() => window.location.reload()} style={{ padding: '10px 16px', border: 0, borderRadius: 7, background: '#8b78e6', color: 'white', fontWeight: 700 }}>Reload app</button>
          </div>
        </main>
      );
    }
    return this.props.children;
  }
}

const root = document.getElementById('root');
if (!root) {
  document.body.innerHTML = '<main style="padding:32px;font:16px system-ui;color:#fff;background:#090b12;min-height:100vh">Humtomusic could not find its app root element. Please reload the page.</main>';
} else {
  ReactDOM.createRoot(root).render(
    <React.StrictMode>
      <AppErrorBoundary>
        <App />
      </AppErrorBoundary>
    </React.StrictMode>
  );
}
