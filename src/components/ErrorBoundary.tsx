import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'An unexpected error occurred in MY KERALA.',
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="fixed inset-0 flex items-center justify-center bg-[#0b1b16] p-6 text-[#faf8f2]">
          <div className="max-w-md rounded-2xl bg-[#132a22] border border-white/15 p-6 text-center space-y-4">
            <h2 className="font-['Outfit'] text-xl font-bold">Something went wrong</h2>
            <p className="text-xs text-[#cbd5e1] break-words">{this.state.message}</p>
            <button
              onClick={() => window.location.reload()}
              className="rounded-xl bg-[#d97706] px-5 py-2.5 text-xs font-semibold text-white"
            >
              Reload World
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
