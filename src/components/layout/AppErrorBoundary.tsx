import { Component, type ErrorInfo, type ReactNode } from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class AppErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error.message || 'خطای غیرمنتظره در رابط کاربری رخ داده است.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('BARGONJ UI ErrorBoundary caught error:', error, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          dir="rtl"
          className="flex min-h-screen items-center justify-center bg-[#F8F6F2] p-6 text-right"
        >
          <div className="max-w-md rounded-3xl border border-[#E7E2DA] bg-white p-6 shadow-sm">
            <h1 className="text-lg font-extrabold text-[#1E1A16]">خطا در نمایش صفحه</h1>
            <p className="mt-2 text-sm leading-7 text-[#625B54]">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 inline-flex min-h-[42px] items-center justify-center rounded-xl bg-[#B3261E] px-5 text-sm font-bold text-white hover:bg-[#961F18]"
            >
              بارگذاری مجدد
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
