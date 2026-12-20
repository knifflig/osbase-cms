/** The Log tab in the right sidebar, the command Open log and the status bar counter. */
import { describe } from 'vitest';
import { counterText, openLog } from '../../src/features/log/commands';
import { logger } from '../../src/log/logger';
import { LOG_VIEW, LogView, shownRecords } from '../../src/ui/views/log';
import { CopyModal } from '../../src/ui/modals/copy';
import { expect, mocked, settle, test } from '../fixtures';
import { ButtonComponent, DropdownComponent, type El, Notice, Platform, type Workspace } from '../mocks/obsidian';

type Mocked = { statusBar: El[] };
const counter = (p: unknown): El => (p as Mocked).statusBar[0] as El;
const leaves = (ws: unknown) => (ws as Workspace).getLeavesOfType(LOG_VIEW);
const view = (ws: unknown): LogView => leaves(ws)[0]?.view as unknown as LogView;
const content = (v: LogView): El => v.contentEl as unknown as El;
const rows = (v: LogView): El[] => content(v).find((e) => e.cls === 'osbase-cms-log-list')?.children ?? [];
const messages = (v: LogView): string[] => rows(v).map((r) => r.find((e) => e.cls === 'osbase-cms-log-message')?.text ?? r.text);
const button = (v: LogView, tooltip: string): ButtonComponent => {
	const el = content(v).find((e) => e.component instanceof ButtonComponent && (e.component as ButtonComponent).tooltip.startsWith(tooltip));
	return el?.component as ButtonComponent;
};
const dropdowns = (v: LogView): DropdownComponent[] => content(v).children[0]!.children.filter((e) => e.component instanceof DropdownComponent).map((e) => e.component as DropdownComponent);

describe('Open log', () => {
	test('opens one tab in the right sidebar, newest first, and resets the counter', async ({ app, plugin, run }) => {
		logger('notes').warning('Second {path}', { path: 'pages/a.md' });
		expect(counter(plugin).text).toBe('CMS: 1 ⚠');
		await run('open-log');
		await run('open-log');
		expect(leaves(app.workspace)).toHaveLength(1);
		const v = view(app.workspace);
		expect([v.getViewType(), v.getDisplayText(), v.getIcon()]).toEqual([LOG_VIEW, 'osBase CMS log', 'scroll-text']);
		// that SupaBase Jump is missing is an info: not in the tab while debug logging is off
		expect(messages(v)).toEqual(['Second pages/a.md']);
		expect([plugin.logs.book.unseen, counter(plugin).shown]).toEqual([0, false]);
	});

	test('new records stream in; while the tab is hidden they count as new', async ({ app, plugin }) => {
		await openLog(plugin);
		const v = view(app.workspace);
		(v.containerEl as unknown as El).toggle(false);
		logger('vault').error('Could not write {path}', { path: 'x.md' });
		expect(messages(v)[0]).toBe('Could not write x.md');
		expect(counter(plugin).text).toBe('CMS: 1 ⚠');
		expect(counter(plugin).attrs['aria-label']).toBe('1 new warning or error in the CMS log');
		logger('vault').error('Again');
		expect(counter(plugin).attrs['aria-label']).toBe('2 new warnings or errors in the CMS log');
		(v.containerEl as unknown as El).toggle(true);
		app.workspace.trigger('active-leaf-change');
		expect(plugin.logs.book.unseen).toBe(0);
	});

	test('the counter opens the tab', async ({ app, plugin }) => {
		counter(plugin).click();
		await settle();
		expect(leaves(app.workspace)).toHaveLength(1);
		expect(plugin.logs.book.unseen).toBe(0);
	});

	test('filters by level and area; a path opens its note; details hold the properties', async ({ app, plugin }) => {
		plugin.settings.logging.debug = true;
		plugin.logs.apply(plugin.settings.logging);
		logger('notes').debug('Placed {path}', { path: 'content/posts/a.md', token: 'sk-1' });
		logger('vault').warning('Watch out');
		await openLog(plugin);
		const v = view(app.workspace);
		const [level, area] = dropdowns(v);
		level!.select('warning');
		expect(messages(v)).toEqual(['Watch out']);
		level!.select('trace');
		area!.select('notes');
		expect(messages(v)).toEqual(['Placed content/posts/a.md']);
		const row = rows(v)[0]!;
		row.find((e) => e.cls === 'osbase-cms-log-path')!.click();
		expect(app.workspace.links).toEqual(['content/posts/a.md']);
		expect(row.find((e) => e.tag === 'pre')?.text).toContain('[redacted]');
		area!.select('check');
		expect(messages(v)).toEqual(['No log records yet.']);
	});

	test('Copy shows the shown records in a box to copy from; Clear empties the tab', async ({ app, plugin, lastModal }) => {
		logger('jump').warning('Watch out');
		await openLog(plugin);
		const v = view(app.workspace);
		button(v, 'Show the records').click();
		await settle();
		expect(JSON.parse(lastModal(CopyModal).text)).toMatchObject({ level: 'warning', category: 'osbase-cms.jump' });
		expect(Notice.shown).toEqual([]);
		button(v, 'Clear').click();
		expect(messages(v)).toEqual(['No log records yet.']);
		expect(plugin.logs.book.all()).toEqual([]);
	});

	test('a failed action: its alert pops up once and the tab lists it without counting it', async ({ app, plugin, run }) => {
		// the report flushes the log file first; that one write fails
		const flush = plugin.logs.file.flush.bind(plugin.logs.file);
		plugin.logs.file.flush = async () => {
			plugin.logs.file.flush = flush;
			throw new Error('ENOSPC: no space left');
		};
		await run('show-debug-report');
		expect(Notice.shown).toHaveLength(1);
		expect(plugin.logs.book.all().at(-1)?.message).toMatch(/^Show debug report failed/);
		expect(plugin.logs.book.unseen).toBe(0);
		expect(app.workspace.leaves).toHaveLength(0);
	});

	test('closing the plugin stops the tab and the counter listening', async ({ app, plugin }) => {
		await openLog(plugin);
		const v = view(app.workspace);
		v.unload();
		plugin.unload();
		logger('vault').warning('After');
		expect(messages(v)).not.toContain('After');
	});
});

describe('on mobile', () => {
	test('no status bar item; the command still opens the tab', async ({ app }) => {
		Platform.isMobile = true;
		const { default: OsbaseCmsPlugin } = await import('../../src/main');
		const { MANIFEST } = await import('../fixtures');
		const p = new OsbaseCmsPlugin(app as never, MANIFEST as never);
		await p.onload();
		await settle();
		expect((p as unknown as Mocked).statusBar).toEqual([]);
		await openLog(p);
		expect(leaves(app.workspace)).toHaveLength(1);
		p.unload();
	});
});

describe('pure parts', () => {
	test('counterText and shownRecords', () => {
		expect(counterText(0)).toBe('');
		expect(counterText(3)).toBe('CMS: 3 ⚠');
		const r = (level: string, category: string) => ({ ts: '', level, category, message: level, props: {}, device: '', session: '', seq: 0 });
		expect(shownRecords([r('info', 'osbase-cms.notes'), r('error', 'osbase-cms.vault')], 'info', 'vault').map((x) => x.message)).toEqual(['error']);
	});
});
