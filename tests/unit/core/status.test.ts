/**
 * The website preview's status pages, their pure rules: the setup helper's steps and next step
 * (src/core/website/setup.ts) and why a note is not on the website (src/core/website/absent.ts).
 */
import { describe, expect, it } from 'vitest';
import { locate } from '../../../src/core/location/locate';
import { DEFAULT_SETTINGS } from '../../../src/core/settings/defaults';
import { SETUP_SQL } from '../../../src/core/sql/bundle';
import { absentReason, BLOCKING_ISSUES } from '../../../src/core/website/absent';
import { apiVersionOf, compareVersions, customAppCheck, fixesOf, homeCheck, isUnreachable, SETUP_STEPS, setupProgress, shellChecks, type StepCheck, UNREACHABLE } from '../../../src/core/website/setup';

describe('the setup helper: steps and the next step', () => {
	it('runs in a fixed order', () => {
		expect(SETUP_STEPS).toEqual(['installed', 'enabled', 'connected', 'database', 'site']);
	});

	it('nothing checked: the first step is current, the rest wait', () => {
		const p = setupProgress([]);
		expect(p).toMatchObject({ current: 'installed', done: 0, ready: false });
		expect(p.steps.map((s) => s.status)).toEqual(['current', 'waiting', 'waiting', 'waiting', 'waiting']);
	});

	it('the first failed check is current with its hint; everything after it waits, even when it passed', () => {
		const checks: StepCheck[] = [
			{ id: 'installed', ok: true },
			{ id: 'enabled', ok: true },
			{ id: 'connected', ok: false, hint: 'signed-out' },
			{ id: 'database', ok: true },
		];
		const p = setupProgress(checks);
		expect(p.current).toBe('connected');
		expect(p.done).toBe(2);
		expect(p.steps).toEqual([
			{ id: 'installed', status: 'done', hint: null, reason: null },
			{ id: 'enabled', status: 'done', hint: null, reason: null },
			{ id: 'connected', status: 'current', hint: 'signed-out', reason: null },
			{ id: 'database', status: 'waiting', hint: null, reason: null },
			{ id: 'site', status: 'waiting', hint: null, reason: null },
		]);
	});

	it('every step done: ready', () => {
		const p = setupProgress(SETUP_STEPS.map((id) => ({ id, ok: true })));
		expect(p).toMatchObject({ current: null, done: 5, ready: true });
	});

	it('a failed check without a hint: current, hint null', () => {
		expect(setupProgress([{ id: 'installed', ok: false }]).steps[0]).toEqual({ id: 'installed', status: 'current', hint: null, reason: null });
	});

	it('the fixes of the current step, the main one first', () => {
		const current = (id: (typeof SETUP_STEPS)[number], hint: Parameters<typeof fixesOf>[0]['hint'] = null) => fixesOf({ id, status: 'current', hint, reason: null });
		expect(current('installed')).toEqual(['install']);
		expect(current('enabled')).toEqual(['enable']);
		expect(current('connected', 'no-url')).toEqual(['jump-settings']);
		expect(current('database', 'missing')).toEqual(['setup-sql']);
		expect(current('database', 'older')).toEqual(['setup-sql']);
		expect(current('database', 'unreachable')).toEqual([]);
		expect(current('site', 'unregistered')).toEqual(['register-sql']);
		expect(current('site', 'no-home')).toEqual(['autosetup']);
		// a Home page setting that Autosetup does not answer: the settings, not Autosetup
		expect(current('site', 'home-setting')).toEqual(['home-setting']);
		// Autosetup's home page is a draft: publishing it, not Autosetup again, finishes the step
		expect(current('site', 'home-draft')).toEqual(['publish-home', 'open-home']);
		expect(current('site', 'home-not-synced')).toEqual(['open-home']);
		expect(fixesOf({ id: 'installed', status: 'done', hint: null, reason: null })).toEqual([]);
		expect(fixesOf({ id: 'site', status: 'waiting', hint: null, reason: null })).toEqual([]);
	});
});

describe('the setup helper: the custom app', () => {
	const ok = SETUP_STEPS.map((id): StepCheck => ({ id, ok: true }));

	it('no step while no custom app is in use, it was not checked or its check passed', () => {
		expect(customAppCheck(false, { ok: false, reason: 'x' })).toBeNull();
		expect(customAppCheck(true, null)).toBeNull();
		expect(customAppCheck(true, { ok: true })).toBeNull();
		expect(setupProgress(ok)).toMatchObject({ ready: true, done: 5 });
		expect(setupProgress(ok).steps.map((s) => s.id)).toEqual(SETUP_STEPS);
	});

	it('a custom app that fails its check: an optional sixth step, current, with the check\'s reason and its fixes', () => {
		const app = customAppCheck(true, { ok: false, reason: 'The release has no website.' });
		expect(app).toEqual({ id: 'app', ok: false, reason: 'The release has no website.' });
		const p = setupProgress([...ok, app!]);
		expect(p).toMatchObject({ current: 'app', done: 5, ready: false });
		expect(p.steps.at(-1)).toEqual({ id: 'app', status: 'current', hint: null, reason: 'The release has no website.' });
		expect(fixesOf(p.steps.at(-1)!)).toEqual(['app-check', 'delivered-app']);
	});

	it('waits behind an earlier step that is not done', () => {
		const p = setupProgress([{ id: 'installed', ok: false }, { id: 'app', ok: false, reason: 'x' }]);
		expect(p.steps.map((s) => s.status)).toEqual(['current', 'waiting', 'waiting', 'waiting', 'waiting', 'waiting']);
		expect(p.steps.at(-1)?.reason).toBeNull();
	});
});

describe('the setup helper: the database', () => {
	const shell = (o: Record<string, unknown> = {}) => ({ data: { sites: [{ main: true, home_path: '/en/' }], menus: [], api_version: '2.2', ...o }, error: null });

	it('reads the API version from the setup SQL the plugin ships', () => {
		expect(apiVersionOf(SETUP_SQL)).toMatch(/^\d+\.\d+$/);
		expect(apiVersionOf("create function public.cms_api_version() returns text\nlanguage sql immutable set search_path = '' as $$ select '3.10' $$;")).toBe('3.10');
		expect(apiVersionOf('select 1')).toBeNull();
	});

	it('compares MAJOR.MINOR as numbers', () => {
		expect(compareVersions('2.2', '2.10')).toBeLessThan(0);
		expect(compareVersions('3.0', '2.9')).toBeGreaterThan(0);
		expect(compareVersions('2.2', '2.2')).toBe(0);
		expect(compareVersions('2', '2.0')).toBe(0);
		expect(compareVersions('x.1', '0.1')).toBe(0);
	});

	it('set up with a home page: both steps done', () => {
		expect(shellChecks(shell(), '2.2')).toEqual([{ id: 'database', ok: true }, { id: 'site', ok: true }]);
		expect(shellChecks(shell({ api_version: '2.5' }), '2.2')).toEqual([{ id: 'database', ok: true }, { id: 'site', ok: true }]);
		expect(shellChecks(shell(), null)[0]).toEqual({ id: 'database', ok: true });
	});

	it('no cms_shell (never set up, or a version before it): missing; an older API: older', () => {
		expect(shellChecks({ data: null, error: { code: 'PGRST202', message: 'Could not find the function' } }, '2.2')).toEqual([{ id: 'database', ok: false, hint: 'missing' }]);
		expect(shellChecks({ data: null, error: { code: '42883' } }, '2.2')).toEqual([{ id: 'database', ok: false, hint: 'missing' }]);
		expect(shellChecks(shell({ api_version: '2.1' }), '2.2')).toEqual([{ id: 'database', ok: false, hint: 'older' }]);
		expect(shellChecks(shell({ api_version: 1 }), '2.2')).toEqual([{ id: 'database', ok: false, hint: 'missing' }]);
		expect(shellChecks({ data: [], error: null }, '2.2')).toEqual([{ id: 'database', ok: false, hint: 'missing' }]);
		expect(shellChecks({ data: null, error: null }, '2.2')).toEqual([{ id: 'database', ok: false, hint: 'missing' }]);
	});

	it('unreachable: only when the current step could not be told; a check that threw is unreachable', () => {
		expect(isUnreachable(setupProgress([{ id: 'installed', ok: true }, { id: 'enabled', ok: true }, { id: 'connected', ok: true }, ...shellChecks({ data: null, error: new TypeError('Failed to fetch') }, '2.2')]))).toBe(true);
		expect(isUnreachable(setupProgress([{ id: 'installed', ok: true }, { id: 'enabled', ok: true }, { id: 'connected', ok: true }, ...shellChecks({ data: null, error: { code: 'PGRST202' } }, '2.2')]))).toBe(false);
		expect(isUnreachable(setupProgress([]))).toBe(false);
		expect(isUnreachable(UNREACHABLE)).toBe(true);
		expect(UNREACHABLE.ready).toBe(false);
	});

	it('any other error (offline, a timeout): unreachable', () => {
		expect(shellChecks({ data: null, error: new TypeError('Failed to fetch') }, '2.2')).toEqual([{ id: 'database', ok: false, hint: 'unreachable' }]);
		expect(shellChecks({ data: null, error: 'down' }, '2.2')).toEqual([{ id: 'database', ok: false, hint: 'unreachable' }]);
	});

	it('no site rows: not registered; no home page: no-home', () => {
		expect(shellChecks(shell({ sites: [] }), '2.2')[1]).toEqual({ id: 'site', ok: false, hint: 'unregistered' });
		expect(shellChecks(shell({ sites: 'x' }), '2.2')[1]).toEqual({ id: 'site', ok: false, hint: 'unregistered' });
		expect(shellChecks(shell({ sites: [{ main: true, home_path: null }] }), '2.2')[1]).toEqual({ id: 'site', ok: false, hint: 'no-home' });
		expect(shellChecks(shell({ sites: [{ main: true, home_path: '' }] }), '2.2')[1]).toEqual({ id: 'site', ok: false, hint: 'no-home' });
		expect(shellChecks(shell({ sites: [null] }), '2.2')[1]).toEqual({ id: 'site', ok: false, hint: 'no-home' });
		// the vault tells why the database has none
		expect(homeCheck('missing')).toEqual({ id: 'site', ok: false, hint: 'no-home' });
		expect(homeCheck('not-set')).toEqual({ id: 'site', ok: false, hint: 'home-setting' });
		expect(homeCheck('draft')).toEqual({ id: 'site', ok: false, hint: 'home-draft' });
		expect(homeCheck('published')).toEqual({ id: 'site', ok: false, hint: 'home-not-synced' });
	});
});

describe('why a note is not on the website', () => {
	const s = structuredClone(DEFAULT_SETTINGS);
	const NOW = Date.parse('2026-12-22T12:00:00Z');
	const why = (path: string, fm: Record<string, unknown> = {}, codes: string[] = []) => absentReason(path, locate(path, s), fm, s, () => codes, NOW);

	it('outside the CMS folders, or in an attachments folder: outside', () => {
		expect(why('Welcome.md').reason).toBe('outside');
		expect(why('notes/idea.md').reason).toBe('outside');
		expect(why('pages/_attachments/x.md').reason).toBe('outside');
		expect(why('content/posts/_attachments/x.md').reason).toBe('outside');
	});

	it('in the content or collections folder, but not in a registered base or collection: unregistered', () => {
		expect(why('content/recipes/bread.md').reason).toBe('unregistered');
		expect(why('content/top.md').reason).toBe('unregistered');
		expect(why('collections/places/rome.md').reason).toBe('unregistered');
	});

	it('a collection without pages, and the media collection: no page', () => {
		const t = structuredClone(DEFAULT_SETTINGS);
		t.collections.items.push({ ...t.collections.items[0]!, name: 'tools', folder: 'tools', public: false });
		expect(absentReason('collections/tools/oven.md', locate('collections/tools/oven.md', t), {}, t, () => [], NOW).reason).toBe('no-page');
		expect(why('collections/media/photo.md').reason).toBe('no-page');
		// a public collection's entry is live without a draft property
		expect(why('collections/authors/ann.md').reason).toBe('not-synced');
	});

	it('a draft, a future date or a passed expiry is not-synced (editors get synced ones), with the state for its wording', () => {
		// cms_note_paths gives a signed-in editor drafts, scheduled and expired entries too
		expect(why('pages/about.md')).toEqual({ reason: 'not-synced', state: 'draft', date: null });
		expect(why('pages/about.md', { draft: true }).state).toBe('draft');
		expect(why('pages/about.md', { draft: 'Yes' }).state).toBe('draft');
		expect(why('pages/about.md', { draft: null }).state).toBe('draft');
		expect(why('content/posts/a.md', { draft: false, date: '2026-01-01' })).toEqual({ reason: 'not-synced', state: null, date: null });
		expect(why('pages/about.md', { draft: 'no' }).state).toBeNull();
		expect(why('pages/about.md', { draft: 1 }).state).toBeNull();
		expect(why('collections/authors/ann.md', { draft: true })).toEqual({ reason: 'not-synced', state: 'draft', date: null });
		expect(why('collections/authors/ann.md').state).toBeNull();
	});

	it('a date in the future: scheduled; an expiry in the past: expired; with the date as written', () => {
		expect(why('pages/a.md', { draft: false, date: '2027-01-05' })).toEqual({ reason: 'not-synced', state: 'scheduled', date: '2027-01-05' });
		expect(why('pages/a.md', { draft: false, date: '2026-12-22 13:00' })).toEqual({ reason: 'not-synced', state: 'scheduled', date: '2026-12-22 13:00' });
		expect(why('pages/a.md', { draft: false, expires: '2026-12-01' })).toEqual({ reason: 'not-synced', state: 'expired', date: '2026-12-01' });
		expect(why('pages/a.md', { draft: false, date: new Date('2027-02-01T00:00:00Z') }).state).toBe('scheduled');
		expect(why('pages/a.md', { draft: false, date: '2026-01-01', expires: '2027-01-01' }).state).toBeNull();
		expect(why('pages/a.md', { draft: false, date: 'soon', expires: 3 }).state).toBeNull();
	});

	it('reads a date and time without a zone as UTC, as the database does (cms.to_date), in any time zone', () => {
		const saved = process.env['TZ'];
		try {
			for (const zone of ['America/New_York', 'Asia/Tokyo', 'UTC']) {
				process.env['TZ'] = zone;
				expect(why('pages/a.md', { draft: false, date: '2026-12-22 11:30' }).state).toBeNull();
				expect(why('pages/a.md', { draft: false, date: '2026-12-22T12:30' }).state).toBe('scheduled');
				expect(why('pages/a.md', { draft: false, expires: '2026-12-22T12:30:00' }).state).toBeNull();
				expect(why('pages/a.md', { draft: false, expires: '2026-12-22 11:59' }).state).toBe('expired');
			}
		} finally {
			if (saved === undefined) delete process.env['TZ'];
			else process.env['TZ'] = saved;
		}
	});

	it('a problem that keeps it off comes before a draft or a date', () => {
		expect(why('content/posts/a.md', {}, ['missing-date']).reason).toBe('issues');
		expect(why('content/posts/a.md', { draft: false, date: '2999-01-01' }, ['missing-start-page']).reason).toBe('issues');
	});

	it('a problem that keeps it off: issues; other findings do not count', () => {
		expect(BLOCKING_ISSUES).toContain('missing-date');
		expect(why('content/posts/a.md', { draft: false }, ['missing-description', 'missing-date']).reason).toBe('issues');
		expect(why('content/posts/a.md', { draft: false }, ['missing-description']).reason).toBe('not-synced');
	});

	it('asks for the check only when the place does not explain it', () => {
		let asked = 0;
		const codes = () => {
			asked++;
			return [];
		};
		absentReason('notes/a.md', locate('notes/a.md', s), {}, s, codes, NOW);
		expect(asked).toBe(0);
		absentReason('pages/a.md', locate('pages/a.md', s), {}, s, codes, NOW);
		expect(asked).toBe(1);
	});
});
