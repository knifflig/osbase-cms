/** Commands that create notes: through their modals, as in Obsidian, and their failures. */
import { describe } from 'vitest';
import { childPlacement, cmsNote, createNote } from '../../src/features/notes/create';
import { TargetModal } from '../../src/ui/modals/target';
import { TitleModal } from '../../src/ui/modals/title';
import { expect, mocked, settle, test } from '../fixtures';
import { images } from '../setup';
import { type MockApp, Notice } from '../mocks/obsidian';

async function choose(lastModal: <T>(c: abstract new (...a: never[]) => T) => T, target: string, title: string): Promise<void> {
	(lastModal(TargetModal) as unknown as { choose: (t: string) => void }).choose(target);
	lastModal(TitleModal).submit(title);
	await settle();
}

describe('New note in…', () => {
	test('a content note: in the base folder, with the starting properties, opened', async ({ app, run, lastModal }) => {
		await run('new-note');
		await choose(lastModal, 'Content: posts', 'Hello: world?');
		const fm = app.frontmatter('content/posts/Hello world.md');
		expect(fm).toMatchObject({ title: 'Hello: world?', description: null, draft: true, tags: [], authors: [], category: null });
		expect(fm?.['date']).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);
		expect(app.workspace.opened).toEqual(['content/posts/Hello world.md']);
	});

	test('a page in a menu, and a second one with the same title gets a number', async ({ app, run, lastModal }) => {
		await run('new-note');
		await choose(lastModal, 'Menu: main', 'About');
		await run('new-note');
		await choose(lastModal, 'Menu: main', 'About');
		expect(app.vault.getFileByPath('pages/main/About.md')).not.toBeNull();
		expect(app.vault.getFileByPath('pages/main/About 1.md')).not.toBeNull();
		expect(app.frontmatter('pages/main/About.md')).toMatchObject({ title: 'About', draft: true, up: null });
	});

	test('a collection entry gets the collection\'s properties', async ({ app, run, lastModal }) => {
		await run('new-note');
		await choose(lastModal, 'Collection: authors', 'Ada');
		expect(app.frontmatter('collections/authors/Ada.md')).toEqual({ title: 'Ada', description: null, links: [] });
	});

	test('an empty title does nothing', async ({ app, run, lastModal }) => {
		await run('new-note');
		(lastModal(TargetModal) as unknown as { choose: (t: string) => void }).choose('Content: posts');
		const modal = lastModal(TitleModal);
		modal.submit('   ');
		expect(mocked(modal).isOpen).toBe(true);
		expect(app.vault.getMarkdownFiles()).toHaveLength(0);
	});

	test('the vault refuses the file: a notice says what to do, the log has the cause', async ({ app, run, lastModal, plugin }) => {
		app.vault.refuse.add('content/posts/Bad.md');
		await run('new-note');
		await choose(lastModal, 'Content: posts', 'Bad');
		expect(Notice.shown).toEqual(['Could not create content/posts/Bad.md. Check the title for characters your system does not allow in file names.']);
		const rec = plugin.logs.recent().find((r) => r.level === 'error');
		expect(rec?.props).toMatchObject({ action: 'New note', code: 'note-create', path: 'content/posts/Bad.md' });
		expect((rec?.props['error'] as { cause: { message: string } }).cause.message).toBe('EINVAL: content/posts/Bad.md');
	});

	test('the properties can not be written: FrontmatterError', async ({ app, plugin }) => {
		const orig = app.fileManager.processFrontMatter.bind(app.fileManager);
		app.fileManager.processFrontMatter = async () => {
			throw new Error('YAMLParseError');
		};
		await expect(createNote(plugin, 'pages', 'X', () => ({}))).rejects.toMatchObject({ code: 'frontmatter-write', context: { path: 'pages/X.md' } });
		app.fileManager.processFrontMatter = orig;
	});

	test('the note can not be opened: FileOpenError after creating it', async ({ app, run, lastModal }) => {
		app.workspace.failOpen = true;
		await run('new-note');
		await choose(lastModal, 'Content: posts', 'Shown');
		expect(app.vault.getFileByPath('content/posts/Shown.md')).not.toBeNull();
		expect(Notice.shown).toEqual(['content/posts/Shown.md was created but could not be opened.']);
	});
});

describe('New multipage post in…', () => {
	test('a folder with a start page of the same name; a taken name gets a number', async ({ app, plugin, run, lastModal }) => {
		plugin.settings.features.multipage = true;
		await app.folder('content/posts/Guide');
		await run('new-multipage-post');
		expect((lastModal(TargetModal) as unknown as { getItems: () => Array<{ label: string }> }).getItems().map((t) => t.label)).toEqual(['Content: posts']);
		await choose(lastModal, 'Content: posts', 'Guide');
		expect(app.frontmatter('content/posts/Guide 1/Guide 1.md')).toMatchObject({ title: 'Guide', draft: true });
	});
});

describe('New page below this one', () => {
	async function active(app: MockApp, path: string, fm: Record<string, unknown> = {}) {
		app.workspace.activeFile = await app.note(path, fm);
	}

	test('below a page: in a folder named after it, with up', async ({ app, run, lastModal }) => {
		await active(app, 'pages/main/About.md', { title: 'About' });
		await run('new-child-page');
		lastModal(TitleModal).submit('Team');
		await settle();
		expect(app.frontmatter('pages/main/About/Team.md')).toMatchObject({ title: 'Team', up: '[[About]]' });
	});

	test('below a content start page: in its folder, without up', async ({ app, plugin, run, lastModal }) => {
		plugin.settings.features.multipage = true;
		await active(app, 'content/posts/Guide/Guide.md');
		await run('new-child-page');
		lastModal(TitleModal).submit('Part two');
		await settle();
		expect(app.frontmatter('content/posts/Guide/Part two.md')?.['up']).toBeUndefined();
	});

	test('not offered on a single content note, an unnested entry or a note outside the CMS', async ({ app, plugin }) => {
		const cmd = (plugin as unknown as { commands: Map<string, { checkCallback: (c: boolean) => boolean }> }).commands.get('new-child-page')!;
		for (const path of ['content/posts/Single.md', 'collections/authors/Ada.md', 'elsewhere/Note.md']) {
			await active(app, path);
			expect(cmd.checkCallback(true)).toBe(false);
		}
		app.workspace.activeFile = null;
		expect(cmd.checkCallback(true)).toBe(false);
	});

	test('without Multipage content, not offered on a content note named like its folder (a single post then)', async ({ app, plugin }) => {
		const cmd = (plugin as unknown as { commands: Map<string, { checkCallback: (c: boolean) => boolean }> }).commands.get('new-child-page')!;
		await active(app, 'content/posts/Guide/Guide.md');
		expect(cmd.checkCallback(true)).toBe(false);
		plugin.settings.features.multipage = true;
		expect(cmd.checkCallback(true)).toBe(true);
	});

	test('below a nested collection entry: with up', async ({ app, plugin }) => {
		await active(app, 'collections/categories/Tech.md');
		const parent = cmsNote(plugin, app.workspace.activeFile as never);
		expect(childPlacement(plugin, parent)).toEqual({ folder: 'collections/categories/Tech', up: true });
	});
});

describe('New chapter after this one', () => {
	test('goes between this chapter and the next; all three are linked', async ({ app, plugin, run, lastModal }) => {
		plugin.settings.features.multipage = true;
		await app.note('pages/main/Book/Two.md', { title: 'Two', prev: '[[One]]' });
		app.workspace.activeFile = await app.note('pages/main/Book/One.md', { title: 'One', up: '[[Book]]', next: '[[Two]]' });
		await run('new-next-chapter');
		lastModal(TitleModal).submit('One and a half');
		await settle();
		expect(app.frontmatter('pages/main/Book/One and a half.md')).toMatchObject({ up: '[[Book]]', prev: '[[One]]', next: '[[Two]]' });
		expect(app.frontmatter('pages/main/Book/One.md')?.['next']).toBe('[[One and a half]]');
		expect(app.frontmatter('pages/main/Book/Two.md')?.['prev']).toBe('[[One and a half]]');
	});

	test('in content: no up, and without a following chapter only two notes change', async ({ app, plugin, run, lastModal }) => {
		plugin.settings.features.multipage = true;
		app.workspace.activeFile = await app.note('content/posts/Guide/Guide.md', { title: 'Guide' });
		await run('new-next-chapter');
		lastModal(TitleModal).submit('Next');
		await settle();
		expect(app.frontmatter('content/posts/Guide/Next.md')).toMatchObject({ prev: '[[Guide]]', next: null });
		expect(app.frontmatter('content/posts/Guide/Next.md')?.['up']).toBeUndefined();
	});

	test('without Multipage content neither chapter nor multipage post is offered', async ({ app, plugin }) => {
		app.workspace.activeFile = await app.note('content/posts/Guide/Guide.md', { title: 'Guide' });
		const commands = (plugin as unknown as { commands: Map<string, { checkCallback: (c: boolean) => boolean }> }).commands;
		expect(commands.get('new-next-chapter')!.checkCallback(true)).toBe(false);
		expect(commands.get('new-multipage-post')!.checkCallback(true)).toBe(false);
		plugin.settings.features.multipage = true;
		expect(commands.get('new-next-chapter')!.checkCallback(true)).toBe(true);
		expect(commands.get('new-multipage-post')!.checkCallback(true)).toBe(true);
	});

	test('not offered on a collection entry', async ({ app, plugin }) => {
		app.workspace.activeFile = await app.note('collections/authors/Ada.md');
		const cmd = (plugin as unknown as { commands: Map<string, { checkCallback: (c: boolean) => boolean }> }).commands.get('new-next-chapter')!;
		expect(cmd.checkCallback(true)).toBe(false);
	});
});

describe('Media notes', () => {
	test('describe an image: a media note with its size, opened', async ({ app, run }) => {
		app.workspace.activeFile = await app.note('content/_attachments/cat.png', undefined);
		images.set('app://local/content/_attachments/cat.png', [640, 480]);
		await run('new-media-note');
		expect(app.frontmatter('collections/media/cat.md')).toEqual({ file: '[[cat.png]]', alt: null, caption: null, credit: null, width: 640, height: 480, links: [] });
		expect(app.workspace.opened).toEqual(['collections/media/cat.md']);
	});

	test('an image the platform can not decode: no size, a warning in the log, no notice', async ({ app, run, plugin }) => {
		app.workspace.activeFile = await app.note('content/_attachments/photo.heic', undefined);
		await run('new-media-note');
		expect(app.frontmatter('collections/media/photo.md')).toMatchObject({ width: null, height: null });
		expect(Notice.shown).toEqual([]);
		expect(plugin.logs.recent().find((r) => r.level === 'warning' && r.category === 'supabase-cms.notes')?.props['path']).toBe('content/_attachments/photo.heic');
	});

	test('a PDF: no size is read', async ({ app, run }) => {
		app.workspace.activeFile = await app.note('content/_attachments/doc.pdf', undefined);
		await run('new-media-note');
		expect(app.frontmatter('collections/media/doc.md')).toMatchObject({ file: '[[doc.pdf]]', width: null });
	});

	test('without a media collection: a notice', async ({ app, run, plugin }) => {
		plugin.settings.collections.items = plugin.settings.collections.items.filter((c) => c.kind !== 'media');
		app.workspace.activeFile = await app.note('content/_attachments/doc.pdf', undefined);
		await run('new-media-note');
		expect(Notice.shown).toEqual(['There is no media collection in the settings.']);
	});

	test('the file menu offers it for attachments only', async ({ app, plugin }) => {
		expect(plugin).toBeDefined();
		const items: Array<{ title: string; click: () => void }> = [];
		const menu = {
			addItem: (cb: (i: unknown) => void) => {
				const item = { title: '', click: () => {}, setTitle(t: string) { this.title = t; return this; }, setIcon() { return this; }, onClick(f: () => void) { this.click = f; return this; } };
				cb(item);
				items.push(item);
			},
		};
		const note = await app.note('pages/A.md');
		app.workspace.trigger('file-menu', menu, note);
		expect(items).toHaveLength(0);
		const pdf = await app.note('pages/_attachments/x.pdf', undefined);
		app.workspace.trigger('file-menu', menu, pdf);
		expect(items.map((i) => i.title)).toEqual(['Describe in a media note']);
		items[0]!.click();
		await settle();
		expect(app.vault.getFileByPath('collections/media/x.md')).not.toBeNull();
	});

	test('not offered for notes', async ({ app, plugin }) => {
		app.workspace.activeFile = await app.note('pages/A.md');
		const cmd = (plugin as unknown as { commands: Map<string, { checkCallback: (c: boolean) => boolean }> }).commands.get('new-media-note')!;
		expect(cmd.checkCallback(true)).toBe(false);
	});
});
