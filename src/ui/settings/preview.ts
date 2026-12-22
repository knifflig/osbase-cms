/**
 * The group "Preview in Obsidian" of the Website page: where the preview opens, a custom app (a GitHub
 * repository whose release replaces the app osBase CMS delivers), the local server's port (read-only:
 * chosen on first use, src/core/website/port.ts), live updates, and the sub-page Theme (./theme.ts).
 * A custom app has its own design, so the Theme entry gives way to a note while one is set: the
 * settings API can't disable a page entry (checked 1.13–1.15 typings: SettingDefinitionPage has only
 * `visible`), so the entry is hidden and an info row stands in its place.
 * The Supabase URL and the publishable key are SupaBase Jump's (src/adapters/jump.ts).
 */
import type { SettingDefinitionItem } from 'obsidian';
import { isRepo } from '../../core/settings/normalize';
import { localOrigin } from '../../core/website/url';
import type { OsbaseCmsSettingTab } from './tab';
import { themePage } from './theme';

/** The note in place of the Theme entry while a custom app is set. */
export const CUSTOM_APP_THEME_NOTE = 'A custom app has its own design; the theme applies only to the app osBase CMS delivers.';

export function previewGroup(tab: OsbaseCmsSettingTab): SettingDefinitionItem {
	const port = tab.plugin.settings.website.port;
	const customApp = () => tab.plugin.settings.website.app !== '';
	return {
		type: 'group',
		heading: 'Preview in Obsidian',
		items: [
			{
				name: 'Show on website',
				desc: 'Where the globe button opens a note\'s page on your computer. On a phone or tablet it always takes the note\'s tab. The address and key come from SupaBase Jump.',
				control: { type: 'dropdown', key: 'website.place', options: { beside: 'Beside the note', tab: 'In the same tab' } },
			},
			{
				name: 'Use custom app',
				desc: "A GitHub repository (owner/name) whose release of this plugin version has your own website app, used instead of the one osBase CMS delivers; the theme does not apply to it. Use only an app you trust: it runs as it is. Its release needs a .sha256 file next to the zip, which only shows the download arrived whole, not who made it.",
				control: { type: 'text', key: 'website.app', placeholder: 'Empty: the app osBase CMS delivers', validate: (v: string) => (v.trim() === '' || isRepo(v) ? undefined : 'Enter the repository as owner/name, e.g. me/my-website, or leave it empty.') },
			},
			{
				name: 'Address on this computer',
				desc: port === null ? 'Chosen when you first show the website.' : `${localOrigin(port)}: kept, so you stay signed in to your website.`,
			},
			{ name: 'Live updates', desc: 'Open pages of your website update themselves when a note changes. Turn off to save requests on a busy site.', control: { type: 'toggle', key: 'live' } },
			{ ...themePage(tab), visible: () => !customApp() },
			{ name: 'Theme', desc: CUSTOM_APP_THEME_NOTE, visible: customApp },
		],
	};
}
