import { describe, expect, it, vi } from 'vitest';
import { dashboardBase, repairDashboard, STATUS, viewType, viewTypes } from '../../../src/core/dashboard/base';
import { DEFAULT_SETTINGS } from '../../../src/core/settings/defaults';
import { normalizeSettings } from '../../../src/core/settings/normalize';
import { insertChapter, localDateTime, newFrontmatter, newNoteDate, safeFileName } from '../../../src/core/templates';

describe('newFrontmatter', () => {
	const now = new Date(2026, 11, 19, 9, 5);
	// a note written at UTC or west of it: the local time (east of it: newNoteDate below)
	vi.spyOn(now, 'getTimezoneOffset').mockReturnValue(0);
	const posts = DEFAULT_SETTINGS.content.bases[0]?.properties ?? [];
	it('starts a content note as a draft with a date, empty properties and those of its base', () => {
		expect(newFrontmatter('content', 'Hello', {}, now, posts)).toEqual({
			title: 'Hello', description: null, date: '2026-12-19T09:05', draft: true,
			tags: [], cover: null, coverAlt: null, authors: [], category: null,
		});
	});
	it('takes extra values, e.g. the parent of a child page', () => {
		expect(newFrontmatter('page', 'Install', { up: '[[Guide]]' }, now)).toMatchObject({ up: '[[Guide]]', draft: true });
	});
	it('starts a collection entry live, with the collection\'s properties', () => {
		expect(newFrontmatter('entry', 'Expert', {}, now, [], [{ name: 'level', type: 'number' }, { name: 'topics', type: 'multitext' }, { name: 'paid', type: 'checkbox' }]))
			.toEqual({ title: 'Expert', description: null, level: null, topics: [], paid: false });
	});
	it('starts a media note without title or draft', () => {
		expect(Object.keys(newFrontmatter('media', 'x'))).toEqual(['file', 'alt', 'caption', 'credit', 'width', 'height']);
	});
});

describe('helpers', () => {
	it('formats local date and time like Obsidian', () => {
		expect(localDateTime(new Date(2026, 0, 2, 3, 4))).toBe('2026-01-02T03:04');
	});
	it("writes a new note's date so that it is never in the future, read as UTC (the database) or as local time (Obsidian)", () => {
		const at = (iso: string, offset: number): Date => {
			const d = new Date(iso);
			vi.spyOn(d, 'getTimezoneOffset').mockReturnValue(offset);
			return d;
		};
		// east of UTC (Berlin in winter, 10:05 local): the UTC time, 09:05
		expect(newNoteDate(at('2026-12-19T09:05:00Z', -60))).toBe('2026-12-19T09:05');
		// across midnight (Tokyo, 08:30 on the 20th local): still the 19th in UTC
		expect(newNoteDate(at('2026-12-19T23:30:00Z', -540))).toBe('2026-12-19T23:30');
		expect(newFrontmatter('content', 'Hello', {}, at('2026-12-19T23:30:00Z', -540))['date']).toBe('2026-12-19T23:30');
		// UTC and west of it: the local time, which read as UTC is in the past
		const west = at('2026-12-19T15:05:00Z', 300);
		expect(newNoteDate(west)).toBe(localDateTime(west));
	});
	it('makes safe file names', () => {
		expect(safeFileName('What? A [test]: #1 / 2')).toBe('What A test 1 2');
		expect(safeFileName('...')).toBe('Untitled');
	});
});

describe('dashboardBase', () => {
	it('has a view per content base and collection, plus pages, drafts and scheduled notes', () => {
		const base = dashboardBase(DEFAULT_SETTINGS);
		expect([...base.matchAll(/^ {4}name: (.+)$/gm)].map((m) => m[1])).toEqual(
			['Posts', 'Pages', 'Drafts', 'Scheduled', 'Authors', 'Categories', 'Media']);
		expect(base).toContain('file.inFolder(\\"content/posts\\")');
		expect(base).toContain('note.authors');
		expect(base).toContain('type: table');
		expect(base).not.toContain('type: cms');
		expect([viewType(true), viewType(false)]).toEqual(['cms', 'table']);
	});
	it('follows the settings', () => {
		const s = normalizeSettings({ ...structuredClone(DEFAULT_SETTINGS), content: { bases: [{ name: 'news' }, { name: 'docs' }] } });
		// posts is a default and comes back in front
		expect([...dashboardBase(s).matchAll(/^ {4}name: (.+)$/gm)].map((m) => m[1]).slice(0, 3)).toEqual(['Posts', 'News', 'Docs']);
	});
	it('shows one row per post: notes in the base folder and the start pages of multipage posts', () => {
		const base = dashboardBase({ ...DEFAULT_SETTINGS, features: { multipage: true, javascript: false } });
		expect(base).toContain('file.folder == \\"content/posts\\" || file.folder == \\"content/posts/\\" + file.basename');
	});
	it('without Multipage content every note of a base is a post', () => {
		const base = dashboardBase(DEFAULT_SETTINGS);
		expect(base).not.toContain('file.basename');
		expect(base).toContain('- "file.inFolder(\\"content/posts\\")"');
	});
	it('uses Bases CMS cards with cover, date and the status when that plugin is enabled', () => {
		const base = dashboardBase(DEFAULT_SETTINGS, true);
		expect(viewTypes(base).every((t) => t === 'cms')).toBe(true);
		expect(base).toContain('imageProperty: note.cover');
		expect(base).toContain('showDraftStatus: false');
		expect(base).toContain('propertyDisplay1: formula.status');
		expect(base).not.toContain('draftStatusProperty');
	});
	it('every view works both ways: table columns and card options, the status formula once', () => {
		const table = dashboardBase(DEFAULT_SETTINGS);
		expect(table.replace(/type: table/g, 'type: cms')).toBe(dashboardBase(DEFAULT_SETTINGS, true));
		expect(table).toContain(`formulas:\n  status: ${JSON.stringify(STATUS)}`);
		expect(STATUS).toBe('if(draft != false, "Draft", if(date > now(), "Scheduled", if(expires && expires <= now(), "Expired", "Published")))');
		// pages and content show the status; collections, Drafts and Scheduled do not
		const posts = table.slice(table.indexOf('name: Posts'), table.indexOf('name: Pages'));
		const authors = table.slice(table.indexOf('name: Authors'), table.indexOf('name: Categories'));
		expect(posts).toContain('- formula.status');
		expect(authors).not.toContain('formula.status');
	});
});

describe('repairDashboard', () => {
	const user = '\n  - type: table\n    name: Mine\n    order:\n      - note.mine\n  - type: list\n    name: Kept\n';
	it('switches only the types of table and card views, keeps everything else', () => {
		const text = dashboardBase(DEFAULT_SETTINGS) + user;
		const cards = repairDashboard(text, true);
		expect(viewTypes(cards)).toEqual([...viewTypes(text).slice(0, -2).map(() => 'cms'), 'cms', 'list']);
		expect(cards).toContain('      - note.mine');
		expect(repairDashboard(cards, false)).toBe(text);
		expect(repairDashboard(text, false)).toBe(text);
	});
	it('adds the status formula and replaces the draft badge of the earlier dashboard', () => {
		const old = 'filters:\n  and:\n    - file.ext == "md"\nviews:\n  - type: cms\n    name: Posts\n    showDraftStatus: true\n    draftStatusProperty: note.draft\n    showTags: true\n';
		const fixed = repairDashboard(old, false);
		expect(fixed).toContain(`formulas:\n  status: ${JSON.stringify(STATUS)}\nviews:`);
		expect(fixed).toContain('  - type: table\n');
		expect(fixed).toContain('    showDraftStatus: false\n    propertyDisplay1: formula.status\n    showTags: true');
		expect(repairDashboard(fixed, false)).toBe(fixed);
		// a formulas block of the user's own keeps its formulas
		expect(repairDashboard('formulas:\n  mine: "1"\nviews:\n', true)).toBe(`formulas:\n  status: ${JSON.stringify(STATUS)}\n  mine: "1"\nviews:\n`);
		// no views block: the formula goes at the end
		expect(repairDashboard('filters: {}', true)).toBe(`filters: {}\nformulas:\n  status: ${JSON.stringify(STATUS)}\n`);
	});
});

describe('insertChapter', () => {
	it('puts the new chapter between the current one and the one that followed it', () => {
		expect(insertChapter('[[Book]]', '[[One]]', '[[New]]', '[[Two]]')).toEqual({
			created: { up: '[[Book]]', prev: '[[One]]', next: '[[Two]]' },
			current: { next: '[[New]]' },
			following: { prev: '[[New]]' },
		});
	});
	it('changes no other note after the last chapter', () => {
		expect(insertChapter(null, '[[One]]', '[[New]]', null).following).toBeNull();
		expect(insertChapter(null, '[[One]]', '[[New]]', '').created.next).toBeNull();
	});
	it('repair gives a view without table columns its columns, once, and leaves views that have them', () => {
		const old = ['views:', '  - type: cms', '    name: Posts', '    showDraftStatus: true', '    draftStatusProperty: note.draft', '  - type: cms', '    name: Authors', '  - type: table', '    name: Mine', '    order:', '      - file.name', ''].join('\n');
		const fixed = repairDashboard(old, false);
		expect(fixed).toContain(['  - type: table', '    name: Posts', '    order:', '      - file.name', '      - formula.status', '      - note.title', '      - note.date', '    showDraftStatus: false'].join('\n'));
		expect(fixed).toContain(['    name: Authors', '    order:', '      - file.name', '      - note.title', '      - note.date', ''].join('\n'));
		expect(fixed).toContain(['    name: Mine', '    order:', '      - file.name', ''].join('\n'));
		expect(repairDashboard(fixed, false)).toBe(fixed);
	});
	it('repair replaces the status formula the plugin wrote before, and keeps one the user wrote', () => {
		const old = 'formulas:\n  status: "if(draft != false, \\"Draft\\", if(date > now(), \\"Scheduled\\", \\"Published\\"))"\nviews:\n';
		expect(repairDashboard(old, false)).toContain(`  status: ${JSON.stringify(STATUS)}`);
		expect(STATUS).toContain('"Expired"');
		const own = 'formulas:\n  status: "if(draft, \\"Mine\\", \\"Out\\")"\nviews:\n';
		expect(repairDashboard(own, false)).toBe(own);
	});
});
