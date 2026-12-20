/**
 * The CMS dashboard: one Base (`CMS.base` at the vault root, Obsidian's core Bases plugin) with a view
 * per content base, pages, drafts, scheduled notes and each collection.
 *
 * Component: Obsidian Bases (core). With the community plugin Bases CMS (id `bases-cms`, 0.5.15,
 * view type `cms`, options checked in its src/shared/settings-schema.ts) the views are cards with
 * cover, date, draft badge and bulk actions; without it they are core table views. Checked and not
 * used: our own view; Bases CMS already provides cards and bulk publish.
 */
import { homeFolder } from '../location/folders';
import type { CmsSettings } from '../settings/types';

interface View {
	name: string;
	filter: string;
	sort: { property: string; direction: 'ASC' | 'DESC' };
	columns: string[];
	image: boolean;
}

function q(s: string): string {
	return JSON.stringify(s);
}

function capital(s: string): string {
	return s.charAt(0).toUpperCase() + s.slice(1);
}

/** The base at the vault root: a view per content base, pages, drafts, scheduled notes and each collection. */
export function dashboardBase(settings: CmsSettings, cards = false): string {
	const inFolder = (f: string | null) => (f === null || f === '' ? 'false' : `file.inFolder(${q(f)})`);
	// one row per post: notes directly in the base folder and the start pages of multipage posts
	// (the note named like its folder, one level down); the other pages of a post stay out. Without
	// Multipage content every note of the base is a post.
	const posts = (f: string | null) =>
		f === null || f === '' ? 'false' : settings.features.multipage ? `file.folder == ${q(f)} || file.folder == ${q(f + '/')} + file.basename` : inFolder(f);
	const articles = [inFolder(settings.pages.folder), ...settings.content.bases.map((b) => inFolder(homeFolder(settings, 'content', b.name)))].join(' || ');
	const views: View[] = [
		...settings.content.bases.map((b): View => ({
			name: capital(b.name),
			filter: posts(homeFolder(settings, 'content', b.name)),
			sort: { property: 'note.date', direction: 'DESC' },
			columns: ['note.title', 'note.date', 'note.draft', 'note.tags', ...b.properties.map((p) => `note.${p.name}`)],
			image: true,
		})),
		{ name: 'Pages', filter: inFolder(settings.pages.folder), sort: { property: 'file.path', direction: 'ASC' }, columns: ['note.title', 'note.up', 'note.order', 'note.draft'], image: true },
		{ name: 'Drafts', filter: `(${articles}) && draft != false`, sort: { property: 'file.mtime', direction: 'DESC' }, columns: ['note.title', 'file.folder', 'file.mtime'], image: false },
		{ name: 'Scheduled', filter: `(${articles}) && draft == false && date > now()`, sort: { property: 'note.date', direction: 'ASC' }, columns: ['note.title', 'note.date'], image: false },
		...settings.collections.items.map((c): View => ({
			name: capital(c.name),
			filter: inFolder(homeFolder(settings, 'collection', c.name)),
			sort: { property: c.kind === 'media' ? 'file.name' : 'note.title', direction: 'ASC' },
			columns: c.kind === 'media'
				? ['note.file', 'note.alt', 'note.caption', 'note.width', 'note.height']
				: ['note.title', 'note.description', ...(c.nested ? ['note.up'] : []), ...c.properties.map((p) => `note.${p.name}`)],
			image: false,
		})),
	];

	const lines = [
		'# Created by SupaBase CMS ("Create dashboard"). Edit freely; the command does not overwrite it.',
		'filters:',
		'  and:',
		`    - file.ext == "md"`,
		'views:',
	];
	for (const v of views) {
		lines.push(`  - type: ${cards ? 'cms' : 'table'}`, `    name: ${v.name}`, '    filters:', '      and:', `        - ${q(v.filter)}`);
		lines.push('    sort:', `      - property: ${v.sort.property}`, `        direction: ${v.sort.direction}`);
		if (cards) {
			lines.push(
				'    titleProperty: note.title',
				'    descriptionProperty: note.description',
				`    imageFormat: ${v.image ? 'cover' : 'none'}`,
				...(v.image ? ['    imageProperty: note.cover', '    fallbackToEmbeds: if-empty'] : []),
				'    showDate: true',
				'    dateProperty: note.date',
				'    showDraftStatus: true',
				'    draftStatusProperty: note.draft',
				'    showTags: true',
				'    tagsProperty: note.tags',
			);
		} else {
			lines.push('    order:', ...['file.name', ...v.columns].map((c) => `      - ${c}`));
		}
	}
	return lines.join('\n') + '\n';
}
