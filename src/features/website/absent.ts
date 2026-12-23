/**
 * Why a note is not on the website, for the preview's "Not on the website" page: its place, its
 * properties through Obsidian's metadataCache and, only when nothing else explains it, the plugin's own
 * check (src/features/check/check.ts). The rule is src/core/website/absent.ts.
 */
import type { App } from 'obsidian';
import { locate } from '../../core/location/locate';
import { type Absence, absentReason } from '../../core/website/absent';
import type { CmsSettings } from '../../core/settings/types';
import { logger } from '../../log/logger';
import { errorData } from '../../log/record';
import { checkNote } from '../check/check';

const log = logger('website');

/**
 * The reason the note at `path` has no address; logged at info. Never throws: when the note can't be
 * read or checked, the reason is `not-synced` (logged at warning), whose page offers Check again.
 */
export function absenceOf(app: App, settings: CmsSettings, path: string, now = Date.now()): Absence {
	let absence: Absence;
	try {
		const file = app.vault.getFileByPath(path);
		const frontmatter = (file === null ? undefined : app.metadataCache.getFileCache(file)?.frontmatter) ?? {};
		const loc = locate(path, settings);
		absence = absentReason(path, loc, frontmatter, settings, () => (file === null ? [] : checkNote(app, file, settings).map((f) => f.code)), now);
	} catch (e) {
		log.warning('Could not tell why {path} is not on the website: {reason}', { path, reason: e instanceof Error ? e.message : String(e), error: errorData(e) });
		absence = { reason: 'not-synced', state: null, date: null };
	}
	log.info('{path} is not on the website: {reason}', { path, reason: absence.reason, state: absence.state });
	return absence;
}
