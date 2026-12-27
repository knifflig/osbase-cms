/**
 * Which names the database's public read API uses for the vault id (src/core/website/api.ts): the plugin
 * asks `public.cms_api_version()` through Jump's signed-in client (src/adapters/jump.ts) before it calls
 * `cms_note_paths` or `cms_shell`, whose site is always SupaBase Jump's vault id.
 *
 * A version read is kept until a caller wants a fresh answer (the setup helper's checks, which run when
 * the preview opens, so a database updated meanwhile is found) or a call with the kept names failed
 * (forget). While the version can't be read (Jump signed out, offline, a database without the function),
 * the older API's names are used and nothing is kept, so the next call asks again.
 */
import { readApiVersion } from '../../adapters/jump';
import { type ApiNaming, namingOf } from '../../core/website/api';
import { logger } from '../../log/logger';
import { errorData } from '../../log/record';
import type { App } from 'obsidian';

const log = logger('website');

export class ApiNames {
	/** The naming of the version read last. */
	private known: ApiNaming | null = null;
	/** The read running now: callers at the same time share it. */
	private running: Promise<ApiNaming> | null = null;

	constructor(private readonly app: App) {}

	/** The API's naming; `fresh` asks the database even when one is known. Never throws. */
	naming(fresh = false): Promise<ApiNaming> {
		if (!fresh && this.known !== null) return Promise.resolve(this.known);
		this.running ??= this.ask().finally(() => {
			this.running = null;
		});
		return this.running;
	}

	/** Forgets the naming kept: the next call asks the database again. */
	forget(): void {
		this.known = null;
	}

	private async ask(): Promise<ApiNaming> {
		try {
			const answer = await readApiVersion(this.app);
			if (answer === null || answer.version === null) {
				log.debug('The API version is not known ({reason}): the plugin uses the names of API 2.', { reason: answer === null ? 'signed out' : 'no cms_api_version' });
				return 'site';
			}
			const naming = namingOf(answer.version);
			if (naming !== this.known) log.debug('The database has the API {version}.', { version: answer.version });
			this.known = naming;
			return naming;
		} catch (e) {
			log.debug('Could not read the API version ({reason}): the plugin uses the names of API 2.', { reason: e instanceof Error ? e.message : String(e), error: errorData(e) });
			return 'site';
		}
	}
}
