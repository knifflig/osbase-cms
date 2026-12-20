/**
 * "Create dashboard": CMS.base at the vault root (src/core/dashboard/base.ts), opened; "Repair
 * dashboard": its views follow whether Bases CMS is enabled, without touching the user's changes.
 */
import { Notice, TFile } from 'obsidian';
import { pluginState } from '../../adapters/internals';
import { createFile, openFile } from '../../adapters/vault';
import { dashboardBase, repairDashboard, viewType, viewTypes } from '../../core/dashboard/base';
import { BASES_CMS } from '../../core/features';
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
		const cards = pluginState(app, BASES_CMS).enabled;
		file = await createFile(app, DASHBOARD, dashboardBase(plugin.settings, cards));
		log.info('Created the dashboard {path} with {view} views.', { path: DASHBOARD, view: cards ? 'card' : 'table' });
		new Notice(`Created ${DASHBOARD}.`);
	}
	if (file instanceof TFile) await openFile(app, file);
}

/** Whether CMS.base has views of the other kind than Bases CMS's state wants (it needs a repair). */
export function dashboardNeedsRepair(plugin: SupabaseCmsPlugin): boolean {
	const file = plugin.app.vault.getFileByPath(DASHBOARD);
	const cached = file === null ? null : plugin.dashboardText;
	if (cached === null) return false;
	const want = viewType(pluginState(plugin.app, BASES_CMS).enabled);
	return viewTypes(cached).some((t) => (t === 'cms' || t === 'table') && t !== want);
}

/**
 * Repairs CMS.base (creates it if missing): its views become cards while Bases CMS is enabled, core
 * tables otherwise, and it gets the status formula; the user's own changes stay. Says what it did.
 */
export async function repairDashboardFile(plugin: SupabaseCmsPlugin): Promise<string> {
	const { app } = plugin;
	const file = app.vault.getFileByPath(DASHBOARD);
	const cards = pluginState(app, BASES_CMS).enabled;
	if (file === null) {
		await createDashboard(plugin);
		return `Created ${DASHBOARD}.`;
	}
	let changed = false;
	await app.vault.process(file, (text) => {
		const next = repairDashboard(text, cards);
		changed = next !== text;
		plugin.dashboardText = next;
		return next;
	});
	log.info('Repaired the dashboard for {view} views: {result}.', { view: cards ? 'card' : 'table', result: changed ? 'changed' : 'unchanged' });
	return changed ? `${DASHBOARD} now shows ${cards ? 'Bases CMS cards' : 'tables'}.` : `${DASHBOARD} is fine as it is.`;
}

export function registerDashboardCommands(plugin: SupabaseCmsPlugin): void {
	plugin.addCommand({ id: 'create-dashboard', name: 'Create dashboard', callback: action('dashboard', 'Create dashboard', () => createDashboard(plugin)) });
	plugin.addCommand({ id: 'repair-dashboard', name: 'Repair dashboard', callback: action('dashboard', 'Repair dashboard', async () => new Notice(await repairDashboardFile(plugin))) });
}
