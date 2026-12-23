/** Smaller paths: link checks, modals by keyboard, Obsidian internals, log files and retention, the device id. */
import { describe, vi } from 'vitest';
import { folderNotesMismatch, pluginState, setPropertyTypes } from '../../src/adapters/internals';
import { deviceId, vaultLogIO } from '../../src/adapters/logfiles';
import { writeFrontmatterAndIndex } from '../../src/adapters/vault';
import { checkNote } from '../../src/features/check/check';
import { confirmAction } from '../../src/ui/modals/confirm';
import { NameModal } from '../../src/ui/modals/name';
import { TitleModal } from '../../src/ui/modals/title';
import { expect, mocked, settle, test } from '../fixtures';
import { ConfirmationModal, El, MockApp, type Setting } from '../mocks/obsidian';

describe('link checks', () => {
	test('media, icons, collection entries and alt text', async ({ app, plugin }) => {
		await app.note('content/_attachments/pic.png', undefined);
		await app.note('content/_attachments/noalt.png', undefined);
		await app.note('collections/media/pic.md', { file: '[[pic.png]]', alt: 'A picture' });
		await app.note('collections/media/noalt.md', { file: '[[noalt.png]]', alt: ' ' });
		await app.note('collections/media/broken.md', { file: '[[gone.png]]', alt: 'x' });
		await app.note('collections/authors/Ada.md', { title: 'Ada' });
		await app.note('pages/Other.md', { title: 'Other' });
		const file = await app.note(
			'content/posts/Post.md',
			{ title: 'Post', date: '2026-01-01', description: 'x'.repeat(60), cover: '[[Other]]', icon: 'lucide-star', authors: ['[[Ada]]', '[[Other]]', 'plain text'], category: '[[Ada]]' },
			'![[pic.png]] ![[noalt.png]] ![[gone.png]]',
		);
		app.metadataCache.unresolvedLinks['content/posts/Post.md'] = { 'gone.png': 1, Nowhere: 1 };
		const codes = checkNote(app as never, file as never, plugin.settings).map((f) => `${f.code}: ${f.message}`);
		expect(codes).toEqual(
			expect.arrayContaining([
				'missing-media: "gone.png" does not exist.',
				'broken-link: "Nowhere" does not exist.',
				'missing-media: cover: "Other" is a note, not an attachment.',
				'unknown-entry: authors: "[[Other]]" is not an entry of the collection authors; it is left out.',
				'unknown-entry: authors: "plain text" is not an entry of the collection authors; it is left out.',
			]),
		);
		expect(codes.join('\n')).not.toContain('icon');
		const alts = codes.filter((c) => c.startsWith('missing-alt')).join('\n');
		expect(alts).toContain('noalt.png');
		expect(alts).not.toContain('pic.png');
	});

	test('a note without a cache entry is checked as one without properties', async ({ app, plugin }) => {
		const file = await app.note('elsewhere/x.md');
		app.vault.notes.delete('elsewhere/x.md');
		expect(checkNote(app as never, file as never, plugin.settings).map((f) => f.code)).toEqual(['not-processed']);
	});
});

describe('modals', () => {
	test('title: Enter submits what was typed, the button too', async ({ app }) => {
		const done = vi.fn();
		const m = new TitleModal(app as never, 'New', done);
		m.open();
		const text = (mocked(m).contentEl as unknown as { settings: Setting[] }).settings[0]!.texts[0]!;
		text.type('  Typed ');
		text.inputEl.dispatch('keydown', { key: 'a' });
		text.inputEl.dispatch('keydown', { key: 'Enter' });
		expect(done).toHaveBeenCalledWith('Typed');
		const m2 = new TitleModal(app as never, 'New', done);
		m2.open();
		(mocked(m2).contentEl as unknown as { settings: Setting[] }).settings[1]!.buttons[0]!.click();
		expect(done).toHaveBeenCalledOnce();
		await new Promise((r) => setTimeout(r, 1));
	});

	test('name: a problem is shown and cleared on typing; Cancel closes', async ({ app }) => {
		const done = vi.fn();
		const m = new NameModal(app as never, 'New', 'desc', ['taken'], done);
		m.open();
		const rows = (mocked(m).contentEl as unknown as { settings: Setting[] }).settings;
		const text = rows[0]!.texts[0]!;
		const error = mocked(m).contentEl.children.find((c: El) => c.cls === 'mod-warning')!;
		text.type('taken');
		rows[1]!.buttons[1]!.click();
		expect(error.text).not.toBe('');
		text.type('fresh');
		expect(error.text).toBe('');
		text.inputEl.dispatch('keydown', { key: 'Enter' });
		expect(done).toHaveBeenCalledWith('fresh');
		const m2 = new NameModal(app as never, 'New', 'desc', [], done);
		m2.open();
		(mocked(m2).contentEl as unknown as { settings: Setting[] }).settings[1]!.buttons[0]!.click();
		expect(mocked(m2).isOpen).toBe(false);
		text.inputEl.dispatch('keydown', { key: 'x' });
		await new Promise((r) => setTimeout(r, 1));
	});

	test('confirm: runs the action on the button only', ({ app }) => {
		const confirm = vi.fn();
		confirmAction(app as never, 'Delete', 'Sure?', 'Delete', confirm);
		expect(confirm).not.toHaveBeenCalled();
		const m = (ConfirmationModal as unknown as { opened: ConfirmationModal[] }).opened.at(-1)!;
		expect(m.content).toBe('Sure?');
		m.buttons[0]!.click();
		expect(confirm).toHaveBeenCalledOnce();
	});
});

describe('Obsidian internals', () => {
	test('degrade to "not available" when missing', () => {
		const bare = {} as never;
		expect(pluginState(bare, 'x')).toEqual({ installed: false, enabled: false, version: null });
		expect(folderNotesMismatch(bare)).toBeNull();
		expect(setPropertyTypes(bare, [['a', 'text']])).toBeNull();
		expect(pluginState({ plugins: { manifests: { x: {} }, enabledPlugins: [] } } as never, 'x')).toEqual({ installed: true, enabled: false, version: null });
	});

	test('Folder notes: names the settings that differ', () => {
		const app = new MockApp();
		app.enablePlugin('folder-notes', '1', { settings: { folderNoteName: '{{folder_name}}', storageLocation: 'insideFolder' } });
		expect(folderNotesMismatch(app as never)).toEqual([]);
		app.plugins.plugins['folder-notes'] = { settings: {} };
		expect(folderNotesMismatch(app as never)).toHaveLength(2);
	});
});

describe('log files', () => {
	test('through the vault adapter', async ({ app }) => {
		const io = vaultLogIO(app as never);
		expect(await io.list('logs')).toEqual([]);
		await io.mkdir('logs');
		await io.append('logs/a.jsonl', 'abc');
		expect(await io.exists('logs/a.jsonl')).toBe(true);
		expect(await io.size('logs/a.jsonl')).toBe(3);
		expect(await io.size('logs/none')).toBe(0);
		expect(await io.list('logs')).toEqual(['logs/a.jsonl']);
		await io.remove('logs/a.jsonl');
		expect(await io.exists('logs/a.jsonl')).toBe(false);
	});

	test('the device id is kept; a bad stored one is replaced', () => {
		const app = new MockApp();
		const id = deviceId(app as never);
		expect(id).toMatch(/^[a-z0-9]{8}$/);
		expect(deviceId(app as never)).toBe(id);
		app.local.set('osbase-cms-device', 'BAD');
		expect(deviceId(app as never)).not.toBe('BAD');
	});

	test('the plugin flushes on its interval and prunes old files when the layout is ready', async () => {
		vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] });
		try {
			vi.setSystemTime(new Date('2026-12-20T10:00:00Z'));
			const app = new MockApp();
			const dir = '.obsidian/plugins/osbase-cms/logs';
			app.vault.adapter.folders.add(dir);
			app.vault.adapter.files.set(`${dir}/2026-01-01-old00000.jsonl`, '{}\n');
			const { default: Plugin } = await import('../../src/main');
			const { MANIFEST } = await import('../fixtures');
			const plugin = new Plugin(app as never, MANIFEST as never);
			(plugin as unknown as { data: unknown }).data = null;
			await plugin.onload();
			await vi.waitFor(() => expect(app.vault.adapter.files.has(`${dir}/2026-01-01-old00000.jsonl`)).toBe(false));
			const { getLogger } = await import('@logtape/logtape');
			getLogger(['osbase-cms', 'notes']).error('flushed by the timer');
			await vi.advanceTimersByTimeAsync(10_000);
			expect([...app.vault.adapter.files.values()].join('')).toContain('flushed by the timer');
			await vi.advanceTimersByTimeAsync(6 * 3600_000);
			plugin.unload();
			await settle();
		} finally {
			vi.useRealTimers();
		}
	});

	test('a log folder that can not be written: one warning, records kept', async ({ app, plugin }) => {
		app.vault.adapter.failing.add('.obsidian/plugins/osbase-cms/logs');
		const { getLogger } = await import('@logtape/logtape');
		getLogger(['osbase-cms', 'notes']).error('kept');
		await plugin.logs.file.flush();
		expect(plugin.logs.file.pendingCount).toBeGreaterThan(0);
		expect(plugin.logs.recent().some((r) => r.category === 'osbase-cms.log' && r.level === 'warning')).toBe(true);
	});
});

describe('writeFrontmatterAndIndex', () => {
	test("waits for the metadataCache's changed event of the note, and gives up after a while", async ({ app }) => {
		const note = await app.note('pages/a.md', { draft: true });
		const other = await app.note('pages/b.md', { draft: true });
		app.metadataCache.lag = true;
		let done = false;
		const write = writeFrontmatterAndIndex(app as never, note as never, (fm) => {
			fm['draft'] = false;
		}, 10_000).then(() => (done = true));
		await settle();
		// another note's event is not the one it waits for
		app.metadataCache.trigger('changed', other);
		await settle();
		expect(done).toBe(false);
		app.metadataCache.index();
		await write;
		expect(app.metadataCache.getFileCache(note)?.frontmatter?.['draft']).toBe(false);
		// no event: it waits no longer than asked
		await writeFrontmatterAndIndex(app as never, note as never, (fm) => {
			fm['draft'] = true;
		}, 5);
		expect(app.metadataCache.listeners('changed')).toBe(0);
		// a failed write is the write's error, and leaves no listener behind
		app.fileManager.processFrontMatter = async () => {
			throw new Error('YAMLParseError');
		};
		await expect(writeFrontmatterAndIndex(app as never, note as never, () => undefined, 10_000)).rejects.toMatchObject({ code: 'frontmatter-write' });
		expect(app.metadataCache.listeners('changed')).toBe(0);
	});
});
