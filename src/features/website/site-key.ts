/**
 * The key of this vault's site: the key `cms.sites` has for SupaBase Jump's vault id. A site may be
 * registered under a key of its own (`cms.register_site(vault, key)`), so the plugin asks the database
 * (`public.cms_site_key`, through Jump's signed-in client: src/adapters/jump.ts) instead of assuming
 * the key made from the vault id (siteKey, src/core/website/url.ts).
 *
 * The lookup has three outcomes:
 *  - `key`: the database named the site's key;
 *  - `unregistered`: the database answered null to the signed-in owner: the vault is no site (yet). The
 *    key made from the vault id is not used then: it may be a stranger's site;
 *  - `unknown`: the database could not say (Jump signed out, an older database without the function,
 *    offline): the key found last for this vault id, else the key made from the vault id.
 *
 * A key found is kept for its vault id: asked again only when Jump's vault id changes, or when the caller
 * wants a fresh answer (the setup helper's checks). A fallback is never kept, so the next call asks again.
 * Nothing else forgets a key: a vault id that changes (Jump's settings) is a new lookup, and a sign-in
 * that changes is answered by the next fresh check.
 */
import { readSiteKey } from '../../adapters/jump';
import { siteKey } from '../../core/website/url';
import { logger } from '../../log/logger';
import { errorData } from '../../log/record';
import type { App } from 'obsidian';

const log = logger('website');

/** What the lookup found; `unknown` carries the key to use meanwhile. */
export type SiteKeyAnswer = { state: 'key'; key: string } | { state: 'unregistered' } | { state: 'unknown'; key: string };

export class SiteKeys {
	/** The key found last, for the vault id it was found for. */
	private known: { vaultId: string; key: string } | null = null;
	/** The lookup running now, for its vault id: callers at the same time share it. */
	private running: { vaultId: string; answer: Promise<SiteKeyAnswer> } | null = null;

	constructor(private readonly app: App) {}

	/** The site key of `vaultId`: the one found, the fallback while unknown, null when the vault is no site. Never throws. */
	async key(vaultId: string, fresh = false): Promise<string | null> {
		const answer = await this.lookup(vaultId, fresh);
		return answer.state === 'unregistered' ? null : answer.key;
	}

	/** The lookup's outcome for `vaultId`; `fresh` asks the database even when a key is known. Never throws. */
	lookup(vaultId: string, fresh = false): Promise<SiteKeyAnswer> {
		if (!fresh && this.known?.vaultId === vaultId) return Promise.resolve({ state: 'key', key: this.known.key });
		if (this.running?.vaultId === vaultId) return this.running.answer;
		const run = { vaultId, answer: this.ask(vaultId) };
		this.running = run;
		void run.answer.finally(() => {
			if (this.running === run) this.running = null;
		});
		return run.answer;
	}

	/** The key found last for `vaultId`, else the key made from it: what `unknown` uses. */
	private unknown(vaultId: string): Extract<SiteKeyAnswer, { key: string }> {
		return this.known?.vaultId === vaultId ? { state: 'key', key: this.known.key } : { state: 'unknown', key: siteKey(vaultId) };
	}

	private async ask(vaultId: string): Promise<SiteKeyAnswer> {
		try {
			const answer = await readSiteKey(this.app, vaultId);
			if (answer === null) {
				const meanwhile = this.unknown(vaultId);
				log.debug('SupaBase Jump is not signed in: the website uses the site key {key}.', { key: meanwhile.key });
				return meanwhile;
			}
			if (answer.key === null) {
				if (this.known?.vaultId === vaultId) this.known = null;
				log.debug('The vault is not registered as a site yet.');
				return { state: 'unregistered' };
			}
			if (this.known?.key !== answer.key || this.known.vaultId !== vaultId) log.debug('The vault is registered as the site {key}.', { key: answer.key });
			this.known = { vaultId, key: answer.key };
			return { state: 'key', key: answer.key };
		} catch (e) {
			// an older database without cms_site_key, or offline: the key known, else the one from the vault id; asked again next time
			const meanwhile = this.unknown(vaultId);
			log.debug('Could not read the site key ({reason}): the website uses {key}.', { reason: e instanceof Error ? e.message : String(e), key: meanwhile.key, error: errorData(e) });
			return meanwhile;
		}
	}
}
