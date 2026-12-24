// Plain requests to the Data API (PostgREST) with the publishable key, or a signed-in reader's token. The
// first page never waits for supabase-js (src/cms/supabase.ts loads it later, for auth, realtime and
// storage).
import type { Config } from '@/boot/config';
import { borrowedToken, borrowing } from '@/auth/borrowed';
import { rpc as bootRpc, storedToken, type Answer } from '@/boot/start';
import { http } from '@/lib/http';

/**
 * The reader's token: the one Obsidian's preview lends (src/auth/borrowed.ts) while it has not expired
 * (once expired: null, anonymous reads, until the plugin sends a new one), else a stored session's while it
 * is valid, else null (the key is used).
 */
export function readerToken(config: Pick<Config, 'supabaseUrl'>): string | null {
	return borrowing() ? borrowedToken() : storedToken(config.supabaseUrl, () => window.localStorage);
}

export class CmsRequestError extends Error {
	override name = 'CmsRequestError';
	constructor(
		readonly what: string,
		readonly answer: Answer,
	) {
		super(`${what}: ${answer.status ? `HTTP ${answer.status}` : `no answer (${String(answer.body)})`}`);
	}
	/** PostgREST's error code (PGRST202: no such function), when it sent one. */
	get code(): string | undefined {
		const code = (this.answer.body as { code?: unknown } | null)?.code;
		return typeof code === 'string' ? code : undefined;
	}
}

/** The body of a 2xx answer; any other answer throws a CmsRequestError naming `what`. */
export function bodyOf(what: string, answer: Answer): unknown {
	if (answer.status < 200 || answer.status > 299) throw new CmsRequestError(what, answer);
	return answer.body;
}

export function rpc(config: Config, name: string, args: object): Promise<Answer> {
	return bootRpc(config, name, args, readerToken(config));
}

/** GET /rest/v1/<view>?<query>, never rejecting (status 0 when the request failed). */
export function select(config: Config, view: string, query: string): Promise<Answer> {
	const token = readerToken(config);
	return http(`${config.supabaseUrl}/rest/v1/${view}?${query}`, {
		headers: { apikey: config.key, Authorization: `Bearer ${token ?? config.key}` },
	}).then(
		(r) => r.json().catch(() => null).then((body: unknown) => ({ status: r.status, body })),
		(error: unknown) => ({ status: 0, body: String(error) }),
	);
}
