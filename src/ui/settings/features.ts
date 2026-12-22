/**
 * Settings page "Other features": what the CMS does besides publishing (src/core/features.ts; publishing
 * has its own page, ./publishing.ts), a sub-page per feature. An
 * optional feature's sub-page starts with its toggle; every sub-page ends with a row per
 * complementary plugin that opens Obsidian's page of the plugin.
 *
 * The settings API has no icon or toggle on a sub-page's entry (checked 1.13–1.16 typings), so the
 * entry shows the state as its value ("Always on", "On", "Off") and the plugins' state as a Lucide
 * icon at the start of its description.
 */
import { Notice, setIcon, type Setting, type SettingDefinition, type SettingDefinitionItem, type SettingDefinitionPage } from 'obsidian';
import { folderNotesMismatch, lampOf, openPluginPage, pluginCommands, type PluginLamp, pluginState } from '../../adapters/internals';
import { FEATURES, type Feature, type FeaturePlugin, type OptionalFeature } from '../../core/features';
import { createDashboard, dashboardNeedsRepair, repairDashboardFile } from '../../features/dashboard/commands';
import { pluginSetup } from '../../features/setup/plugins';
import { autosetup } from '../../features/structure/manage';
import { setTypes } from '../../features/setup/setup';
import { action, runAction } from '../action';
import type { OsbaseCmsSettingTab } from './tab';

const STATE_NAMES: Record<PluginLamp, string> = { 'badge-plus': 'not installed', badge: 'installed, not enabled', 'badge-check': 'enabled' };

/** The icon for several plugins: their common state's, or badge-minus when their states differ. */
export function featureLamp(lamps: readonly PluginLamp[]): PluginLamp | 'badge-minus' | null {
	if (lamps.length === 0) return null;
	return lamps.every((l) => l === lamps[0]) ? lamps[0]! : 'badge-minus';
}

/** Required plugins of a feature that are not enabled, with whether they are installed. */
export function missingRequired(tab: OsbaseCmsSettingTab, f: Feature): Array<{ plugin: FeaturePlugin; installed: boolean }> {
	return f.complements.filter((p) => p.required).flatMap((plugin) => {
		const state = pluginState(tab.app, plugin.id);
		return state.enabled ? [] : [{ plugin, installed: state.installed }];
	});
}

function isOn(tab: OsbaseCmsSettingTab, f: Feature): boolean {
	return f.mandatory || tab.plugin.settings.features[f.id];
}

/** The entry's description: the icon of its non-required plugins, then what it does. */
function entryDesc(tab: OsbaseCmsSettingTab, f: Feature): string | DocumentFragment {
	const extra = f.complements.filter((p) => !p.required);
	const states = extra.map((p) => ({ p, lamp: lampOf(pluginState(tab.app, p.id)) }));
	const lamp = featureLamp(states.map((s) => s.lamp));
	if (lamp === null) return f.desc;
	return lampDescription(lamp, states.map((s) => `${s.p.name}: ${STATE_NAMES[s.lamp]}`).join('; '), f.desc);
}

/**
 * An entry's description that starts with a state badge: the badge and the text sit in two columns
 * (styles.css, .osbase-cms-lamp-desc), so a long text never wraps under the badge.
 */
export function lampDescription(lamp: PluginLamp | 'badge-minus', label: string, text: string): DocumentFragment {
	return createFragment((frag) => {
		const row = frag.createDiv({ cls: 'osbase-cms-lamp-desc' });
		const icon = row.createSpan({ cls: `osbase-cms-lamp mod-${lamp}`, attr: { 'aria-label': label, role: 'img' } });
		setIcon(icon, lamp);
		row.createSpan({ text });
	});
}

/**
 * A row for another plugin: its state as an icon, what it adds, an Autosetup button (greyed out while
 * it has no script in src/features/setup/plugins.ts or is not enabled) and a button to its page in
 * Obsidian. Also used for SupaBase Jump on the Sync plugin page.
 */
export function pluginRow(tab: OsbaseCmsSettingTab, p: Pick<FeaturePlugin, 'id' | 'name' | 'adds' | 'required'>): SettingDefinition {
	const state = () => pluginState(tab.app, p.id);
	const label = () => (state().enabled ? 'Open' : state().installed ? 'Enable' : 'Install');
	const setup = pluginSetup(p.id);
	return {
		name: p.name,
		desc: `${p.required ? 'Required. ' : ''}${p.adds}${setup === null ? '' : ` Autosetup: ${setup.desc}`}`,
		aliases: [p.id],
		render: (setting: Setting) => {
			const icon = setting.nameEl.createSpan({ cls: `osbase-cms-lamp mod-${lampOf(state())}`, attr: { 'aria-label': `${p.name}: ${STATE_NAMES[lampOf(state())]}`, role: 'img' } });
			setting.nameEl.prepend(icon);
			setIcon(icon, lampOf(state()));
			setting.addButton((b) => {
				b.setButtonText('Autosetup').setDisabled(setup === null || !state().enabled);
				b.setTooltip(setup === null ? `No autosetup for ${p.name} yet.` : state().enabled ? `Set up ${p.name} for the CMS.` : `Enable ${p.name} first.`);
				if (setup !== null) {
					b.onClick(() =>
						void runAction('setup', `Autosetup ${p.name}`, async () => {
							new Notice(await setup.run(tab.plugin));
							tab.update();
						}),
					);
				}
			});
			setting.addButton((b) => b.setButtonText(label()).onClick(() => openPluginPage(p.id)));
		},
	};
}

/** Rows that belong to one feature, between its toggle and its plugins. */
function ownRows(tab: OsbaseCmsSettingTab, f: Feature): SettingDefinitionItem[] {
	const plugin = tab.plugin;
	switch (f.id) {
		case 'properties':
			return [{ name: 'Set property types', desc: 'Gives every property the right input in Obsidian, such as a date picker or a checkbox, your own properties included.', action: action('setup', 'Set property types', () => setTypes(plugin)) }];
		case 'dashboard':
			return [
				{ name: 'Create dashboard', desc: 'Opens the dashboard, CMS.base at the top of your vault, and creates it if needed. An existing one stays as it is.', action: action('dashboard', 'Create dashboard', () => createDashboard(plugin)) },
				{
					name: 'Autosetup',
					desc: dashboardNeedsRepair(plugin)
						? 'CMS.base has views that need Bases CMS, which is not enabled (or tables while it is). Autosetup switches them; your own changes stay.'
						: 'Repairs the dashboard: its views show as cards while Bases CMS is enabled, as tables otherwise, each with a Draft, Scheduled, Expired or Published status. Your own changes stay.',
					action: action('dashboard', 'Repair dashboard', async () => {
						new Notice(await repairDashboardFile(plugin));
						tab.update();
					}),
				},
			];
		case 'commands': {
			const names = pluginCommands(tab.app, plugin.manifest.id);
			return [{ name: 'In the command palette', desc: names.length === 0 ? 'Type CMS in the command palette.' : names.join(', ') }];
		}
		case 'multipage': {
			if (!plugin.settings.features.multipage) return [];
			const wrong = folderNotesMismatch(tab.app);
			const desc = wrong === null ? 'Folder notes is not running.' : wrong.length === 0 ? 'Folder notes is set up the way the CMS needs it.' : `Change its settings, or click Autosetup on its row below: ${wrong.join('; ')}.`;
			const pa = () => plugin.settings.content.postAttachments;
			return [
				{ name: 'Folder notes settings', desc },
				{
					name: 'Store attachments in folder',
					desc: "Each multipage post keeps its images and other files in its own folder, inside the post's folder. Turning it on creates the folders.",
					render: (setting: Setting) => {
						setting.addToggle((t) =>
							t.setValue(pa().on).onChange((v) =>
								void runAction('settings', 'Change setting', async () => {
									pa().on = v;
									await plugin.saveSettings();
									if (v) new Notice(await autosetup(plugin));
									tab.update();
								}),
							),
						);
					},
				},
				{ name: 'Attachments folder', desc: "The folder's path, relative to each post's folder.", visible: () => pa().on, control: { type: 'text', key: 'content.postAttachments.folder', placeholder: '_attachments' } },
			];
		}
		default:
			return [];
	}
}

/**
 * The optional feature's toggle, drawn by the plugin: a refused change (a required plugin is missing)
 * must flip the toggle back, and a declarative control keeps showing the value the user clicked
 * (checked in Obsidian 1.15.1, also after update()).
 */
function featureToggle(tab: OsbaseCmsSettingTab, f: OptionalFeature): SettingDefinition {
	return {
		name: `Use ${f.name.toLowerCase()}`,
		desc: f.desc,
		render: (setting: Setting) => {
			setting.addToggle((toggle) =>
				toggle.setValue(tab.plugin.settings.features[f.id]).onChange((on) => {
					void tab.setFeature(f.id, on).then((done) => {
						if (!done) toggle.setValue(tab.plugin.settings.features[f.id]);
					});
				}),
			);
		},
	};
}

/** The text a feature still to come shows instead of its page. */
export const COMING_LATER = 'Coming in a later version';

/**
 * A feature still to come (OptionalFeature.locked): a row, not a page, so it can't be opened; its
 * toggle is drawn off and disabled. It names the plugin it will require.
 */
function lockedRow(f: OptionalFeature): SettingDefinition {
	const needs = f.complements.filter((p) => p.required).map((p) => p.name);
	return {
		name: f.name,
		desc: `${COMING_LATER}. ${f.desc}${needs.length === 0 ? '' : ` It will need the plugin ${needs.join(' and ')}.`}`,
		aliases: f.complements.map((p) => p.id),
		render: (setting: Setting) => {
			setting.settingEl.addClass('osbase-cms-locked');
			setting.addToggle((t) => t.setValue(false).setDisabled(true).setTooltip(COMING_LATER));
		},
	};
}

function featurePage(tab: OsbaseCmsSettingTab, f: Feature): SettingDefinitionPage {
	const s = () => tab.plugin.settings;
	return {
		type: 'page',
		name: f.name,
		desc: entryDesc(tab, f),
		displayValue: () => (f.mandatory ? 'Always on' : isOn(tab, f) ? 'On' : 'Off'),
		status: () => {
			if (f.id === 'dashboard' && dashboardNeedsRepair(tab.plugin)) return 'warning';
			if (f.mandatory || !s().features[f.id]) return null;
			if (missingRequired(tab, f).length > 0) return 'warning';
			return f.id === 'multipage' && (folderNotesMismatch(tab.app)?.length ?? 0) > 0 ? 'warning' : null;
		},
		items: [
			...(f.mandatory ? [] : [featureToggle(tab, f)]),
			...(f.mandatory ? [{ name: 'Always on', desc: f.desc }] : []),
			...ownRows(tab, f),
			...(f.complements.length === 0 ? [] : [{ type: 'group' as const, heading: 'Complementary plugins', items: f.complements.map((p) => pluginRow(tab, p)) }]),
		],
	};
}

export function featuresPage(tab: OsbaseCmsSettingTab): SettingDefinitionItem {
	return {
		type: 'page',
		name: 'Other features',
		desc: 'What you can do with the CMS. Some features are always on; others you turn on yourself, and they may need another plugin.',
		displayValue: () => `${FEATURES.filter((f) => isOn(tab, f)).length} of ${FEATURES.filter((f) => f.mandatory || f.locked !== true).length} on`,
		status: () => (FEATURES.some((f) => !f.mandatory && tab.plugin.settings.features[f.id] && missingRequired(tab, f).length > 0) ? 'warning' : null),
		items: [
			{ type: 'group', heading: 'Always on', items: FEATURES.filter((f) => f.mandatory).map((f) => featurePage(tab, f)) },
			{ type: 'group', heading: 'Optional', items: FEATURES.filter((f) => !f.mandatory).map((f) => (f.locked === true ? lockedRow(f) : featurePage(tab, f))) },
		],
	};
}
