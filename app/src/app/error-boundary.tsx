// Catches a render error below it and shows `fallback(error, reset)` instead.
import { Component, type ReactNode } from 'react';

type Props = { fallback: (error: unknown, reset: () => void) => ReactNode; children: ReactNode };

export class ErrorBoundary extends Component<Props, { error: unknown; failed: boolean }> {
	override state = { error: undefined as unknown, failed: false };
	static getDerivedStateFromError(error: unknown) {
		return { error, failed: true };
	}
	reset = () => this.setState({ error: undefined, failed: false });
	override render() {
		return this.state.failed ? this.props.fallback(this.state.error, this.reset) : this.props.children;
	}
}
