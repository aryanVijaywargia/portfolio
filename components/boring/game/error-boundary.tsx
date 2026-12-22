import { Component, ReactNode } from "react";

type Props = { children: ReactNode; onError: (error: Error) => void };

/** Turns a rendering failure into the shell's own error screen. */
export class GameErrorBoundary extends Component<Props, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: Error) {
    this.props.onError(error);
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}
