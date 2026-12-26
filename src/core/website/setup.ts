/**
 * The website preview's setup helper, its pure part: the steps in their order, what a database answer
 * means, and which step comes next. The checks themselves are in src/features/website/setup-steps.ts,
 * the page in src/ui/views/status.ts.
 *
 * Each step needs the ones before it, so the checks run in order and stop at the first that fails: that
 * one is the current step, every later one waits.
 */

export type SetupStepId = 'installed' | 'enabled' | 'connected' | 'database' | 'site' | 'app';

/** The steps every setup has, in the order the user takes them. */
export const SETUP_STEPS: readonly SetupStepId[] = ['installed', 'enabled', 'connected', 'database', 'site'];

/**
 * The optional last step, `app` (the custom app works): it is there only while a custom app is in use
 * (Settings → Publishing → Use custom app) and its check failed (customAppCheck).
 */
export const OPTIONAL_STEPS: readonly SetupStepId[] = ['app'];

/**
 * Why a step is not done yet, when the step can fail in more than one way:
 *  - connected: `no-url`, `no-key`, `no-vault-id`, `signed-out`, `sync-off`;
 *  - database: `missing` (no CMS read API: never set up, or set up before cms_shell), `older` (an older
 *    one than this plugin's), `unreachable`;
 *  - site: `unregistered`, `no-home` (no home page in the vault; Autosetup creates it), `home-setting`
 *    (no home page in the vault, and the Home page setting is empty or names another note, which
 *    Autosetup does not create), `home-draft` (it is a draft),
 *    `home-not-synced` (published in the vault, but the database has none: not synced yet, or its
 *    date or expiry keeps it off the website).
 * `unreachable` means the check could not tell (offline, a failing database, a check that threw): the
 * preview then says it can't load and offers Try again, not the setup helper.
 */
export type SetupHint =
	| 'no-url'
	| 'no-key'
	| 'no-vault-id'
	| 'signed-out'
	| 'sync-off'
	| 'missing'
	| 'older'
	| 'unreachable'
	| 'unregistered'
	| 'no-home'
	| 'home-setting'
	| 'home-draft'
	| 'home-not-synced';

/** One step's check: passed, or not with an optional hint. */
export interface StepCheck {
	id: SetupStepId;
	ok: boolean;
	hint?: SetupHint;
	/** Why the step is not done, in the user's words, when only the check can say (the custom app's error). */
	reason?: string;
}

export type StepStatus = 'done' | 'current' | 'waiting';

export interface SetupStep {
	id: SetupStepId;
	status: StepStatus;
	hint: SetupHint | null;
	/** The check's own reason (StepCheck.reason), for the current step only. */
	reason: string | null;
}

export interface SetupProgress {
	steps: SetupStep[];
	/** The first step that is not done; null when all are. */
	current: SetupStepId | null;
	/** How many steps are done. */
	done: number;
	/** Every step is done: the website can load. */
	ready: boolean;
}

/**
 * The state of every step from the checks that ran (in order, up to the first that failed). A step
 * after the first failed one, or one that was not checked, waits. An optional step is there only when a
 * check of it is.
 */
export function setupProgress(checks: readonly StepCheck[]): SetupProgress {
	const byId = new Map(checks.map((c) => [c.id, c]));
	let current: SetupStepId | null = null;
	const ids = [...SETUP_STEPS, ...OPTIONAL_STEPS.filter((id) => byId.has(id))];
	const steps = ids.map((id): SetupStep => {
		const check = byId.get(id);
		if (current === null && check?.ok === true) return { id, status: 'done', hint: null, reason: null };
		if (current === null) {
			current = id;
			return { id, status: 'current', hint: check?.hint ?? null, reason: check?.reason ?? null };
		}
		return { id, status: 'waiting', hint: null, reason: null };
	});
	const done = steps.filter((s) => s.status === 'done').length;
	return { steps, current, done, ready: current === null };
}

/** The check could not tell whether the current step is done (see SetupHint `unreachable`). */
export function isUnreachable(progress: SetupProgress): boolean {
	return progress.steps.some((s) => s.status === 'current' && s.hint === 'unreachable');
}

/** The progress of a check that could not run at all (it threw): unreachable. */
export const UNREACHABLE: SetupProgress = setupProgress([{ id: 'installed', ok: false, hint: 'unreachable' }]);

// --- the database ------------------------------------------------------------------------------

/**
 * The website API version (`public.cms_api_version()`, MAJOR.MINOR) a setup SQL creates, read from
 * its text; null when it has none. The plugin compares the database's with the one of the SQL it ships.
 */
export function apiVersionOf(sql: string): string | null {
	const m = /create function public\.cms_api_version\(\)[^$]*\$\$\s*select\s*'(\d+\.\d+)'/i.exec(sql);
	return m?.[1] ?? null;
}

/** Compares two MAJOR.MINOR versions: negative when a is older. */
export function compareVersions(a: string, b: string): number {
	const pa = a.split('.').map((n) => Number.parseInt(n, 10) || 0);
	const pb = b.split('.').map((n) => Number.parseInt(n, 10) || 0);
	for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
		const d = (pa[i] ?? 0) - (pb[i] ?? 0);
		if (d !== 0) return d;
	}
	return 0;
}

/** What `rpc('cms_shell', {p_vault_id})` answered: its data, or its error. */
export interface ShellAnswer {
	data: unknown;
	error: unknown;
}

/** PostgREST's and Postgres' codes for a function that does not exist. */
const MISSING_CODES = new Set(['PGRST202', '42883', '42P01', 'PGRST205']);

function errorCode(error: unknown): string | null {
	if (typeof error !== 'object' || error === null) return null;
	const code = (error as { code?: unknown }).code;
	return typeof code === 'string' ? code : null;
}

/**
 * The database and site steps from the answer of `cms_shell` (supabase/versions/cms.vN.sql) as the
 * signed-in editor sees it, against the API version this plugin's setup SQL creates.
 */
export function shellChecks(answer: ShellAnswer, required: string | null): StepCheck[] {
	if (answer.error !== null && answer.error !== undefined) {
		const code = errorCode(answer.error);
		return [{ id: 'database', ok: false, hint: code !== null && MISSING_CODES.has(code) ? 'missing' : 'unreachable' }];
	}
	const data = answer.data;
	if (typeof data !== 'object' || data === null || Array.isArray(data)) return [{ id: 'database', ok: false, hint: 'missing' }];
	const shell = data as { sites?: unknown; api_version?: unknown };
	const version = typeof shell.api_version === 'string' ? shell.api_version : null;
	if (version === null) return [{ id: 'database', ok: false, hint: 'missing' }];
	if (required !== null && compareVersions(version, required) < 0) return [{ id: 'database', ok: false, hint: 'older' }];
	const database: StepCheck = { id: 'database', ok: true };
	const sites = Array.isArray(shell.sites) ? (shell.sites as unknown[]) : [];
	if (sites.length === 0) return [database, { id: 'site', ok: false, hint: 'unregistered' }];
	const main = sites[0] as { home_path?: unknown };
	const home = typeof main === 'object' && main !== null && typeof main.home_path === 'string' && main.home_path !== '';
	return [database, home ? { id: 'site', ok: true } : { id: 'site', ok: false, hint: 'no-home' }];
}

// --- the home page -----------------------------------------------------------------------------

/**
 * The main language's home page in the vault: none that Autosetup creates (`missing`: the Home page
 * setting is still the default), none that it does not (`not-set`: the setting is empty or names
 * another note), a draft, or not a draft.
 */
export type HomeNote = 'missing' | 'not-set' | 'draft' | 'published';

/**
 * The site step when the database has no home page for the site (shellChecks: `no-home`), told apart by
 * what the vault has: Autosetup creates a missing one, as a draft, and a draft is on no website, not
 * even the owner's preview (cms_site.home_path counts readable pages only).
 */
export function homeCheck(home: HomeNote): StepCheck {
	const hint: SetupHint = ({ missing: 'no-home', 'not-set': 'home-setting', draft: 'home-draft', published: 'home-not-synced' } as const)[home];
	return { id: 'site', ok: false, hint };
}

// --- the custom app ---------------------------------------------------------------------------

/** What the custom app's check found (src/features/website/build.ts, checkCustomApp). */
export type AppCheck = { ok: true } | { ok: false; reason: string };

/**
 * The optional step `app`: none while no custom app is in use or its check passed (the setup helper
 * then has its five steps); a failed step with the check's reason while it can't be used.
 */
export function customAppCheck(active: boolean, check: AppCheck | null): StepCheck | null {
	if (!active || check === null || check.ok) return null;
	return { id: 'app', ok: false, reason: check.reason };
}

// --- fixes -----------------------------------------------------------------------------------

/**
 * What the setup helper can do for a step: open a page, turn something on, copy SQL, run Autosetup,
 * open the CMS settings for the Home page setting (`home-setting`),
 * publish or open the home page, check the custom app again (`app-check`, the step's own Check again)
 * or use the delivered app instead.
 */
export type SetupFix = 'install' | 'enable' | 'jump-settings' | 'setup-sql' | 'register-sql' | 'autosetup' | 'home-setting' | 'publish-home' | 'open-home' | 'app-check' | 'delivered-app';

/** The fixes of the current step, the main one first; an unreachable database has none (only Check again). */
export function fixesOf(step: SetupStep): SetupFix[] {
	if (step.status !== 'current') return [];
	switch (step.id) {
		case 'installed':
			return ['install'];
		case 'enabled':
			return ['enable'];
		case 'connected':
			return ['jump-settings'];
		case 'database':
			return step.hint === 'unreachable' ? [] : ['setup-sql'];
		case 'site':
			switch (step.hint) {
				case 'unregistered':
					return ['register-sql'];
				case 'home-setting':
					return ['home-setting'];
				case 'home-draft':
					return ['publish-home', 'open-home'];
				case 'home-not-synced':
					return ['open-home'];
				default:
					return ['autosetup'];
			}
		case 'app':
			return ['app-check', 'delivered-app'];
	}
}
