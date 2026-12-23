/** Check commands, the dashboard, the SQL to copy, property types and the debug report. */
import { describe } from 'vitest';
import { FindingsModal } from '../../src/features/check/findings-modal';
import { propertyTypes } from '../../src/features/setup/setup';
import { REMOVAL_SQL, SETUP_SQL } from '../../src/core/sql/bundle';
import { expect, mocked, settle, test } from '../fixtures';
import { CopyModal } from '../../src/ui/modals/copy';
import { type El, Notice } from '../mocks/obsidian';

/** Each finding as the list shows it: the note's path, then the message. */
function rows(el: El): string[] {
	const out: string[] = [];
	const walk = (e: El) => {
		if (e.tag === 'li') out.push(`${e.children[0]?.text ?? ''}${e.text}`);
		e.children.forEach(walk);
	};
	walk(el);
	return out;
}

describe('Check', () => {
	test('this note: its findings with links that open the note', async ({ app, run, lastModal }) => {
		app.workspace.activeFile = await app.note('content/posts/A.md', { title: 'A', slug: 'Bad Slug', foo: 1 });
		await run('check-note');
		const modal = mocked(lastModal(FindingsModal));
		expect(modal.title).toBe('Check: A');
		const text = modal.contentEl.allText().join('\n');
		expect(text).toContain('foo is not a CMS property here');
		expect(text).toContain('(bad-slug)');
		expect(text).toContain('(missing-date)');
		const link = modal.contentEl.find((e: El) => e.tag === 'a')!;
		link.click();
		await settle();
		expect(modal.isOpen).toBe(false);
		expect(app.workspace.opened).toEqual(['content/posts/A.md']);
	});

	test('all content: notes in the CMS folders only, attachments left out; links and start pages checked', async ({ app, plugin, run, lastModal }) => {
		plugin.settings.features.multipage = true;
		await app.note('pages/About.md', { title: 'About', description: 'x'.repeat(60), draft: false, cover: '[[missing.png]]' });
		await app.note('content/posts/Guide/Part.md', { title: 'Part', date: '2026-01-01', description: 'x'.repeat(60) });
		await app.note('content/unregistered/X.md', { title: 'X' });
		await app.note('content/posts/_attachments/notes.md', { title: 'att' });
		await app.note('elsewhere/Y.md', { title: 'Y' });
		app.metadataCache.unresolvedLinks['pages/About.md'] = { Nowhere: 1 };
		await run('check-all');
		const text = rows(mocked(lastModal(FindingsModal)).contentEl).join('\n');
		expect(text).toContain('pages/About.md — cover: "missing.png" does not exist. (missing-media)');
		expect(text).toContain('pages/About.md — "Nowhere" does not exist. (broken-link)');
		expect(text).toContain('The post folder Guide has no start page Guide.md');
		expect(text).toContain('content/unregistered/X.md — The note is not in the pages folder');
		expect(text).not.toContain('elsewhere/Y.md');
		expect(text).not.toContain('_attachments');
	});

	test('without Multipage content a post folder is no post, and next, prev and same are ignored', async ({ app, run, lastModal }) => {
		await app.note('content/posts/Guide/Part.md', { title: 'Part', date: '2026-01-01', description: 'x'.repeat(60), next: '[[Nowhere]]', same: ['[[Other]]'] });
		await run('check-all');
		const text = rows(mocked(lastModal(FindingsModal)).contentEl).join('\n');
		expect(text).not.toContain('start page');
		expect(text).toContain('next needs the feature Multipage content (Settings → Other features); it is ignored. (multipage-off)');
		expect(text).toContain('same needs the feature Multipage content');
		expect(text).not.toContain('prev needs');
		expect(text).not.toContain('"Nowhere" does not exist');
	});

	test('no problems', async ({ app, run, lastModal }) => {
		await app.note('collections/authors/Ada.md', { title: 'Ada' });
		await run('check-all');
		expect(mocked(lastModal(FindingsModal)).contentEl.allText()).toContain('No problems found.');
	});

	test('check this note is offered for markdown notes only', async ({ app, plugin }) => {
		const cmd = (plugin as unknown as { commands: Map<string, { checkCallback: (c: boolean) => boolean }> }).commands.get('check-note')!;
		app.workspace.activeFile = await app.note('x.pdf', undefined);
		expect(cmd.checkCallback(true)).toBe(false);
	});

	test('a rule that throws ends in a notice, not an unhandled rejection', async ({ app, run, plugin }) => {
		app.vault.getFolderByPath = () => {
			throw new Error('index not ready');
		};
		await run('check-all');
		expect(Notice.shown).toEqual(['Something went wrong: Check all content. Details are in the log.']);
		expect(plugin.logs.recent().find((r) => r.level === 'error')?.props).toMatchObject({ code: 'unexpected', action: 'Check all content' });
	});
});

describe('Create dashboard', () => {
	test('creates CMS.base once (table views without Bases CMS), opens it', async ({ app, run }) => {
		await run('create-dashboard');
		expect(await app.vault.read(app.vault.getFileByPath('CMS.base')!)).toContain('type: table');
		expect(Notice.shown).toEqual(['Created CMS.base.']);
		await run('create-dashboard');
		expect(Notice.shown).toHaveLength(1);
		expect(app.workspace.opened).toEqual(['CMS.base', 'CMS.base']);
	});

	test('card views with Bases CMS', async ({ app, run }) => {
		app.enablePlugin('bases-cms');
		await run('create-dashboard');
		expect(await app.vault.read(app.vault.getFileByPath('CMS.base')!)).toContain('type: cms');
	});
});

describe('SQL and property types', () => {
	test('show the setup and removal SQL in a box to copy from, selected', async ({ run, lastModal }) => {
		await run('show-setup-sql');
		const setup = mocked(lastModal(CopyModal));
		expect([setup.title, lastModal(CopyModal).text]).toEqual(['Setup SQL', SETUP_SQL]);
		expect(setup.contentEl.allText().join(' ')).toContain('paste it into a new query in the SQL editor');
		expect(setup.contentEl.find((e: El) => e.tag === 'textarea')?.value).toBe(SETUP_SQL);
		await run('show-removal-sql');
		expect([mocked(lastModal(CopyModal)).title, lastModal(CopyModal).text]).toEqual(['Removal SQL', REMOVAL_SQL]);
		expect(Notice.shown).toEqual([]);
		expect(setup.contentEl.find((e: El) => e.tag === 'textarea')?.attrs['selected']).toBe('true');
		// shown from its first line, not scrolled to the end by the selection
		expect((setup.contentEl.find((e: El) => e.tag === 'textarea') as unknown as { scrollTop?: number }).scrollTop).toBe(0);
		setup.close();
		expect(setup.contentEl.children).toEqual([]);
	});

	test('set property types, the registered ones included', async ({ app, run, plugin }) => {
		plugin.settings.collections.items[0]!.properties.push({ name: 'born', type: 'date' });
		plugin.settings.pages.properties.push({ name: 'team', collection: 'authors', type: 'list' });
		await run('set-property-types');
		expect(app.metadataTypeManager.types).toMatchObject({ draft: 'checkbox', date: 'datetime', born: 'date', team: 'multitext', authors: 'multitext', category: 'text' });
		expect(app.metadataTypeManager.types['tags']).toBeUndefined();
		expect(Notice.shown[0]).toBe(`Set the types of ${propertyTypes(plugin.settings).length} properties.`);
	});

	test('an Obsidian without the API: a notice, logged as internal-api', async ({ app, run, plugin }) => {
		delete app.metadataTypeManager.setType;
		await run('set-property-types');
		expect(Notice.shown).toEqual(['This Obsidian version does not let plugins set property types.']);
		expect(plugin.logs.recent().find((r) => r.level === 'error')?.props['code']).toBe('internal-api');
	});
});

describe('Show debug report', () => {
	test('versions, settings shape and recent records, without secrets', async ({ app, run, plugin, lastModal }) => {
		app.enablePlugin('supabase-jump', '1.2.5', { settings: { vaultId: 'v1', supabaseUrl: 'https://secret.example', syncConfigFolder: true } });
		const { getLogger } = await import('@logtape/logtape');
		getLogger(['osbase-cms', 'notes']).warning('Something with {apiKey}', { apiKey: 'sk-123', path: 'a.md' });
		await run('show-debug-report');
		const text = lastModal(CopyModal).text;
		expect(text).toContain('# osBase CMS debug report');
		expect(text).toContain('plugin: 1.0.2');
		expect(text).toContain('jump: 1.2.5, enabled true, vault id set, sync settings true');
		expect(text).toContain('WARNING osbase-cms.notes');
		expect(text).toContain('"apiKey":"[redacted]"');
		expect(text).not.toContain('sk-123');
		expect(text).not.toContain('secret.example');
		expect(Notice.shown).toEqual([]);
		expect(plugin.settings.logging.debug).toBe(false);
	});
});
