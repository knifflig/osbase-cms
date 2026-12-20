import { describe, expect, it } from 'vitest';
import { dashboardBase } from '../../../src/core/dashboard/base';
import { DEFAULT_SETTINGS } from '../../../src/core/settings/defaults';
import { normalizeSettings } from '../../../src/core/settings/normalize';
import { insertChapter, localDateTime, newFrontmatter, safeFileName } from '../../../src/core/templates';

describe('newFrontmatter', () => {
	const now = new Date(2026, 11, 19, 9, 5);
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
	});
	it('follows the settings', () => {
		const s = normalizeSettings({ ...structuredClone(DEFAULT_SETTINGS), content: { bases: [{ name: 'news' }, { name: 'docs' }] } });
		// posts is a default and comes back in front
		expect([...dashboardBase(s).matchAll(/^ {4}name: (.+)$/gm)].map((m) => m[1]).slice(0, 3)).toEqual(['Posts', 'News', 'Docs']);
	});
	it('shows one row per post: notes in the base folder and the start pages of multipage posts', () => {
		const base = dashboardBase({ ...DEFAULT_SETTINGS, features: { multipage: true } });
		expect(base).toContain('file.folder == \\"content/posts\\" || file.folder == \\"content/posts/\\" + file.basename');
	});
	it('without Multipage content every note of a base is a post', () => {
		const base = dashboardBase(DEFAULT_SETTINGS);
		expect(base).not.toContain('file.basename');
		expect(base).toContain('- "file.inFolder(\\"content/posts\\")"');
	});
	it('uses Bases CMS cards with cover, date and draft badge when that plugin is enabled', () => {
		const base = dashboardBase(DEFAULT_SETTINGS, true);
		expect(base).toContain('type: cms');
		expect(base).toContain('imageProperty: note.cover');
		expect(base).toContain('draftStatusProperty: note.draft');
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
});
