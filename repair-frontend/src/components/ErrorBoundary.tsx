import { Component, ErrorInfo, ReactNode } from 'react';
import { AlertTriangle } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, error: null };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    // In production this is where an error-reporting SDK (Sentry, etc.)
    // would be wired in — logging to console keeps this dependency-free
    // for now, matching the rest of the app's zero-paid-service pattern.
    console.error('Unhandled UI error:', error, info.componentStack);
  }

  handleReload = () => {
    this.setState({ hasError: false, error: null });
    window.location.href = '/';
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-[60vh] flex items-center justify-center px-6">
          <div className="ticket p-8 max-w-sm text-center">
            <div className="h-12 w-12 rounded-full bg-signal-50 flex items-center justify-center mx-auto mb-4">
              <AlertTriangle className="h-6 w-6 text-signal-500" strokeWidth={1.75} />
            </div>
            <h1 className="font-display font-semibold text-lg">Something went wrong</h1>
            <p className="mt-2 text-sm text-steel-500">
              This page hit an unexpected error. Your data is safe — try heading back to the dashboard.
            </p>
            <button className="btn-accent mt-5" onClick={this.handleReload}>
              Back to dashboard
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
