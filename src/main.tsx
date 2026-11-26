import { Component, type ErrorInfo, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// Automatically handle stale chunks after deployments
if (typeof window !== 'undefined') {
  window.addEventListener('vite:preloadError', (event) => {
    console.warn('New deployment detected. Reloading with fresh assets...', event);
    const key = 'umbrella_vite_preload_reload';
    const last = sessionStorage.getItem(key);
    const now = Date.now();
    if (!last || now - Number(last) > 8000) {
      sessionStorage.setItem(key, String(now));
      window.location.reload();
    }
  });

  if (import.meta.env.PROD && 'serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js').catch(() => {
        // Ignore registration failures in restricted browser modes
      });
    });
  }
}

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error?: Error;
  isChunkError: boolean;
}

function isDynamicImportError(error?: Error): boolean {
  if (!error) return false;
  const msg = error.message || String(error);
  return (
    msg.includes('Failed to fetch dynamically imported module') ||
    msg.includes('error loading dynamically imported module') ||
    msg.includes('Importing a module script failed')
  );
}

class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, isChunkError: false };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      error,
      isChunkError: isDynamicImportError(error),
    };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Umbrella Movie error:', error, errorInfo);
    if (isDynamicImportError(error)) {
      const key = 'umbrella_boundary_reload';
      const last = sessionStorage.getItem(key);
      const now = Date.now();
      if (!last || now - Number(last) > 8000) {
        sessionStorage.setItem(key, String(now));
        window.location.reload();
      }
    }
  }

  render() {
    if (this.state.hasError) {
      const isChunk = this.state.isChunkError;
      return (
        <div className="min-h-screen bg-[#080B18] text-white flex flex-col items-center justify-center p-6 text-center">
          <div className="w-16 h-16 rounded-2xl bg-[#FFC400]/10 border border-[#FFC400]/20 flex items-center justify-center mb-6">
            <span className="text-3xl">{isChunk ? '🚀' : '🍿'}</span>
          </div>
          <h1 className="font-display text-2xl font-bold mb-2">
            {isChunk ? 'New Version Available' : 'Something went wrong'}
          </h1>
          <p className="text-slate-400 text-sm max-w-md mb-6 leading-relaxed">
            {isChunk
              ? 'Umbrella Movie was just updated with new features and servers. Please reload to load the latest release.'
              : this.state.error?.message || 'An unexpected error occurred while loading the cinema interface.'}
          </p>
          <button
            type="button"
            onClick={() => {
              sessionStorage.removeItem('umbrella_boundary_reload');
              sessionStorage.removeItem('umbrella_vite_preload_reload');
              window.location.reload();
            }}
            className="px-6 py-2.5 rounded-xl bg-[#FFC400] text-[#080B18] font-bold text-sm hover:bg-[#FFDA63] transition-colors cursor-pointer shadow-lg shadow-[#FFC400]/20"
          >
            {isChunk ? 'Update Now' : 'Reload Page'}
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
);
