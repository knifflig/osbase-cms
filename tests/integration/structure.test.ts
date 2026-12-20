/** Content bases, collections, folders and home pages. */
import { describe } from 'vitest';
import { ensureFolder, moveFolder } from '../../src/adapters/vault';
import { autosetup, ensureLanguageHome, madeText } from '../../src/features/structure/manage';
import { NameModal } from '../../src/ui/modals/name';
import { expect, mocked, settle, test } from '../fixtures';
import { Notice } from '../mocks/obsidian';

describe('Create content base / collection', () => {
	test('registers the base, saves and creates its folder', async ({ app, plugin, run, lastModal }) => {
		await run('create-content-base');
		lastModal(NameModal).submit('recipes');
		await settle();
		expect(plugin.settings.content.bases.map((b) => b.name)).toEqual(['posts', 'recipes']);
		expect((plugin as unknown as { data: { content: { bases: unknown[] } } }).data.content.bases).toHaveLength(2);
		expect(app.vault.getFolderByPath('content/recipes')).not.toBeNull();
		expect(Notice.shown).toEqual(['Content base recipes created.']);
	});

	test('a taken or invalid name is refused in the modal', async ({ plugin, run, lastModal }) => {
		await run('create-collection');
		const modal = lastModal(NameModal);
		modal.submit('authors');
		modal.submit('two words');
		expect(mocked(modal).isOpen).toBe(true);
		expect(plugin.settings.collections.items).toHaveLength(3);
		modal.submit('places');
		await settle();
		expect(plugin.settings.collections.items.map((c) => c.name)).toContain('places');
		expect(Notice.shown).toEqual(['Collection places created.']);
	});

	test('a folder that can not be created: the setting is saved, the notice says why', async ({ app, plugin, run, lastModal }) => {
		await app.note('content/recipes', undefined);
		await run('create-content-base');
		lastModal(NameModal).submit('recipes');
		await settle();
		expect(plugin.settings.content.bases.map((b) => b.name)).toContain('recipes');
		expect(Notice.shown).toEqual(['Could not create the folder content/recipes. A file of that name may be in the way.']);
	});
});

describe('Autosetup', () => {
	test('creates every configured folder, the home page and the footer pages once, and lists them in the footer', async ({ app, plugin, run }) => {
		await run('autosetup');
		expect(Notice.shown[0]).toMatch(/^Created \d+ folders and the pages pages\/home\.md, pages\/Contact\.md, pages\/Imprint\.md, pages\/Privacy policy\.md\.$/);
		expect(app.frontmatter('pages/Imprint.md')).toEqual({ title: 'Imprint', description: null, draft: true });
		expect(app.vault.getFolderByPath('content/posts/_attachments')).not.toBeNull();
		expect(plugin.settings.menus.find((m) => m.key === 'footer')?.items.map((i) => i.target)).toEqual(['pages/Contact.md', 'pages/Imprint.md', 'pages/Privacy policy.md']);
		await run('autosetup');
		expect(Notice.shown[1]).toBe('Everything is set up.');
	});

	test('a footer menu with items gets no pages; a second language gets its home', async ({ app, plugin }) => {
		plugin.settings.menus.find((m) => m.key === 'footer')!.items.push({ label: 'Legal', target: 'https://example.com/legal', lang: '', items: [] });
		plugin.settings.site.languages.push({ code: 'de', name: 'Deutsch', title: '', description: '', home: 'pages/home.de.md' });
		const text = await autosetup(plugin);
		expect(text).toContain('pages/home.de.md');
		expect(text).not.toContain('Imprint');
		expect(app.vault.getFileByPath('pages/Imprint.md')).toBeNull();
		expect(app.frontmatter('pages/home.de.md')).toEqual({ title: 'Home', description: null, lang: 'de', translationOf: '[[home]]', draft: true });
	});

	test('with Multipage content and Store attachments in folder: every post folder gets its own', async ({ app, plugin }) => {
		await app.note('content/posts/Book/Book.md', { title: 'Book' });
		plugin.settings.features.multipage = true;
		plugin.settings.content.postAttachments = { on: true, folder: 'files' };
		await autosetup(plugin);
		expect(app.vault.getFolderByPath('content/posts/Book/files')).not.toBeNull();
		// not inside the base's own attachments folder
		expect(app.vault.getFolderByPath('content/posts/_attachments/files')).toBeNull();
	});

	test('the sentence', () => {
		expect(madeText(0, [])).toBe('Everything is set up.');
		expect(madeText(1, [])).toBe('Created 1 folder.');
		expect(madeText(0, ['a.md'])).toBe('Created the page a.md.');
		expect(madeText(2, ['a.md', 'b.md'])).toBe('Created 2 folders and the pages a.md, b.md.');
	});
});

describe('ensureLanguageHome', () => {
	test('only while the setting is the default link and nothing answers it', async ({ app, plugin }) => {
		expect(await ensureLanguageHome(plugin, 'xx')).toBeNull();
		await app.note('pages/start.md');
		plugin.settings.site.languages[0]!.home = '[[start]]';
		expect(await ensureLanguageHome(plugin, 'en')).toBeNull();
		plugin.settings.site.languages[0]!.home = '[[home]]';
		await app.note('elsewhere/home.md');
		expect(await ensureLanguageHome(plugin, 'en')).toBeNull();
	});
});

describe('vault adapter', () => {
	test('ensureFolder: nothing for the root or an existing folder; created meanwhile is fine', async ({ app }) => {
		await ensureFolder(app as never, '');
		await ensureFolder(app as never, '/');
		await app.folder('a');
		await ensureFolder(app as never, 'a');
		const create = app.vault.createFolder.bind(app.vault);
		app.vault.createFolder = async (p: string) => {
			await create(p);
			throw new Error('Folder already exists.');
		};
		await expect(ensureFolder(app as never, 'b')).resolves.toBeUndefined();
	});

	test('moveFolder: moves with contents; nothing for a missing source; refuses a taken target', async ({ app }) => {
		await app.note('content/posts/A.md');
		await moveFolder(app as never, 'content/posts', 'content/blog/posts');
		expect(app.vault.getFileByPath('content/blog/posts/A.md')).not.toBeNull();
		await expect(moveFolder(app as never, 'nope', 'x')).resolves.toBeUndefined();
		await app.folder('taken');
		await expect(moveFolder(app as never, 'content/blog', 'taken')).rejects.toMatchObject({ code: 'folder-exists', userMessage: 'taken already exists; the folder content/blog and its setting stay as they were.' });
	});

	test('moveFolder: a failed rename is a FolderError with its cause', async ({ app }) => {
		await app.folder('a');
		app.fileManager.renameFile = async () => {
			throw new Error('EBUSY');
		};
		await expect(moveFolder(app as never, 'a', 'b')).rejects.toMatchObject({ code: 'folder-move', cause: { message: 'EBUSY' } });
	});

	test('createFile: a file created meanwhile is NoteExistsError', async ({ app }) => {
		const { createFile } = await import('../../src/adapters/vault');
		await app.folder('p');
		const create = app.vault.create.bind(app.vault);
		app.vault.create = async (p: string, b: string) => {
			await create(p, b);
			throw new Error('File already exists.');
		};
		await expect(createFile(app as never, 'p/x.md', '')).rejects.toMatchObject({ code: 'note-exists' });
		await expect(createFile(app as never, 'p/x.md', '')).rejects.toMatchObject({ code: 'note-exists', userMessage: 'p/x.md already exists. Choose another title.' });
	});
});
