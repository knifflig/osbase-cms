/**
 * The only place that touches SupaBase Jump (plugin id `supabase-jump`).
 *
 * Jump has no public API. We read a few settings fields from its plugin instance and, for the website
 * preview, use its signed-in Supabase client; every access is guarded, so a changed Jump version
 * degrades to "not configured" (or "not signed in") instead of throwing. Checked against Jump 1.2.5:
 *  - settings (src/settings.ts): `vaultId`, `supabaseUrl`, `supabaseAnonKey` (the project's publishable
 *    key: public by design, it is in every visitor's browser), `syncConfigFolder`, `email`,
 *    `deviceName`, `lastSyncTime`;
 *  - `plugin.connection.client`: the supabase-js client Jump signs in with (null while signed out;
 *    autoRefreshToken on). Used: `auth.getSession()`, of whose session only `access_token` and
 *    `expires_at` are read, `rpc('cms_api_version')` (which names the API uses: src/core/website/api.ts),
 *    `rpc('cms_note_paths')` and `rpc('cms_shell')` (the setup helper's database check), each called with
 *    Jump's vault id: a site is named by its vault id.
 * Never read: Jump's stored access token secret, its password and the session's refresh token. The
 * access token goes only into the preview frame's fragment and is never logged or stored; the email is
 * only shown in the settings, never logged.
 */
import type { App } from 'obsidian';
import { ApiVersionError, NoteLookupError } from '../core/errors';
import { type ApiNaming, vaultArgs } from '../core/website/api';
import { type NotePathRow, noteRows } from '../core/website/lookup';
import type { ShellAnswer } from '../core/website/setup';

export const JUMP_ID = 'supabase-jump';

export interface JumpStatus {
	/** The plugin is installed and enabled. */
	enabled: boolean;
	/** Jump's vault id: the `vault_id` of this vault's rows in `public.vault_files`. */
	vaultId: string | null;
	supabaseUrl: string | null;
	/** The project's publishable (anon) key Jump connects with: public by design. */
	anonKey: string | null;
	/**
	 * Jump's "Sync settings, themes and plugins": the database reads this plugin's settings from the
	 * synced `data.json`, so the CMS needs it on. null = unknown.
	 */
	syncConfig: boolean | null;
	/** The account Jump signs in with. */
	email: string | null;
	deviceName: string | null;
	/** When Jump last synced (ms since 1970), if it says so. */
	lastSync: number | null;
}

function text(value: unknown): string | null {
	return typeof value === 'string' && value !== '' ? value : null;
}

function jumpInstance(app: App): unknown {
	return (app as unknown as { plugins?: { plugins?: Record<string, unknown> } }).plugins?.plugins?.[JUMP_ID];
}

export function getJumpStatus(app: App): JumpStatus {
	const jump = jumpInstance(app);
	if (typeof jump !== 'object' || jump === null) {
		return { enabled: false, vaultId: null, supabaseUrl: null, anonKey: null, syncConfig: null, email: null, deviceName: null, lastSync: null };
	}
	const settings = (jump as { settings?: unknown }).settings;
	const fields = typeof settings === 'object' && settings !== null ? (settings as Record<string, unknown>) : {};
	const sync = fields['syncConfigFolder'];
	const last = fields['lastSyncTime'];
	const lastSync = typeof last === 'number' && last > 0 ? last : typeof last === 'string' && !Number.isNaN(Date.parse(last)) ? Date.parse(last) : null;
	return {
		enabled: true,
		vaultId: text(fields['vaultId']),
		supabaseUrl: text(fields['supabaseUrl']),
		anonKey: text(fields['supabaseAnonKey']),
		syncConfig: typeof sync === 'boolean' ? sync : null,
		email: text(fields['email']),
		deviceName: text(fields['deviceName']),
		lastSync,
	};
}

// --- the signed-in client -------------------------------------------------------------------------

/** The few calls of supabase-js the preview makes, typed here (the plugin has no supabase-js). */
interface JumpClient {
	auth: { getSession(): Promise<{ data?: { session?: unknown } | null; error?: unknown }> };
	rpc(fn: string, args: Record<string, unknown>): PromiseLike<{ data?: unknown; error?: unknown }>;
}

function jumpClient(app: App): JumpClient | null {
	const jump = jumpInstance(app);
	if (typeof jump !== 'object' || jump === null) return null;
	const connection = (jump as { connection?: unknown }).connection;
	if (typeof connection !== 'object' || connection === null) return null;
	const client = (connection as { client?: unknown }).client;
	if (typeof client !== 'object' || client === null) return null;
	const c = client as { auth?: { getSession?: unknown }; rpc?: unknown };
	return typeof c.auth?.getSession === 'function' && typeof c.rpc === 'function' ? (client as JumpClient) : null;
}

/** Whether Jump has a client to call the database with (it has none while signed out). */
export function hasJumpClient(app: App): boolean {
	return jumpClient(app) !== null;
}

/** The access token of Jump's sign-in and when it expires (seconds since 1970, as Supabase has it). */
export interface JumpToken {
	accessToken: string;
	expiresAt: number | null;
}

/**
 * The current access token of Jump's signed-in client; null when Jump is not signed in or its client
 * can't say. supabase-js refreshes a token close to its expiry in getSession, so asking again shortly
 * before `expiresAt` gives the new one. Never logged: the caller passes it to the frame only.
 */
export async function jumpAccessToken(app: App): Promise<JumpToken | null> {
	const client = jumpClient(app);
	if (client === null) return null;
	let session: unknown;
	try {
		session = (await client.auth.getSession()).data?.session;
	} catch {
		// a client that is being torn down (sign-out, reconnect): as if signed out
		return null;
	}
	if (typeof session !== 'object' || session === null) return null;
	const { access_token: token, expires_at: expires } = session as { access_token?: unknown; expires_at?: unknown };
	if (typeof token !== 'string' || token === '') return null;
	return { accessToken: token, expiresAt: typeof expires === 'number' && Number.isFinite(expires) ? expires : null };
}

/**
 * The database's API version, `public.cms_api_version()` (MAJOR.MINOR), through Jump's signed-in client:
 * `{ version }`, with version null when the database has no such function (PGRST202: no CMS, or one set
 * up before it); null when Jump is not signed in. Throws ApiVersionError (offline; any other answer).
 */
export async function readApiVersion(app: App): Promise<{ version: string | null } | null> {
	const client = jumpClient(app);
	if (client === null) return null;
	let answer: { data?: unknown; error?: unknown };
	try {
		answer = await client.rpc('cms_api_version', {});
	} catch (e) {
		throw new ApiVersionError(e);
	}
	if (answer.error !== null && answer.error !== undefined) {
		if ((answer.error as { code?: unknown }).code === 'PGRST202') return { version: null };
		throw new ApiVersionError(answer.error);
	}
	if (typeof answer.data === 'string' && answer.data !== '') return { version: answer.data };
	throw new ApiVersionError(new Error(`cms_api_version answered ${typeof answer.data}.`));
}

/**
 * The rows of `public.cms_note_paths(vault id)`, with the API's `naming`, through Jump's signed-in client (the site's editor gets its
 * notes' addresses, anyone else none); null when Jump is not signed in. Throws NoteLookupError.
 */
export async function readNotePaths(app: App, vaultId: string, naming: ApiNaming): Promise<NotePathRow[] | null> {
	const client = jumpClient(app);
	if (client === null) return null;
	let answer: { data?: unknown; error?: unknown };
	try {
		answer = await client.rpc('cms_note_paths', vaultArgs(naming, vaultId));
	} catch (e) {
		throw new NoteLookupError(vaultId, e);
	}
	if (answer.error !== null && answer.error !== undefined) throw new NoteLookupError(vaultId, answer.error);
	return noteRows(answer.data);
}

/**
 * The answer of `public.cms_shell(vault id)`, with the API's `naming`, through Jump's signed-in client, as it came (data or error, for
 * src/core/website/setup.ts to read); null when Jump is not signed in. A call that throws (offline, a
 * client being torn down) is an answer with that error: the setup helper says it could not reach the database.
 */
export async function readShell(app: App, vaultId: string, naming: ApiNaming): Promise<ShellAnswer | null> {
	const client = jumpClient(app);
	if (client === null) return null;
	try {
		const answer = await client.rpc('cms_shell', vaultArgs(naming, vaultId));
		return { data: answer.data ?? null, error: answer.error ?? null };
	} catch (e) {
		return { data: null, error: e };
	}
}
