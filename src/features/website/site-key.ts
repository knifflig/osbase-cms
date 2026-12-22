/**
 * The key of this vault's site: the key `cms.sites` has for SupaBase Jump's vault id. A site may be
 * registered under a key of its own (`cms.register_site(vault, key)`), so the plugin asks the database
 * (`public.cms_site_key`, through Jump's signed-in client: src/adapters/jump.ts) instead of assuming
 * the key made from the vault id (siteKey, src/core/website/url.ts). That key is the fallback while the
 * database can't say: Jump signed out, the vault not registered yet, an older database without the
 * function, offline.
 *
 * A key found is kept for its vault id: asked again only when Jump's vault id changes, or when the caller
 * wants a fresh answer (the setup helper's checks). A fallback is never kept, so the next call asks again.
 */
import { readSiteKey } from '../../adapters/jump';
import { siteKey } from '../../core/website/url';
import { logger } from '../../log/logger';
import { errorData } from '../../log/record';
import type { App } from 'obsidian';

const log = logger('website');

export class SiteKeys {
	/** The key found last, for the vault id it was found for. */
	private known: { vaultId: string; key: string } | null = null;
	/** The lookup running now, for its vault id: callers at the same time share it. */
	private running: { vaultId: string; key: Promise<string> } | null = null;

	constructor(private readonly app: App) {}

	/** The site key of `vaultId`; `fresh` asks the database even when a key is known. Never throws. */
	key(vaultId: string, fresh = false): Promise<string> {
		if (!fresh && this.known?.vaultId === vaultId) return Promise.resolve(this.known.key);
		if (this.running?.vaultId === vaultId) return this.running.key;
		const run = { vaultId, key: this.lookUp(vaultId) };
		this.running = run;
		void run.key.finally(() => {
			if (this.running === run) this.running = null;
		});
		return run.key;
	}

	/** Forgets the key found (the next call asks the database). */
	clear(): void {
		this.known = null;
	}

	private async lookUp(vaultId: string): Promise<string> {
		const fallback = siteKey(vaultId);
		try {
			const answer = await readSiteKey(this.app, vaultId);
			if (answer === null) {
				log.debug('SupaBase Jump is not signed in: the website uses the site key {key}.', { key: fallback });
				return fallback;
			}
			if (answer.key === null) {
				if (this.known?.vaultId === vaultId) this.known = null;
				log.debug('The vault is not registered as a site yet: the website uses the site key {key}.', { key: fallback });
				return fallback;
			}
			if (this.known?.key !== answer.key || this.known.vaultId !== vaultId) log.debug('The vault is registered as the site {key}.', { key: answer.key });
			this.known = { vaultId, key: answer.key };
			return answer.key;
		} catch (e) {
			// an older database without cms_site_key, or offline: the key from the vault id; asked again next time
			log.debug('Could not read the site key ({reason}): the website uses {key}.', { reason: e instanceof Error ? e.message : String(e), key: fallback, error: errorData(e) });
			return fallback;
		}
	}
}
