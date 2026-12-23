import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../../../src/core/settings/defaults';
import { renameSettingPaths } from '../../../src/core/settings/paths';

describe('settings paths follow a rename', () => {
	const s = () => {
		const x = structuredClone(DEFAULT_SETTINGS);
		x.site.favicon = 'pages/_attachments/icon.svg';
		x.site.logo.path = 'pages/_attachments/icon.svg';
		x.site.cover = '[[cover.png]]';
		x.menus[0]!.items = [{ label: '', target: 'pages/Guide/Guide.md', lang: '', items: [{ label: '', target: 'pages/Guide/Install.md' }, { label: '', target: 'pages/Guided.md' }] }];
		return x;
	};
	it('a renamed note: exact paths change, others and wikilinks stay', () => {
		const x = s();
		expect(renameSettingPaths(x, 'pages/_attachments/icon.svg', 'pages/_attachments/logo.svg')).toBe(2);
		expect([x.site.favicon, x.site.logo.path, x.site.cover]).toEqual(['pages/_attachments/logo.svg', 'pages/_attachments/logo.svg', '[[cover.png]]']);
		expect(renameSettingPaths(x, 'pages/home.md', 'pages/start.md')).toBe(1);
		expect(x.site.languages[0]!.home).toBe('pages/start.md');
	});
	it('a renamed folder: everything inside follows, a name that only starts alike does not', () => {
		const x = s();
		expect(renameSettingPaths(x, 'pages/Guide', 'pages/Docs')).toBe(2);
		expect(x.menus[0]!.items[0]!.target).toBe('pages/Docs/Guide.md');
		expect(x.menus[0]!.items[0]!.items.map((i) => i.target)).toEqual(['pages/Docs/Install.md', 'pages/Guided.md']);
		expect(renameSettingPaths(x, 'nothing', 'else')).toBe(0);
	});
	it('the Sign in item never follows a rename: its target is reserved, not a path', () => {
		const x = structuredClone(DEFAULT_SETTINGS);
		expect(renameSettingPaths(x, '@sign-in', 'pages/Account')).toBe(0);
		expect(renameSettingPaths(x, '@sign-in', '@sign-in-old')).toBe(0);
		expect(x.menus.map((m) => m.items.map((i) => i.target))).toEqual([['@sign-in'], ['@sign-in']]);
	});
	it('the dark logo and the custom font files follow too', () => {
		const x = s();
		x.site.logoDark = 'pages/_attachments/dark.svg';
		x.theme.customFonts.fonts = [
			{ name: 'Lora', source: 'file', file: 'pages/_attachments/Lora.woff2', url: '' },
			{ name: 'Web', source: 'url', file: '', url: 'https://x.example/w.woff2' },
		];
		expect(renameSettingPaths(x, 'pages/_attachments', 'pages/files')).toBe(4);
		expect([x.site.logoDark, x.theme.customFonts.fonts[0]!.file, x.theme.customFonts.fonts[1]!.file]).toEqual(['pages/files/dark.svg', 'pages/files/Lora.woff2', '']);
	});
});

describe('attachments folders', () => {
	it('an area\'s, and a multipage post\'s own while that option is on', async () => {
		const { inAttachmentsFolder } = await import('../../../src/core/location/folders');
		const x = structuredClone(DEFAULT_SETTINGS);
		expect(inAttachmentsFolder(x, 'pages/_attachments/a.md')).toBe(true);
		expect(inAttachmentsFolder(x, 'content/posts/_attachments/a.md')).toBe(true);
		expect(inAttachmentsFolder(x, 'content/posts/Book/files/a.md')).toBe(false);
		x.features.multipage = true;
		x.content.postAttachments = { on: true, folder: 'files' };
		expect(inAttachmentsFolder(x, 'content/posts/Book/files/a.md')).toBe(true);
		expect(inAttachmentsFolder(x, 'content/posts/Book/Part.md')).toBe(false);
		expect(inAttachmentsFolder(x, 'notes/files/a.md')).toBe(false);
	});
});
