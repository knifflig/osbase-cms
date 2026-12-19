/**
 * The only place that touches SupaBase Jump (plugin id `supabase-jump`).
 *
 * Jump has no public API. We read three settings fields from its plugin instance and nothing else;
 * every access is guarded, so a changed Jump version degrades to "not configured" instead of
 * throwing. Checked against Jump 1.2.5 (src/settings.ts: `vaultId`, `supabaseUrl`, `syncConfigFolder`).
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
}

function text(value: unknown): string | null {
	return typeof value === 'string' && value !== '' ? value : null;
}

export function getJumpStatus(app: App): JumpStatus {
	const registry = (app as unknown as { plugins?: { plugins?: Record<string, unknown> } }).plugins?.plugins;
	const jump = registry?.[JUMP_ID];
	if (typeof jump !== 'object' || jump === null) {
		return { enabled: false, vaultId: null, supabaseUrl: null, syncConfig: null };
	}
	const settings = (jump as { settings?: unknown }).settings;
	const fields = typeof settings === 'object' && settings !== null ? (settings as Record<string, unknown>) : {};
	const sync = fields['syncConfigFolder'];
	return { enabled: true, vaultId: text(fields['vaultId']), supabaseUrl: text(fields['supabaseUrl']), syncConfig: typeof sync === 'boolean' ? sync : null };
}
