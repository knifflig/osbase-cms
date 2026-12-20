/**
 * Settings page "Features": what the CMS does (src/core/features.ts), a sub-page per feature. An
 * optional feature's sub-page starts with its toggle; every sub-page ends with a row per
 * complementary plugin that opens Obsidian's page of the plugin.
 *
 * The settings API has no icon or toggle on a sub-page's entry (checked 1.13–1.16 typings), so the
 * entry shows the state as its value ("Always on", "On", "Off") and the plugins' state as a Lucide
 * icon at the start of its description.
 */
import { setIcon, type Setting, type SettingDefinition, type SettingDefinitionItem, type SettingDefinitionPage } from 'obsidian';
import { folderNotesMismatch, lampOf, openPluginPage, pluginCommands, type PluginLamp, pluginState } from '../../adapters/internals';
import { FEATURES, type Feature, type FeaturePlugin, type OptionalFeature } from '../../core/features';
import { createDashboard } from '../../features/dashboard/commands';
import { setTypes } from '../../features/setup/setup';
import { action } from '../action';
import type { SupabaseCmsSettingTab } from './tab';

const STATE_NAMES: Record<PluginLamp, string> = { 'badge-plus': 'not installed', badge: 'installed, not enabled', 'badge-check': 'enabled' };

/** The icon for several plugins: their common state's, or badge-minus when their states differ. */
export function featureLamp(lamps: readonly PluginLamp[]): PluginLamp | 'badge-minus' | null {
	if (lamps.length === 0) return null;
	return lamps.every((l) => l === lamps[0]) ? lamps[0]! : 'badge-minus';
}

/** Required plugins of a feature that are not enabled, with whether they are installed. */
export function missingRequired(tab: SupabaseCmsSettingTab, f: Feature): Array<{ plugin: FeaturePlugin; installed: boolean }> {
	return f.complements.filter((p) => p.required).flatMap((plugin) => {
		const state = pluginState(tab.app, plugin.id);
		return state.enabled ? [] : [{ plugin, installed: state.installed }];
	});
}

function isOn(tab: SupabaseCmsSettingTab, f: Feature): boolean {
	return f.mandatory || tab.plugin.settings.features[f.id];
}

/** The entry's description: the icon of its non-required plugins, then what it does. */
function entryDesc(tab: SupabaseCmsSettingTab, f: Feature): string | DocumentFragment {
	const extra = f.complements.filter((p) => !p.required);
	const states = extra.map((p) => ({ p, lamp: lampOf(pluginState(tab.app, p.id)) }));
	const lamp = featureLamp(states.map((s) => s.lamp));
	if (lamp === null) return f.desc;
	return createFragment((frag) => {
		const icon = frag.createSpan({
			cls: `supabase-cms-lamp mod-${lamp}`,
			attr: { 'aria-label': states.map((s) => `${s.p.name}: ${STATE_NAMES[s.lamp]}`).join('; '), role: 'img' },
		});
		setIcon(icon, lamp);
		frag.appendText(f.desc);
	});
}

/** A row for a complementary plugin: its state, what it adds, and a button to its page in Obsidian. */
function pluginRow(tab: SupabaseCmsSettingTab, p: FeaturePlugin): SettingDefinition {
	const state = () => pluginState(tab.app, p.id);
	const label = () => (state().enabled ? 'Open' : state().installed ? 'Enable' : 'Install');
	return {
		name: p.name,
		desc: `${p.required ? 'Required. ' : ''}${p.adds}`,
		aliases: [p.id],
		render: (setting: Setting) => {
			const icon = setting.nameEl.createSpan({ cls: `supabase-cms-lamp mod-${lampOf(state())}`, attr: { 'aria-label': `${p.name}: ${STATE_NAMES[lampOf(state())]}`, role: 'img' } });
			setting.nameEl.prepend(icon);
			setIcon(icon, lampOf(state()));
			setting.addButton((b) => b.setButtonText(label()).onClick(() => openPluginPage(p.id)));
		},
	};
}

/** Rows that belong to one feature, between its toggle and its plugins. */
function ownRows(tab: SupabaseCmsSettingTab, f: Feature): SettingDefinitionItem[] {
	const plugin = tab.plugin;
	switch (f.id) {
		case 'properties':
			return [{ name: 'Set property types', desc: 'Gives every property the right input in Obsidian, such as a date picker or a checkbox, your own properties included.', action: action('setup', 'Set property types', () => setTypes(plugin)) }];
		case 'dashboard':
			return [{ name: 'Create dashboard', desc: 'Opens the dashboard, CMS.base at the top of your vault, and creates it if needed. An existing one stays as it is.', action: action('dashboard', 'Create dashboard', () => createDashboard(plugin)) }];
		case 'commands': {
			const names = pluginCommands(tab.app, plugin.manifest.id);
			return [{ name: 'In the command palette', desc: names.length === 0 ? 'Type CMS in the command palette.' : names.join(', ') }];
		}
		case 'multipage': {
			if (!plugin.settings.features.multipage) return [];
			const wrong = folderNotesMismatch(tab.app);
			const desc = wrong === null ? 'Folder notes is not running.' : wrong.length === 0 ? 'Folder notes is set up the way the CMS needs it.' : `Change its settings: ${wrong.join('; ')}.`;
			return [{ name: 'Folder notes settings', desc }];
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
function featureToggle(tab: SupabaseCmsSettingTab, f: OptionalFeature): SettingDefinition {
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

function featurePage(tab: SupabaseCmsSettingTab, f: Feature): SettingDefinitionPage {
	const s = () => tab.plugin.settings;
	return {
		type: 'page',
		name: f.name,
		desc: entryDesc(tab, f),
		displayValue: () => (f.mandatory ? 'Always on' : isOn(tab, f) ? 'On' : 'Off'),
		status: () => {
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

export function featuresPage(tab: SupabaseCmsSettingTab): SettingDefinitionItem {
	return {
		type: 'page',
		name: 'Features',
		desc: 'What you can do with the CMS. Some features are always on; others you turn on yourself, and they may need another plugin.',
		displayValue: () => `${FEATURES.filter((f) => isOn(tab, f)).length} of ${FEATURES.length} on`,
		status: () => (FEATURES.some((f) => !f.mandatory && tab.plugin.settings.features[f.id] && missingRequired(tab, f).length > 0) ? 'warning' : null),
		items: [
			{ type: 'group', heading: 'Always on', items: FEATURES.filter((f) => f.mandatory).map((f) => featurePage(tab, f)) },
			{ type: 'group', heading: 'Optional', items: FEATURES.filter((f) => !f.mandatory).map((f) => featurePage(tab, f)) },
		],
	};
}
