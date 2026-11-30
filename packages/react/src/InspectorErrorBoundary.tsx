import { Component, type ReactNode } from "react";
import { reportFailure } from "./runtimeGuards.js";

export class InspectorErrorBoundary extends Component<{
  children: ReactNode;
  onError?: (error: Error) => void;
}> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override componentDidCatch(error: Error) {
    reportFailure(this.props.onError, error);
  }

  override render() {
    return this.state.failed ? null : this.props.children;
  }
}
