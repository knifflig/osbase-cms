/**
 * The CMS dashboard: one Base (`CMS.base` at the vault root, Obsidian's core Bases plugin) with a view
 * per content base, pages, drafts, scheduled notes and each collection.
 *
 * Component: Obsidian Bases (core). With the community plugin Bases CMS (id `bases-cms`, 0.5.15,
 * view type `cms`, options checked in its src/shared/settings-schema.ts) the views are cards with
 * cover, date, status and bulk actions; without it they are core table views. Every view carries the
 * keys of both, so switching the type (repairDashboard) is all it takes when Bases CMS is turned on or
 * off. Checked and not used: our own view; Bases CMS already provides cards and bulk publish.
 */
import { homeFolder } from '../location/folders';
import type { CmsSettings } from '../settings/types';

interface View {
	name: string;
	filter: string;
	sort: { property: string; direction: 'ASC' | 'DESC' };
	columns: string[];
	image: boolean;
	/** Shows the publishing status (formula.status): views of pages and content. */
	status: boolean;
}

/** The status formula's name: a view's column `formula.status`. */
export const STATUS_FORMULA = 'status';
/**
 * The publishing status from the note's own properties, as cms.entry_is_published reads them: Draft
 * (draft is not false), Scheduled (date still to come), Expired (expires has passed) or Published.
 * What only the database knows (an address another note already has, a content note without a date)
 * shows in Check all content, not here.
 */
export const STATUS = 'if(draft != false, "Draft", if(date > now(), "Scheduled", if(expires && expires <= now(), "Expired", "Published")))';
/** Status formulas this plugin wrote before; repair replaces them with STATUS. */
const OLD_STATUS = ['if(draft != false, "Draft", if(date > now(), "Scheduled", "Published"))'];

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
			columns: ['note.title', 'note.date', 'note.tags', ...b.properties.map((p) => `note.${p.name}`)],
			image: true,
			status: true,
		})),
		{ name: 'Pages', filter: inFolder(settings.pages.folder), sort: { property: 'file.path', direction: 'ASC' }, columns: ['note.title', 'note.up', 'note.order'], image: true, status: true },
		{ name: 'Drafts', filter: `(${articles}) && draft != false`, sort: { property: 'file.mtime', direction: 'DESC' }, columns: ['note.title', 'file.folder', 'file.mtime'], image: false, status: false },
		{ name: 'Scheduled', filter: `(${articles}) && draft == false && date > now()`, sort: { property: 'note.date', direction: 'ASC' }, columns: ['note.title', 'note.date'], image: false, status: false },
		...settings.collections.items.map((c): View => ({
			name: capital(c.name),
			filter: inFolder(homeFolder(settings, 'collection', c.name)),
			sort: { property: c.kind === 'media' ? 'file.name' : 'note.title', direction: 'ASC' },
			columns: c.kind === 'media'
				? ['note.file', 'note.alt', 'note.caption', 'note.width', 'note.height']
				: ['note.title', 'note.description', ...(c.nested ? ['note.up'] : []), ...c.properties.map((p) => `note.${p.name}`)],
			image: false,
			status: false,
		})),
	];

	const lines = [
		'# Created by SupaBase CMS ("Create dashboard"). Edit freely; the command does not overwrite it.',
		'# Each view works as a core table and as Bases CMS cards: Repair dashboard switches the type.',
		'filters:',
		'  and:',
		`    - file.ext == "md"`,
		'formulas:',
		`  ${STATUS_FORMULA}: ${q(STATUS)}`,
		'views:',
	];
	for (const v of views) {
		lines.push(`  - type: ${cards ? 'cms' : 'table'}`, `    name: ${v.name}`, '    filters:', '      and:', `        - ${q(v.filter)}`);
		lines.push('    sort:', `      - property: ${v.sort.property}`, `        direction: ${v.sort.direction}`);
		// core table: its columns
		lines.push('    order:', ...['file.name', ...(v.status ? [`formula.${STATUS_FORMULA}`] : []), ...v.columns].map((c) => `      - ${c}`));
		// Bases CMS cards: its options (core Bases ignores them). Its own badge knows only Draft and
		// Published, so the card shows the status formula instead.
		lines.push(
			'    titleProperty: note.title',
			'    descriptionProperty: note.description',
			`    imageFormat: ${v.image ? 'cover' : 'none'}`,
			...(v.image ? ['    imageProperty: note.cover', '    fallbackToEmbeds: if-empty'] : []),
			'    showDate: true',
			'    dateProperty: note.date',
			'    showDraftStatus: false',
			...(v.status ? [`    propertyDisplay1: formula.${STATUS_FORMULA}`] : []),
			'    showTags: true',
			'    tagsProperty: note.tags',
		);
	}
	return lines.join('\n') + '\n';
}

/** The type the dashboard's views should have: Bases CMS cards while it is enabled, else core tables. */
export function viewType(cards: boolean): 'cms' | 'table' {
	return cards ? 'cms' : 'table';
}

/** The types of the views in a dashboard file (`  - type: x` at the views' level). */
export function viewTypes(text: string): string[] {
	return [...text.matchAll(/^ {2}- type: (\S+)\s*$/gm)].map((m) => m[1]!);
}

/**
 * Repairs a dashboard without touching what the user changed: only the views' type lines switch
 * between Bases CMS cards (`cms`) and core tables (`table`), the status formula is added if missing
 * (or updated if it is one this plugin wrote before),
 * a card or table view without table columns (one created before both kinds were kept) gets them, and
 * a card view still showing Bases CMS's own draft badge as created earlier (showDraftStatus true with
 * note.draft) shows the status instead. Views of other types (the user's own) stay.
 */
export function repairDashboard(text: string, cards: boolean): string {
	const want = viewType(cards);
	let out = text.replace(/^( {2}- type: )(cms|table)(\s*)$/gm, (_m, head: string, _t: string, tail: string) => `${head}${want}${tail}`);
	out = withColumns(out);
	if (!/^formulas:\s*$/m.test(out)) {
		const formula = `formulas:\n  ${STATUS_FORMULA}: ${q(STATUS)}\n`;
		out = /^views:\s*$/m.test(out) ? out.replace(/^views:\s*$/m, `${formula}views:`) : `${out}${out.endsWith('\n') ? '' : '\n'}${formula}`;
	} else if (!new RegExp(`^ {2}${STATUS_FORMULA}:`, 'm').test(out)) {
		out = out.replace(/^formulas:\s*$/m, `formulas:\n  ${STATUS_FORMULA}: ${q(STATUS)}`);
	}
	for (const old of OLD_STATUS) out = out.replace(`  ${STATUS_FORMULA}: ${q(old)}`, `  ${STATUS_FORMULA}: ${q(STATUS)}`);
	out = out.replace(/^ {4}showDraftStatus: true\n {4}draftStatusProperty: note\.draft\n/gm, `    showDraftStatus: false\n    propertyDisplay1: formula.${STATUS_FORMULA}\n`);
	return out;
}

/** Adds table columns to each cms or table view that has none, after its name (or its type line). */
function withColumns(text: string): string {
	const parts = text.split(/(?=^ {2}- type: )/m);
	return parts
		.map((block) => {
			if (!/^ {2}- type: (cms|table)\s*$/m.test(block) || /^ {4}order:\s*$/m.test(block)) return block;
			const status = /^ {4}(showDraftStatus: true|draftStatusProperty: note\.draft|propertyDisplay1: formula\.status)\s*$/m.test(block);
			const order = ['    order:', ...['file.name', ...(status ? [`formula.${STATUS_FORMULA}`] : []), 'note.title', 'note.date'].map((c) => `      - ${c}`)].join('\n');
			const after = /^ {4}name: .*$/m.test(block) ? /^( {4}name: .*)$/m : /^( {2}- type: \S+)\s*$/m;
			return block.replace(after, `$1\n${order}`);
		})
		.join('');
}
