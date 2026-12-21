/** The command and ribbon button "Open website" (src/features/website/preview.ts), through runAction. */
import type OsbaseCmsPlugin from '../main';
import { action } from './action';

export const OPEN_WEBSITE = 'open-website';

export function registerWebsite(plugin: OsbaseCmsPlugin): void {
	const open = action('website', 'Open website', () => plugin.website.open());
	plugin.addCommand({ id: OPEN_WEBSITE, name: 'Open website', callback: open });
	plugin.addRibbonIcon('globe', 'Open website', open);
}
