/** "Create dashboard": CMS.base at the vault root (src/core/dashboard/base.ts), opened. */
import { Notice, TFile } from 'obsidian';
import { pluginState } from '../../adapters/internals';
import { createFile, openFile } from '../../adapters/vault';
import { dashboardBase } from '../../core/dashboard/base';
import { logger } from '../../log/logger';
import type SupabaseCmsPlugin from '../../main';
import { action } from '../../ui/action';

const log = logger('dashboard');
export const DASHBOARD = 'CMS.base';

/** Creates the dashboard unless it exists (it is never overwritten), then opens it. */
export async function createDashboard(plugin: SupabaseCmsPlugin): Promise<void> {
	const { app } = plugin;
	let file = app.vault.getAbstractFileByPath(DASHBOARD);
	if (!(file instanceof TFile)) {
		const cards = pluginState(app, 'bases-cms').enabled;
		file = await createFile(app, DASHBOARD, dashboardBase(plugin.settings, cards));
		log.info('Created the dashboard {path} with {view} views.', { path: DASHBOARD, view: cards ? 'card' : 'table' });
		new Notice(`Created ${DASHBOARD}.`);
	}
	if (file instanceof TFile) await openFile(app, file);
}

export function registerDashboardCommands(plugin: SupabaseCmsPlugin): void {
	plugin.addCommand({ id: 'create-dashboard', name: 'Create dashboard', callback: action('dashboard', 'Create dashboard', () => createDashboard(plugin)) });
}
