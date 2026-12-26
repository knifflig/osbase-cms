/**
 * The names the database's public read API gives the vault id, by its version (`public.cms_api_version()`,
 * MAJOR.MINOR): API 2 (schema 5) calls the parameter `p_site` and the column `site`, API 3 (schema 6)
 * `p_vault_id` and `vault_id`. The value is SupaBase Jump's vault id either way: a site is named by its
 * vault id. The plugin asks for the version first and picks the names by its major, as the web app does.
 */

/** The naming of an API version: `site` (API 2 and older) or `vault_id` (API 3 and later). */
export type ApiNaming = 'site' | 'vault_id';

/** The naming of `version` (MAJOR.MINOR); unknown or unreadable: the older one, `site`. */
export function namingOf(version: string | null): ApiNaming {
	const major = version === null ? Number.NaN : Number.parseInt(version, 10);
	return Number.isFinite(major) && major >= 3 ? 'vault_id' : 'site';
}

/** The argument that names the vault's site in an rpc call, with that naming. */
export function vaultArgs(naming: ApiNaming, vaultId: string): Record<string, string> {
	return naming === 'vault_id' ? { p_vault_id: vaultId } : { p_site: vaultId };
}
