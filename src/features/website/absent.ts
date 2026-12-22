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
import { checkNote } from '../check/check';

const log = logger('website');

/** The reason the note at `path` has no address; logged at info. */
export function absenceOf(app: App, settings: CmsSettings, path: string, now = Date.now()): Absence {
	const file = app.vault.getFileByPath(path);
	const frontmatter = (file === null ? undefined : app.metadataCache.getFileCache(file)?.frontmatter) ?? {};
	const loc = locate(path, settings);
	const absence = absentReason(path, loc, frontmatter, settings, () => (file === null ? [] : checkNote(app, file, settings).map((f) => f.code)), now);
	log.info('{path} is not on the website: {reason}', { path, reason: absence.reason });
	return absence;
}
