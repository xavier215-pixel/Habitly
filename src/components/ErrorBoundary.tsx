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
        <div className="min-h-screen flex items-center justify-center bg-[#F7F8F7] dark:bg-[#0E1110] p-6">
          <div className="max-w-md w-full bg-white dark:bg-[#161B19] border border-[#E4E7E4] dark:border-[#262D29] rounded-xl p-6 space-y-4">
            <h1 className="text-xl font-semibold text-[#141916] dark:text-[#EEF2EF]">
              Unable to load view
            </h1>
            <p className="text-sm text-[#5A625D] dark:text-[#9EA8A2] leading-relaxed">
              {this.state.message}
            </p>
            <button
              onClick={() => window.location.reload()}
              className="px-4 py-2 text-sm font-medium rounded-lg bg-[#1F5E45] dark:bg-[#3F9E78] text-white dark:text-[#0B120F] hover:opacity-90 transition-opacity"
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
