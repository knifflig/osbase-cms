// Catches a render error below it and shows `fallback(error, reset)` instead.
// Own code: react-error-boundary was checked; this needs only its fallback-render part, and React still
// offers error boundaries only as class components, so a dozen lines here cost less than the package.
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
