// A collection entry shown under a content base: `/en/recipes/categories/bread` is the category
// `/en/categories/bread` with only the posts of Recipes. The CMS has no such address; the app composes it
// (src/views/scoped.ts) and keeps it on the resolved page as `scope`. Here only the type and its reader, so
// the first page's modules (src/seo/head.ts) can tell such a page without loading the views.

export type Scope = {
	/** the content base whose posts the page lists (`recipes`) */
	base: string;
	/** the base's overview, the tab "All" (`/en/recipes`) */
	overview: string;
	/** the page's own address (`/en/recipes/categories/bread`) */
	path: string;
	/** the collection entry's own address (`/en/categories/bread`) */
	target: string;
	/**
	 * the page in each language: the entry's translation under the same base there
	 * (`{ de: '/de/rezepte/kategorien/brot' }`), its own address where the base has no overview
	 */
	translations?: Record<string, string>;
};

/** The scope of a resolved page, when it is a collection entry under a content base. */
export const scopeOf = (page: unknown): Scope | undefined => (page as { scope?: Scope } | null | undefined)?.scope;
