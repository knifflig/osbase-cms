/** Helpers and rows several settings pages use. */
import { Notice, type SettingDefinition, type SettingDefinitionItem, type SettingDefinitionList } from 'obsidian';
import { isDefault } from '../../core/settings/defaults';
import { listTitle, mainLanguage } from '../../core/settings/names';
import { nameProblem } from '../../core/rules/names';
import { PROPERTIES } from '../../core/schema/properties';
import type { LinkProperty, LinkType } from '../../core/settings/types';
import { autosetup } from '../../features/structure/manage';
import { action } from '../action';
import { NameModal } from '../modals/name';
import type { SupabaseCmsSettingTab } from './tab';

/** The choices of a link property's Type. */
export const LINK_TYPE_NAMES: Record<LinkType, string> = { single: 'Single entry', list: 'List' };

/** Names of the built-in properties: a registered property may not reuse them. */
export const BUILTIN = PROPERTIES.map((p) => p.name);

export function capital(s: string): string {
	return s.charAt(0).toUpperCase() + s.slice(1);
}

export function count(n: number, one: string, many: string): string {
	return `${n} ${n === 1 ? one : many}`;
}

/** Title and description of a listing in the main language (the other languages: Website → Languages → Names). */
export function nameRows(tab: SupabaseCmsSettingTab, key: string): SettingDefinitionItem[] {
	const main = mainLanguage(tab.plugin.settings);
	return [
		{ name: 'Title', desc: 'The heading of its overview page in the main language. For other languages: Website → Languages → Names.', control: { type: 'text', key: `${key}.names.${main}.title` } },
		{ name: 'Description', desc: 'A short description for its overview page, in the main language.', control: { type: 'textarea', key: `${key}.names.${main}.description` } },
	];
}

/** The titles and descriptions of the listings in one language: every content base and collection. */
export function namesList(tab: SupabaseCmsSettingTab, code: string): SettingDefinitionList {
	const s = tab.plugin.settings;
	const lists = [
		...s.content.bases.map((b, i) => ({ item: b, key: `content.bases.${i}.names.${code}` })),
		...s.collections.items.map((c, i) => ({ item: c, key: `collections.items.${i}.names.${code}` })).filter((x) => x.item.kind !== 'media'),
	];
	return {
		type: 'list',
		heading: 'Names',
		emptyState: 'No content bases or collections.',
		items: lists.map(({ item, key }) => ({
			type: 'page' as const,
			name: item.name,
			displayValue: () => listTitle(tab.plugin.settings, item, code),
			items: [
				{ name: 'Title', control: { type: 'text' as const, key: `${key}.title`, placeholder: listTitle(tab.plugin.settings, item, mainLanguage(tab.plugin.settings)) } },
				{ name: 'Description', control: { type: 'textarea' as const, key: `${key}.description` } },
			],
		})),
	};
}

/** Properties of pages or a content base: each links to the entries of one collection. */
export function linkPropertyList(tab: SupabaseCmsSettingTab, key: string, props: LinkProperty[], kind: 'baseProperty' | null): SettingDefinitionList {
	const options = Object.fromEntries(tab.plugin.settings.collections.items.filter((c) => c.kind !== 'media').map((c) => [c.name, c.name]));
	const def = (name: string) => kind !== null && isDefault(tab.plugin.settings, kind, name);
	const message = 'Notes keep the property, but it is no longer published.';
	return {
		type: 'list',
		heading: 'Properties',
		emptyState: 'Only the built-in properties. Add one to link notes to a collection, such as their authors.',
		items: props.map((p, j) => ({
			type: 'page' as const,
			name: p.name,
			displayValue: () => (props[j]?.type === 'list' ? `List of ${props[j]?.collection ?? ''}` : `Entry of ${props[j]?.collection ?? ''}`),
			status: () => (tab.plugin.settings.collections.items.some((c) => c.name === props[j]?.collection) ? null : 'warning'),
			items: [
				{ name: 'Name', desc: 'The name of the property, as you write it in notes.', control: { type: 'text' as const, key: `${key}.${j}.name`, disabled: def(p.name), validate: (v: string) => nameProblem(v, props.filter((_, k) => k !== j).map((x) => x.name), BUILTIN) ?? undefined } },
				{ name: 'Collection', desc: 'The collection its links point to. Links to anything else are not published.', control: { type: 'dropdown' as const, key: `${key}.${j}.collection`, options, disabled: def(p.name) } },
				{ name: 'Type', desc: 'One link, or a list of links such as several authors. Values of another kind are not published.', control: { type: 'dropdown' as const, key: `${key}.${j}.type`, options: LINK_TYPE_NAMES, disabled: def(p.name) } },
				tab.deleteRow(`the property ${p.name}`, def(p.name), message, () => tab.removeAt(props, j)),
			],
		})),
		onDelete: tab.listDelete(
			(j) => `the property ${props[j]?.name ?? ''}`,
			(j) => def(props[j]?.name ?? ''),
			() => message,
			(j) => tab.removeAt(props, j),
		),
		onReorder: (a, b) => tab.move(props, a, b),
		addItem: {
			name: 'Add property',
			action: () =>
				new NameModal(tab.app, 'New property', 'The property name in the notes, e.g. audience.', props.map((p) => p.name), (name) => {
					const collection = options[name] ?? Object.keys(options)[0] ?? '';
					props.push({ name, collection, type: 'single' });
					tab.changed();
				}, BUILTIN).open(),
		},
	};
}

/** On Pages, Content bases and Collections: creates what the settings name that is missing. */
export function autosetupRow(tab: SupabaseCmsSettingTab): SettingDefinition {
	return {
		name: 'Autosetup',
		desc: "Creates the folders these settings need that don't exist yet, attachments folders included, and missing home pages. While the footer menu is empty, it also creates draft footer pages and lists them there.",
		action: action('structure', 'Autosetup', async () => new Notice(await autosetup(tab.plugin))),
	};
}
