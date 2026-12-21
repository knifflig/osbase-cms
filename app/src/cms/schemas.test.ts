import { describe, expect, it } from 'vitest';
import * as z from 'zod/mini';
import { crumb } from '@/test/cms';
import { shellMenuItem, shellSite } from './contract';
import { ApiShapeError, parseAs, parseRows, resolved, siteRow, menuRow } from './schemas';

// the snapshot of Crumb & Co (src/cms/fixtures/crumb.json) against the ported schemas
describe('the API 2.1 schemas against a live snapshot', () => {
	it('parse every resolved kind of the snapshot', () => {
		const kinds = Object.values(crumb.resolve).map((answer) => parseAs('cms_resolve', resolved, answer).kind);
		expect(kinds.sort()).toEqual(['entry', 'entry', 'listing', 'not-found']);
		const entry = parseAs('cms_resolve', resolved, crumb.resolve['/en/journal/sourdough-course/mix-the-dough']);
		expect(entry.kind === 'entry' && entry.entry.title).toBe('Mix the dough');
		expect(entry.kind === 'entry' && typeof entry.entry.created).toBe('string');
	});
	it('parse cms_site and cms_menus, as rows and as the shell has them', () => {
		expect(parseRows('cms_site', siteRow, crumb.cms_site).map((s) => s.lang)).toEqual(['en', 'de']);
		expect(parseRows('cms_menus', menuRow, crumb.cms_menus)).toHaveLength(crumb.cms_menus.length);
		expect(parseAs('cms_site', z.array(shellSite), crumb.cms_site)).toHaveLength(2);
		expect(parseAs('cms_menus', z.array(shellMenuItem), crumb.cms_menus)).toHaveLength(crumb.cms_menus.length);
	});
	it('keep unknown columns and name the view and field of a mismatch', () => {
		const row = parseAs('cms_site', siteRow, { ...crumb.cms_site[0], extra: 1 });
		expect((row as Record<string, unknown>).extra).toBe(1);
		expect(() => parseAs('cms_resolve', resolved, { kind: 'entry', lang: 'en' })).toThrow(ApiShapeError);
		expect(() => parseAs('cms_resolve', resolved, { kind: 'entry', lang: 'en' })).toThrow(/cms_resolve.*entry/);
	});
});
