// The router for components: useRouter() and useLocation() (re-renders on navigation).
import { createContext, use, useSyncExternalStore } from 'react';
import type { Location, Router } from './router';

export const RouterContext = createContext<Router | null>(null);

export function useRouter(): Router {
	const router = use(RouterContext);
	if (!router) throw new Error('useRouter needs a <RouterContext> above it');
	return router;
}

export function useLocation(): Location {
	const router = useRouter();
	return useSyncExternalStore(router.subscribe, router.location, router.location);
}
