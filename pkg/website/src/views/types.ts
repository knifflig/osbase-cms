// What a view gets: the resolved page of its kind, the shell, the page's language and the location.
// Views are the bodies of the main area, one per cms_resolve kind (src/views/registry.ts).
import type { Shell } from '@/cms/contract';
import type { Resolved } from '@/cms/schemas';
import type { Location } from '@/router/router';

/** Every kind but redirect, which navigates instead. */
export type ViewPage = Exclude<Resolved, { kind: 'redirect' }>;
export type ViewKind = ViewPage['kind'];

type Common = { shell: Shell; lang: string; location: Location };

/** The props of the view of one kind. */
export type ViewProps<K extends ViewKind> = Common & { page: Extract<ViewPage, { kind: K }> };
/** The props of a view that takes any kind (the placeholder). */
export type AnyViewProps = Common & { page: ViewPage };
