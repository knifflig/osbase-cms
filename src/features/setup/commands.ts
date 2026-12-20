/** Commands that copy the database SQL, set property types and copy the debug report. */
import { apiVersion, Notice } from 'obsidian';
import { copyText } from '../../adapters/clipboard';
import { REMOVAL_SQL, SETUP_SQL } from '../../core/sql/bundle';
import type SupabaseCmsPlugin from '../../main';
import { action } from '../../ui/action';
import { copySql, debugReport, setTypes } from './setup';

export async function copyDebugReport(plugin: SupabaseCmsPlugin): Promise<void> {
	await plugin.logs.file.flush();
	await copyText(debugReport(plugin, plugin.logs.recent(), apiVersion), 'debug report');
	new Notice('Debug report copied. It has no keys or passwords; check it before you share it.');
}

export function registerSetupCommands(plugin: SupabaseCmsPlugin): void {
	plugin.addCommand({ id: 'copy-setup-sql', name: 'Copy database setup SQL', callback: action('setup', 'Copy setup SQL', () => copySql(SETUP_SQL, 'setup SQL')) });
	plugin.addCommand({ id: 'copy-removal-sql', name: 'Copy database removal SQL', callback: action('setup', 'Copy removal SQL', () => copySql(REMOVAL_SQL, 'removal SQL')) });
	plugin.addCommand({ id: 'set-property-types', name: 'Set property types', callback: action('setup', 'Set property types', () => setTypes(plugin)) });
	plugin.addCommand({ id: 'copy-debug-report', name: 'Copy debug report', callback: action('log', 'Copy debug report', () => copyDebugReport(plugin)) });
}
