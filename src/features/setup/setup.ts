/**
 * Setting up the database and the vault: the SQL to copy, Obsidian's property types, and the debug
 * report a user sends when something goes wrong.
 */
import { type App, Notice } from 'obsidian';
import { writeClipboard } from '../../adapters/clipboard';
import { pluginState, setPropertyTypes } from '../../adapters/internals';
import { getJumpStatus, JUMP_ID } from '../../adapters/jump';
import { InternalApiError } from '../../core/errors';
import { PROPERTIES } from '../../core/schema/properties';
import type { CmsSettings } from '../../core/settings/types';
import { logger } from '../../log/logger';
import { errorData, type FileRecord } from '../../log/record';
import type OsbaseCmsPlugin from '../../main';
import { showToCopy } from '../../ui/modals/copy';

const log = logger('setup');

/** Shows SQL to copy and paste into the database's SQL editor. */
export function showSql(app: App, sql: string, what: string): void {
	showToCopy(app, `${what.charAt(0).toUpperCase()}${what.slice(1)}`, sql, 'paste it into a new query in the SQL editor of your Supabase project and run it.');
	log.info('Showed the {what}.', { what });
}

/**
 * Copies SQL to the clipboard and says where to paste it (the setup helper's Copy buttons). A
 * clipboard that refuses is no failure: the SQL is shown in the box to copy by hand instead (logged
 * at warning).
 */
export async function copySql(app: App, sql: string, what: string): Promise<void> {
	try {
		await writeClipboard(sql, what);
	} catch (e) {
		log.warning('Could not copy the {what}; showing it to copy by hand.', { what, error: errorData(e) });
		showSql(app, sql, what);
		return;
	}
	new Notice(`Copied the ${what}. Paste it into a new query in the SQL editor of your Supabase project and run it.`);
	log.info('Copied the {what}.', { what });
}

/** The built-in properties and every property the settings register, with their Obsidian types. */
export function propertyTypes(s: CmsSettings): Array<readonly [string, string]> {
	const types = new Map<string, string>(PROPERTIES.filter((p) => p.name !== 'tags' && p.name !== 'aliases').map((p) => [p.name, p.type]));
	for (const p of [...s.pages.properties, ...s.content.bases.flatMap((b) => b.properties)]) types.set(p.name, p.type === 'list' ? 'multitext' : 'text');
	for (const p of s.collections.items.flatMap((c) => c.properties)) types.set(p.name, p.type);
	return [...types];
}

export function setTypes(plugin: OsbaseCmsPlugin): void {
	const n = setPropertyTypes(plugin.app, propertyTypes(plugin.settings));
	if (n === null) throw new InternalApiError('metadataTypeManager.setType', 'This Obsidian version does not let plugins set property types.');
	log.info('Set the types of {count} properties.', { count: n });
	new Notice(`Set the types of ${n} properties.`);
}

/**
 * A plain-text report for a bug report: versions, Jump's state (no URL, no keys), the shape of the
 * settings and the most recent log records (secrets already redacted by the log).
 */
export function debugReport(plugin: OsbaseCmsPlugin, records: readonly FileRecord[], obsidianVersion: string): string {
	const s = plugin.settings;
	const jump = getJumpStatus(plugin.app);
	const lines = [
		'# osBase CMS debug report',
		`plugin: ${plugin.manifest.version}`,
		`obsidian: ${obsidianVersion}`,
		`jump: ${pluginState(plugin.app, JUMP_ID).version ?? 'not installed'}, enabled ${jump.enabled}, vault id ${jump.vaultId === null ? 'none' : 'set'}, sync settings ${String(jump.syncConfig)}`,
		`languages: ${s.site.languages.map((l) => l.code).join(', ')} (prefix ${s.site.languagePrefix})`,
		`folders: pages=${s.pages.folder}, content=${s.content.folder}, collections=${s.collections.folder}`,
		`bases: ${s.content.bases.map((b) => b.name).join(', ')}; collections: ${s.collections.items.map((c) => c.name).join(', ')}; menus: ${s.menus.map((m) => m.key).join(', ')}`,
		`logging: debug ${s.logging.debug}, levels ${JSON.stringify(s.logging.levels)}, areas ${JSON.stringify(s.logging.areas)}`,
		'',
		`## Last ${records.length} log records`,
		...records.map((r) => `${r.ts} ${r.level.toUpperCase()} ${r.category}: ${r.message}${Object.keys(r.props).length === 0 ? '' : ` ${JSON.stringify(r.props)}`}`),
	];
	return lines.join('\n') + '\n';
}
