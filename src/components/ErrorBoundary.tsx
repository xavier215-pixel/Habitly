import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  State
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error.message || 'Something went wrong while loading Habitly.',
    };
  }

  componentDidCatch(error: Error) {
    console.error('Unhandled app error:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#F7F8F7] dark:bg-[#090B14] p-6">
          <div className="max-w-md w-full bg-white/75 dark:bg-[#121727]/65 backdrop-blur-xl border border-white/75 dark:border-white/[0.10] shadow-[0_14px_36px_-14px_rgba(15,23,42,0.12)] dark:shadow-[0_16px_40px_-14px_rgba(3,5,14,0.65),inset_0_1px_0_rgba(255,255,255,0.08)] rounded-xl p-6 space-y-4">
            <h1 className="text-xl font-semibold text-[#141916] dark:text-[#F4F5FF]">
              Unable to load view
            </h1>
            <p className="text-sm text-[#5A625D] dark:text-[#9EA7C7] leading-relaxed">
              {this.state.message}
            </p>
            <button
              onClick={() => window.location.reload()}
              className="px-4 py-2 text-sm font-medium rounded-lg bg-[#1F5E45] dark:bg-[#9B6CFF] text-white dark:text-[#090B14] hover:opacity-90 transition-opacity"
            >
              Reload Habitly
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
