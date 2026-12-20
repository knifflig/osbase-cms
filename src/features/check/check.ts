/**
 * "Check" commands: the rules of one note (src/core/schema/validate.ts) plus the link checks the
 * database also makes, done with Obsidian's own resolver (metadataCache) instead of a second one.
 * Rules that need the published site (taken addresses, cycles) are only in the database
 * (public.cms_issues).
 */
import type { App, TFile } from 'obsidian';
import { filesIn } from '../../adapters/folders';
import { cmsRoots, homeFolder, inAttachmentsFolder } from '../../core/location/folders';
import { linkPropertiesOf, locate } from '../../core/location/locate';
import { ICON_IMAGE_RE, linkpath, parseLink, propertyValues, unresolvedCode } from '../../core/rules/links';
import { PROPERTIES } from '../../core/schema/properties';
import { type Issue, kindOf, MULTIPAGE_PROPERTIES, validateNote } from '../../core/schema/validate';
import type { CmsSettings } from '../../core/settings/types';
import { logger } from '../../log/logger';

const log = logger('check');

export interface Finding extends Omit<Issue, 'code'> {
	file: TFile;
	code: Issue['code'] | 'broken-link' | 'missing-media' | 'unknown-entry';
}

const values = propertyValues;

/** Attachments that a media note gives alternative text, by path. */
function mediaAlts(app: App, settings: CmsSettings): Set<string> {
	const alts = new Set<string>();
	for (const file of filesIn(app, [settings.collections.folder], 'md')) {
		const loc = locate(file.path, settings);
		if (loc === null || kindOf(loc, settings) !== 'media') continue;
		const fm = app.metadataCache.getFileCache(file)?.frontmatter;
		if (fm === undefined || typeof fm['alt'] !== 'string' || fm['alt'].trim() === '') continue;
		const link = values(fm['file'])
			.map(parseLink)
			.find((l) => l !== null && 'target' in l);
		const dest = link && 'target' in link ? app.metadataCache.getFirstLinkpathDest(linkpath(link.target), file.path) : null;
		if (dest !== null) alts.add(dest.path);
	}
	return alts;
}

export function checkNote(app: App, file: TFile, settings: CmsSettings, alts = mediaAlts(app, settings)): Finding[] {
	const cache = app.metadataCache.getFileCache(file);
	const fm = (cache?.frontmatter ?? {}) as Record<string, unknown>;
	const loc = locate(file.path, settings);
	const resolve = (target: string) => app.metadataCache.getFirstLinkpathDest(linkpath(target), file.path);
	const hasAlt = (target: string) => {
		const dest = resolve(target);
		return dest !== null && alts.has(dest.path);
	};
	const embeds = (cache?.embeds ?? []).map((e) => {
		const link = parseLink(e.original);
		return { target: e.link, label: link !== null && 'target' in link ? link.label : null };
	});
	const findings: Finding[] = validateNote(fm, loc, settings, embeds, hasAlt).map((i) => ({ ...i, file }));
	if (loc === null) return findings;

	// a note in a post folder belongs to the post whose start page is named like the folder
	if (loc.post !== null) {
		const start = `${homeFolder(settings, 'content', loc.name) ?? ''}/${loc.post}/${loc.post}.md`;
		if (app.vault.getFileByPath(start) === null) {
			findings.push({ file, code: 'missing-start-page', message: `The post folder ${loc.post} has no start page ${loc.post}.md, so its notes are not published.` });
		}
	}

	// links in the text
	// as in cms.rebuild: only an embed of a file with an extension is missing media, a plain link is broken
	const embedded = new Set((cache?.embeds ?? []).map((e) => linkpath(e.link)));
	for (const target of Object.keys(app.metadataCache.unresolvedLinks[file.path] ?? {})) {
		findings.push({ file, code: unresolvedCode(target, embedded.has(target)), message: `"${target}" does not exist.` });
	}
	// built-in link properties
	const kind = kindOf(loc, settings);
	const ignored: readonly string[] = settings.features.multipage ? [] : MULTIPAGE_PROPERTIES;
	for (const prop of PROPERTIES.filter((p) => p.link !== undefined && (!p.for || p.for.includes(kind)) && !ignored.includes(p.name))) {
		for (const raw of values(fm[prop.name])) {
			const link = parseLink(raw);
			if (link === null || !('target' in link)) continue;
			if (prop.name === 'icon' && !raw.trim().startsWith('[') && !ICON_IMAGE_RE.test(link.target)) continue;
			const dest = resolve(link.target);
			if (dest === null) {
				findings.push({ file, code: prop.link === 'media' ? 'missing-media' : 'broken-link', message: `${prop.name}: "${link.target}" does not exist.` });
			} else if (prop.link === 'media' && dest.extension === 'md') {
				findings.push({ file, code: 'missing-media', message: `${prop.name}: "${link.target}" is a note, not an attachment.` });
			}
		}
	}
	// properties that link to the entries of a collection (the database leaves other values out)
	for (const prop of linkPropertiesOf(settings, loc)) {
		const all = values(fm[prop.name]);
		for (const raw of prop.type === 'list' ? all : all.slice(0, 1)) {
			const link = parseLink(raw);
			const dest = link !== null && 'target' in link ? resolve(link.target) : null;
			const target = dest === null ? null : locate(dest.path, settings);
			if (target === null || target.area !== 'collection' || target.name !== prop.collection) {
				findings.push({ file, code: 'unknown-entry', message: `${prop.name}: "${raw}" is not an entry of the collection ${prop.collection}; it is left out.` });
			}
		}
	}
	return findings;
}

export function checkAll(app: App, settings: CmsSettings): Finding[] {
	const alts = mediaAlts(app, settings);
	const roots = cmsRoots(settings);
	return filesIn(app, roots, 'md')
		// processed notes, and notes in one of the three folders that are not (e.g. an unregistered base);
		// a folder at the vault root ('') walks the root, so keep only what belongs to the CMS
		.filter((f) => locate(f.path, settings) !== null || roots.some((r) => r !== '' && f.path.startsWith(r + '/')))
		// notes in an attachments folder (of an area, or of a multipage post: locate leaves those out)
		.filter((f) => !inAttachmentsFolder(settings, f.path))
		.sort((a, b) => a.path.localeCompare(b.path))
		.flatMap((f) => {
			log.trace('Checking {path}.', { path: f.path });
			return checkNote(app, f, settings, alts);
		});
}
