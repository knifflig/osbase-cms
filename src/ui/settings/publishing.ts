/**
 * Settings page "Publishing", above Logging:
 *  - Preview: Previews (on by default; off turns the whole preview off, src/ui/website.ts, and hides
 *    the rest of the section), where the globe opens a note's page, the address of the local server
 *    (chosen on first use, src/core/website/port.ts; selectable, with a copy button) and live updates;
 *  - App settings: the sub-page Theme (./theme.ts), Use custom app and its repository, a GitHub
 *    repository whose release replaces the app osBase CMS delivers. While a custom app is in use, its
 *    state shows as a badge like the Other features page's (./features.ts: green when its release
 *    works, orange while it is checked or when it can't be used), with a button that checks again. The
 *    check (src/features/website/build.ts, checkCustomApp) runs when the page opens, after a change and
 *    on that button.
 * The Supabase URL and the publishable key are SupaBase Jump's (src/adapters/jump.ts).
 */
import { Notice, setIcon, type Setting, type SettingDefinition, type SettingDefinitionPage } from 'obsidian';
import { writeClipboard } from '../../adapters/clipboard';
import { customAppActive } from '../../core/settings/defaults';
import { isRepo } from '../../core/settings/normalize';
import { localOrigin } from '../../core/website/url';
import type { CustomAppStatus } from '../../features/website/preview';
import { runAction } from '../action';
import type { OsbaseCmsSettingTab } from './tab';
import { themePage } from './theme';

/** A custom app's design is its own. */
export const CUSTOM_APP_THEME_NOTE = 'A custom app has its own design; the theme applies only to the app osBase CMS delivers.';

/** The badge of the custom app's state, with its label and text. */
export function customAppBadge(status: CustomAppStatus | null): { lamp: 'badge' | 'badge-check'; label: string; text: string } {
	if (status === null || status.state === 'checking') return { lamp: 'badge', label: 'Custom app: checking', text: "Checking the custom app's release for this version…" };
	if (status.ok) return { lamp: 'badge-check', label: 'Custom app: working', text: `Working: ${status.repo} has a website for this version.` };
	return { lamp: 'badge', label: 'Custom app: not working', text: `Not working: the preview can't show your website with it. ${status.reason}` };
}

/** Copies a text to the clipboard and says so. Throws ClipboardError. */
async function copy(text: string, what: string): Promise<void> {
	await writeClipboard(text, what);
	new Notice('Copied');
}

/** The local server's address: selectable text, and a button that copies it. */
function addressRow(tab: OsbaseCmsSettingTab, visible: () => boolean): SettingDefinition {
	const port = tab.plugin.settings.website.port;
	if (port === null) return { name: 'Address on this computer', desc: 'Chosen when you first show the website.', visible };
	const address = localOrigin(port);
	return {
		name: 'Address on this computer',
		desc: createFragment((frag) => {
			frag.createEl('code', { text: address, cls: 'osbase-cms-selectable' });
			frag.appendText(': kept, so you stay signed in to your website.');
		}),
		aliases: [address],
		visible,
		render: (setting: Setting) => {
			setting.addExtraButton((b) => b.setIcon('copy').setTooltip('Copy address').onClick(() => void runAction('website', 'Copy address', () => copy(address, 'address'))));
		},
	};
}

/** The custom app's state as a badge, and a button that checks it again; the check runs once per opening of the settings. */
function statusRow(tab: OsbaseCmsSettingTab, visible: () => boolean): SettingDefinition {
	const badge = customAppBadge(tab.plugin.website.customApp);
	return {
		name: 'Custom app status',
		desc: badge.text,
		visible,
		render: (setting: Setting) => {
			const icon = setting.nameEl.createSpan({ cls: `osbase-cms-lamp mod-${badge.lamp}`, attr: { 'aria-label': badge.label, role: 'img' } });
			setting.nameEl.prepend(icon);
			setIcon(icon, badge.lamp);
			setting.addExtraButton((b) => b.setIcon('rotate-ccw').setTooltip('Check again').onClick(() => void tab.checkCustomApp()));
			tab.checkCustomAppOnOpen();
		},
	};
}

export function publishingPage(tab: OsbaseCmsSettingTab): SettingDefinitionPage {
	const website = () => tab.plugin.settings.website;
	const previews = () => website().previews;
	const useCustomApp = () => website().useCustomApp;
	const broken = () => {
		const s = tab.plugin.website.customApp;
		return s !== null && s.state === 'done' && !s.ok;
	};
	return {
		type: 'page',
		name: 'Publishing',
		desc: "See your notes as your website shows them, and choose the website's look and app.",
		displayValue: () => (previews() ? 'Previews on' : 'Previews off'),
		status: () => (customAppActive(website()) && broken() ? 'warning' : null),
		items: [
			{
				type: 'group',
				heading: 'Preview',
				items: [
					{
						name: 'Previews',
						desc: "Show your notes as your website shows them, in Obsidian: the globe in the ribbon and in each note's header, and the preview commands. Off: none of them, open previews close, and the website on this computer stops.",
						control: { type: 'toggle', key: 'website.previews' },
					},
					{
						name: 'Show on website',
						desc: "Where the globe button opens a note's page on your computer. On a phone or tablet it always takes the note's tab. The address and key come from SupaBase Jump.",
						visible: previews,
						control: { type: 'dropdown', key: 'website.place', options: { beside: 'Beside the note', tab: 'In the same tab' } },
					},
					addressRow(tab, previews),
					{ name: 'Live update', desc: 'Open pages of your website update themselves when a note changes. Turn off to save requests on a busy site.', visible: previews, control: { type: 'toggle', key: 'live' } },
				],
			},
			{
				type: 'group',
				heading: 'App settings',
				items: [
					themePage(tab),
					{
						name: 'Use custom app',
						desc: `Use your own website app from a GitHub repository instead of the one osBase CMS delivers. ${CUSTOM_APP_THEME_NOTE} Use only an app you trust: it runs as it is.`,
						control: { type: 'toggle', key: 'website.useCustomApp' },
					},
					{
						name: 'Custom app repository',
						desc: "The repository as owner/name. Its release of this plugin version needs the website as a zip with a .sha256 file next to it, which only shows the download arrived whole, not who made it. Empty: the app osBase CMS delivers.",
						visible: useCustomApp,
						control: { type: 'text', key: 'website.app', placeholder: 'owner/name', validate: (v: string) => (v.trim() === '' || isRepo(v) ? undefined : 'Enter the repository as owner/name, e.g. me/my-website, or leave it empty.') },
					},
					statusRow(tab, () => customAppActive(website())),
				],
			},
		],
	};
}
