/** Commands that show the database SQL and the debug report to copy, and set property types. */
import { apiVersion } from 'obsidian';
import { REMOVAL_SQL, SETUP_SQL } from '../../core/sql/bundle';
import { logger } from '../../log/logger';
import type OsbaseCmsPlugin from '../../main';
import { action } from '../../ui/action';
import { showToCopy } from '../../ui/modals/copy';
import { debugReport, setTypes, showSql } from './setup';

const log = logger('log');

export async function showDebugReport(plugin: OsbaseCmsPlugin): Promise<void> {
	await plugin.logs.file.flush();
	showToCopy(plugin.app, 'Debug report', debugReport(plugin, plugin.logs.recent(), apiVersion), 'paste it into your bug report. It has no keys or passwords; check it before you share it.');
	log.info('Showed the {what}.', { what: 'debug report' });
}

export function registerSetupCommands(plugin: OsbaseCmsPlugin): void {
	plugin.addCommand({ id: 'show-setup-sql', name: 'Show database setup SQL', callback: action('setup', 'Show setup SQL', () => showSql(plugin.app, SETUP_SQL, 'setup SQL')) });
	plugin.addCommand({ id: 'show-removal-sql', name: 'Show database removal SQL', callback: action('setup', 'Show removal SQL', () => showSql(plugin.app, REMOVAL_SQL, 'removal SQL')) });
	plugin.addCommand({ id: 'set-property-types', name: 'Set property types', callback: action('setup', 'Set property types', () => setTypes(plugin)) });
	plugin.addCommand({ id: 'show-debug-report', name: 'Show debug report', callback: action('log', 'Show debug report', () => showDebugReport(plugin)) });
}
