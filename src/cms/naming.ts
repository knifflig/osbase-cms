// What the CMS's public read API calls the vault id, by API major: API 2 (schema 5) names it `site`
// (the parameter p_site, the views' column site, cms_sitemap(site, …), cms_feed(site, …)), API 3 (schema
// 6) `vault_id` (p_vault_id, vault_id). The value is the same either way: the vault id from SupaBase
// Jump's settings. The names are chosen once per load from cms_api_version(), before any other request:
// by the boot script in the browser (src/boot/launch.ts, which hands them to the app as boot.naming), by
// the publisher in Node (src/export/publish.ts). Plain objects only: the boot script imports this file.

/** The names of one API major. */
export type Naming = { readonly param: 'p_site' | 'p_vault_id'; readonly column: 'site' | 'vault_id' };

export const API_2: Naming = { param: 'p_site', column: 'site' };
export const API_3: Naming = { param: 'p_vault_id', column: 'vault_id' };

/**
 * The names of the version cms_api_version() answered ('2.5', '3.0'). Anything that is not 3.x gets
 * API 2's names: a request that failed fails again on the shell, which reports it, and the shell's version
 * check (src/cms/shell.ts) stops on a major this app does not read.
 */
export const namingOf = (version: unknown): Naming => (/^3\./.test(String(version)) ? API_3 : API_2);

/** What names a site in the requests: the vault id and the names of the CMS's API. */
export type Vault = { vaultId: string; naming: Naming };

/** The vault id as the first argument of an rpc (cms_shell, cms_resolve, cms_note_paths, …). */
export const vaultArg = ({ vaultId, naming }: Vault): Record<string, string> => ({ [naming.param]: vaultId });

/** A view's rows of this vault (PostgREST filter, URL-encoded). */
export const vaultFilter = ({ vaultId, naming }: Vault): string => `${naming.column}=eq.${encodeURIComponent(vaultId)}`;

/** The vault id as the query parameter of the XML endpoints (cms_sitemap, cms_feed; URL-encoded). */
export const vaultQuery = ({ vaultId, naming }: Vault): string => `${naming.column}=${encodeURIComponent(vaultId)}`;
