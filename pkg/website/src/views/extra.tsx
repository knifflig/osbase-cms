// A part of a page that needs reads of its own (authors, related posts, sub-pages): it shows when its
// data is in, and when a read fails it leaves its place empty instead of taking the page down.
import { Suspense, type ReactNode } from 'react';
import { ErrorBoundary } from '@/app/error-boundary';

const nothing = () => null;

export function Extra({ children, fallback = null }: { children: ReactNode; fallback?: ReactNode }) {
	return (
		<ErrorBoundary fallback={nothing}>
			<Suspense fallback={fallback}>{children}</Suspense>
		</ErrorBoundary>
	);
}
