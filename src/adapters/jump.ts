/**
 * The only place that touches SupaBase Jump (plugin id `supabase-jump`).
 *
 * Jump has no public API. We read a few settings fields from its plugin instance and nothing else;
 * every access is guarded, so a changed Jump version degrades to "not configured" instead of
 * throwing. Checked against Jump 1.2.5 (src/settings.ts: `vaultId`, `supabaseUrl`, `syncConfigFolder`,
 * `email`, `deviceName`, `lastSyncTime`). Never read: its keys, tokens and password. The email is only
 * shown in the settings, never logged.
 */
import type { App } from 'obsidian';

export const JUMP_ID = 'supabase-jump';

export interface JumpStatus {
	/** The plugin is installed and enabled. */
	enabled: boolean;
	/** Jump's vault id: the `vault_id` of this vault's rows in `public.vault_files`. */
	vaultId: string | null;
	supabaseUrl: string | null;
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

export function getJumpStatus(app: App): JumpStatus {
	const registry = (app as unknown as { plugins?: { plugins?: Record<string, unknown> } }).plugins?.plugins;
	const jump = registry?.[JUMP_ID];
	if (typeof jump !== 'object' || jump === null) {
		return { enabled: false, vaultId: null, supabaseUrl: null, syncConfig: null, email: null, deviceName: null, lastSync: null };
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
		syncConfig: typeof sync === 'boolean' ? sync : null,
		email: text(fields['email']),
		deviceName: text(fields['deviceName']),
		lastSync,
	};
}
