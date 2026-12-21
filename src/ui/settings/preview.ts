/**
 * The group "Preview in Obsidian" of the Website page: the publishable key, the release repository
 * and the local server's port (read-only: chosen on first use, src/core/website/port.ts).
 */
import type { SettingDefinitionItem } from 'obsidian';
import { DEFAULT_RELEASE_REPO } from '../../core/settings/defaults';
import { isRepo } from '../../core/settings/normalize';
import { localOrigin } from '../../core/website/url';
import type { OsbaseCmsSettingTab } from './tab';

export function previewGroup(tab: OsbaseCmsSettingTab): SettingDefinitionItem {
	const port = tab.plugin.settings.website.port;
	return {
		type: 'group',
		heading: 'Preview in Obsidian',
		items: [
			{
				name: 'Publishable key',
				desc: "Your Supabase project's publishable key (Project settings → API keys). It is public by design: every visitor's browser gets it. Never enter a secret key here.",
				control: { type: 'text', key: 'website.publishableKey', placeholder: 'sb_publishable_…' },
			},
			{
				name: 'Release repository',
				desc: "The GitHub repository whose release of this plugin version has the website. Change it only for a fork you trust: its website runs as it is. Its release needs a .sha256 file next to the zip, which only shows the download arrived whole, not who made it.",
				control: { type: 'text', key: 'website.releaseRepo', placeholder: DEFAULT_RELEASE_REPO, validate: (v: string) => (isRepo(v) ? undefined : 'Enter the repository as owner/name, e.g. knifflig/osbase-cms.') },
			},
			{
				name: 'Address on this computer',
				desc: port === null ? 'Chosen when you first open the website.' : `${localOrigin(port)}: kept, so you stay signed in to your website.`,
			},
		],
	};
}
