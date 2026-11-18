import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';
import './index.css';

console.log("[SentinelRCA] Initializing Mission Control React Application...");

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }
  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }
  componentDidCatch(error, errorInfo) {
    console.error("[SentinelRCA] React Error Boundary caught exception:", error, errorInfo);
  }
  render() {
    if (this.state.hasError) {
      return (
        <div style={{ padding: 40, color: '#f43f5e', background: '#09090b', fontFamily: 'monospace', minHeight: '100vh' }}>
          <h2 style={{ fontSize: 20, marginBottom: 16 }}>React Render Error</h2>
          <pre style={{ whiteSpace: 'pre-wrap', background: '#18181b', padding: 20, borderRadius: 8, border: '1px solid #27272a', color: '#e4e4e7' }}>
            {this.state.error?.stack || this.state.error?.message || String(this.state.error)}
          </pre>
        </div>
      );
    }
    return this.props.children;
  }
}

const rootEl = document.getElementById('root');
if (rootEl) {
  ReactDOM.createRoot(rootEl).render(
    <React.StrictMode>
      <ErrorBoundary>
        <App />
      </ErrorBoundary>
    </React.StrictMode>
  );
  console.log("[SentinelRCA] Mounted successfully to #root");
} else {
  console.error("[SentinelRCA] Element #root not found in document");
}
