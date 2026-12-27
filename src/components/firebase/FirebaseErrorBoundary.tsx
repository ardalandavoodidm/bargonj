import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface FirebaseErrorBoundaryProps {
  children: ReactNode;
}

interface FirebaseErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class FirebaseErrorBoundary extends Component<
  FirebaseErrorBoundaryProps,
  FirebaseErrorBoundaryState
> {
  state: FirebaseErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): FirebaseErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'خطای غیرمنتظره در بارگذاری برنامه رخ داد.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Application ErrorBoundary caught error:', error, info.componentStack);
  }

  private handleReload = () => {
    this.setState({ hasError: false, message: '' });
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div
          dir="rtl"
          className="flex min-h-dvh items-center justify-center bg-canvas px-4 py-10 text-ink-primary"
        >
          <div className="w-full max-w-md rounded-3xl border border-border-hairline bg-surface p-6 text-center shadow-[var(--shadow-card)]">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-crimson-50 text-crimson-600">
              <AlertTriangle className="h-6 w-6" aria-hidden="true" />
            </div>
            <h1 className="mt-4 text-lg font-extrabold text-ink-primary">
              خطا در اجرای رابط کاربری
            </h1>
            <p className="mt-2 text-sm leading-7 text-ink-secondary">{this.state.message}</p>
            <button
              type="button"
              onClick={this.handleReload}
              className="mt-5 inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-crimson-600 px-5 text-sm font-bold text-white hover:bg-crimson-700"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              <span>بارگذاری مجدد</span>
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
