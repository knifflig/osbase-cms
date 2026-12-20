/**
 * New attachments (pasted or dropped images and files) of a CMS note go to the attachments folder of
 * its area: the pages', its content base's, its collection's, or its multipage post's own
 * (src/core/location/folders.ts, attachmentFolderFor). Notes outside the CMS keep Obsidian's own
 * "Default location for new attachments".
 *
 * Unofficial API: Obsidian has no hook for the attachment folder. Paste, drop and the public
 * FileManager.getAvailablePathForAttachment all go through Vault.getAvailablePathForAttachments
 * (name, extension, note) (checked in Obsidian 1.15). It is wrapped with monkey-around 3.0.0, which
 * restores the original on unload and keeps other plugins' wrappers working. Checked and not used:
 * the plugins Custom Attachment Location and Attachment Management (their own per-note templates,
 * not folders that follow these settings; a user would configure everything twice).
 */
import { around } from 'monkey-around';
import { type App, TFile, type Vault } from 'obsidian';
import { attachmentFolderFor } from '../core/location/folders';
import { locate } from '../core/location/locate';
import type { CmsSettings } from '../core/settings/types';
import { logger } from '../log/logger';
import { availablePath, ensureFolder } from './vault';

const log = logger('vault');

type AttachmentPath = (name: string, extension: string, note: TFile | null) => Promise<string>;
type WithAttachments = Vault & { getAvailablePathForAttachments?: AttachmentPath };

/** The folder for new attachments of the note at `notePath`, or null to leave it to Obsidian. */
export function attachmentFolderOf(settings: CmsSettings, notePath: string): string | null {
	const loc = locate(notePath, settings);
	return loc === null ? null : attachmentFolderFor(settings, loc);
}

/**
 * Wraps the vault's attachment path. Returns the function that removes the wrapper (for
 * Plugin.register), or null if this Obsidian has no such method: then nothing changes.
 */
export function routeAttachments(app: App, settings: () => CmsSettings): (() => void) | null {
	const vault = app.vault as WithAttachments;
	if (typeof vault.getAvailablePathForAttachments !== 'function') {
		log.warning('This Obsidian version has no attachment path to route; new attachments go where Obsidian puts them.');
		return null;
	}
	return around(vault as Required<WithAttachments>, {
		getAvailablePathForAttachments: (next: AttachmentPath) =>
			async function (this: Vault, name: string, extension: string, note: TFile | null): Promise<string> {
				const folder = note instanceof TFile ? attachmentFolderOf(settings(), note.path) : null;
				if (folder === null) return next.call(this, name, extension, note);
				await ensureFolder(app, folder);
				const path = availablePath(app, folder, name, extension);
				log.debug('New attachment of {note} goes to {path}.', { note: note?.path, path });
				return path;
			},
	});
}
