import React from 'react';
import { Home, RefreshCw } from 'lucide-react';

export class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null, online: typeof navigator === 'undefined' || navigator.onLine };
    this.headingRef = React.createRef();
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidMount() {
    window.addEventListener('online', this.handleConnection);
    window.addEventListener('offline', this.handleConnection);
  }

  componentWillUnmount() {
    window.removeEventListener('online', this.handleConnection);
    window.removeEventListener('offline', this.handleConnection);
  }

  componentDidCatch(error, errorInfo) {
    console.error('TryBingo render error:', error, errorInfo);
    this.headingRef.current?.focus();
  }

  handleConnection = () => this.setState({ online: navigator.onLine });

  render() {
    if (!this.state.hasError) return this.props.children;

    const chunkError = /dynamically imported module|loading (?:css )?chunk|module script|failed to fetch/i.test(this.state.error?.message || '');
    const title = !this.state.online ? 'You’re offline' : chunkError ? 'This page couldn’t load' : 'Let’s get you back to Bingo';
    const description = !this.state.online
      ? 'Check your internet connection, then reload this page.'
      : chunkError
        ? 'A connection problem or a recent update may have interrupted loading. Reload to try the latest version.'
        : 'The page ran into a problem. Reload to try again, or return home.';
    return (
      <main className="min-h-[100dvh] flex items-center justify-center p-4 text-[#0b2c4d]">
        <section className="w-full max-w-sm rounded-3xl bg-white p-6 sm:p-8 shadow-lg" aria-labelledby="error-boundary-title" aria-describedby="error-boundary-description">
          <p className="text-xs font-bold uppercase tracking-widest text-sky-700">TryBingo</p>
          <h1 id="error-boundary-title" ref={this.headingRef} tabIndex={-1} className="mt-3 text-2xl font-bold">{title}</h1>
          <p id="error-boundary-description" role="status" className="mt-3 text-sm leading-relaxed text-slate-600">{description}</p>
          <p className="mt-3 text-xs leading-relaxed text-slate-500">If you were in a room, reloading will attempt to reconnect. The room must still be available.</p>
          <div className="mt-6 flex flex-col gap-3">
            <button type="button" onClick={() => window.location.reload()} className="min-h-12 rounded-xl bg-[#0b2c4d] px-4 font-bold text-white flex items-center justify-center gap-2">
              <RefreshCw size={18} aria-hidden="true" />Reload page
            </button>
            <a href="/" className="min-h-12 rounded-xl border border-slate-300 px-4 font-bold flex items-center justify-center gap-2">
              <Home size={18} aria-hidden="true" />Back to home
            </a>
          </div>
        </section>
      </main>
    );
  }
}
