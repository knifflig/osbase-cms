// A link to a CMS address: the site's href for it (any base path, history or hash mode); the router
// turns its clicks into client navigations and prefetches it on hover, focus and in view.
import type { ComponentProps } from 'react';
import { useRouter } from '@/router/context';

export function CmsLink({ to, ...props }: Omit<ComponentProps<'a'>, 'href'> & { to: string }) {
	const router = useRouter();
	return <a href={router.href(to)} {...props} />;
}

