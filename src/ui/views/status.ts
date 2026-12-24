/**
 * The website preview's status page: what the view shows in place of the website when it can't show
 * the note (src/ui/views/website.ts). Three kinds, one shape (an icon, a heading, one sentence, the
 * buttons that help):
 *  - the setup helper: the steps of src/core/website/setup.ts as a checklist; done steps collapse to a
 *    check line, only the current one is open with its sentence and its fix, later ones wait;
 *  - not on the website: the note's name, the reason (src/core/website/absent.ts) and what to do;
 *  - the website can't load: the error's own message and Try again.
 * Drawn inside a shadow root (./status-shadow.ts) and styled by the website app's design
 * (the web app's src/status/status.css on branch webapp, pinned as pkg/webapp/status.css: the `osbase-cms-status-*` classes with the app's tokens and components,
 * the Button, the Badge, the Icon tile) and the site's theme, so the pages look like the website.
 * The text is the user's: short, plain, no build steps.
 */
import { setIcon } from 'obsidian';
import type { Absence, AbsentReason } from '../../core/website/absent';
import type { SetupFix, SetupHint, SetupProgress, SetupStep, SetupStepId } from '../../core/website/setup';
import { fixesOf } from '../../core/website/setup';

/** A button of the page; `run` is already wrapped for runAction by the view. */
export interface StatusButton {
	text: string;
	icon: string;
	/** The page's main action (the app's primary Button; the others are outline Buttons). */
	cta?: boolean;
	run: () => void;
}

export interface StatusPage {
	icon: string;
	title: string;
	text: string;
	buttons: StatusButton[];
	/** Says what changed, for screen readers too (aria-live). */
	live?: string;
}

const ROOT = 'osbase-cms-status';
const LIVE_DELAY_MS = 50;

function shell(el: HTMLElement, kind: string): HTMLElement {
	el.empty();
	const page = el.createDiv({ cls: `${ROOT} ${ROOT}-${kind}` });
	return page.createDiv({ cls: `${ROOT}-inner` });
}

function buttons(el: HTMLElement, list: readonly StatusButton[]): HTMLElement[] {
	if (list.length === 0) return [];
	const made: HTMLElement[] = [];
	const row = el.createDiv({ cls: `${ROOT}-actions` });
	for (const b of list) {
		const button = row.createEl('button', { cls: b.cta === true ? `${ROOT}-button is-cta` : `${ROOT}-button`, attr: { type: 'button' } });
		const icon = button.createSpan({ cls: `${ROOT}-button-icon`, attr: { 'aria-hidden': 'true' } });
		setIcon(icon, b.icon);
		button.createSpan({ text: b.text });
		button.addEventListener('click', () => b.run());
		made.push(button);
	}
	return made;
}

function head(inner: HTMLElement, icon: string, title: string, text: string): void {
	const mark = inner.createDiv({ cls: `${ROOT}-icon`, attr: { 'aria-hidden': 'true' } });
	setIcon(mark, icon);
	inner.createEl('h2', { cls: `${ROOT}-title`, text: title });
	inner.createEl('p', { cls: `${ROOT}-text`, text });
}

/** The live region: screen readers hear what a check found; `visible` shows it on the page too. */
function live(inner: HTMLElement, text: string | undefined, visible = true): HTMLElement {
	const el = inner.createEl('p', { cls: visible ? `${ROOT}-live` : `${ROOT}-live ${ROOT}-sr`, attr: { 'aria-live': 'polite', role: 'status' } });
	// filled a moment after the region is in the page: screen readers announce a change, not a new region
	// the element's own window: a pop-out window has its own timers
	if (text !== undefined && text !== '') el.win.setTimeout(() => el.setText(text), LIVE_DELAY_MS);
	return el;
}

/** A page with an icon, a heading, a sentence and its buttons (not on the website, can't load). */
export function renderStatus(el: HTMLElement, kind: 'absent' | 'error', page: StatusPage): void {
	const inner = shell(el, kind);
	head(inner, page.icon, page.title, page.text);
	buttons(inner, page.buttons);
	live(inner, page.live);
}

// --- the setup helper ------------------------------------------------------------------------

const STEP_TEXT: Record<SetupStepId, { todo: string; done: string; text: string }> = {
	installed: { todo: 'Install SupaBase Jump', done: 'SupaBase Jump is installed', text: 'It syncs your notes with your own Supabase project. Your website reads them from there.' },
	enabled: { todo: 'Turn on SupaBase Jump', done: 'SupaBase Jump is on', text: "It's installed, but turned off." },
	connected: { todo: 'Connect your Supabase project', done: 'Connected to Supabase', text: 'Finish the setup in SupaBase Jump.' },
	database: { todo: 'Set up the database', done: 'The database is ready', text: "Copy the setup SQL, run it in your project's SQL editor, then check again." },
	site: { todo: 'Create your website', done: 'Your website is ready', text: 'Autosetup creates its home page.' },
	app: { todo: 'Custom app works', done: 'Your custom app works', text: "Your custom app can't be used." },
};

/** The can't-load page's sentence when Supabase did not answer (the setup check or the address lookup). */
export const UNREACHABLE_TEXT = "Your Supabase project didn't answer. Check your connection, then try again.";

const HINT_TEXT: Record<SetupHint, string> = {
	'no-url': "Add your project's URL in SupaBase Jump's settings.",
	'no-key': "Add your project's Anon key in SupaBase Jump's settings.",
	'no-vault-id': "Finish SupaBase Jump's setup, so this vault gets its vault ID.",
	'sync-off': "In SupaBase Jump's settings, turn on Sync settings, themes and plugins. Your website reads its settings from there.",
	'signed-out': 'Sign in to SupaBase Jump.',
	missing: "Run the setup SQL in your project's SQL editor: it sets up your database or brings it up to date.",
	older: "Your database is set up for an older version of osBase CMS. Run the new setup SQL in your project's SQL editor.",
	unreachable: UNREACHABLE_TEXT,
	unregistered: "Run the registration SQL in your project's SQL editor. It makes this vault a website.",
	'no-home': 'Your website needs a home page. Autosetup creates it; then give SupaBase Jump a moment to sync.',
	'home-setting': 'Your website needs a home page, and the Home page setting names no note in your vault. Choose your home page in the CMS settings: Website, then Home page.',
	'home-draft': "Your home page is a draft, so your website can't show it yet. Publish it (untick draft in its properties), then give SupaBase Jump a moment to sync.",
	'home-not-synced': "Your home page hasn't reached your website yet. Give SupaBase Jump a moment to sync. If its date is in the future or it has expired, change that first.",
};

const FIX: Record<SetupFix, { text: string; icon: string }> = {
	install: { text: 'Install', icon: 'download' },
	enable: { text: 'Turn on', icon: 'power' },
	'jump-settings': { text: 'Open SupaBase Jump settings', icon: 'settings' },
	'setup-sql': { text: 'Copy setup SQL', icon: 'copy' },
	'register-sql': { text: 'Copy registration SQL', icon: 'copy' },
	autosetup: { text: 'Run Autosetup', icon: 'wand-sparkles' },
	'home-setting': { text: 'Open CMS settings', icon: 'settings' },
	'publish-home': { text: 'Publish home page', icon: 'send' },
	'open-home': { text: 'Open home page', icon: 'file-text' },
	'app-check': { text: 'Check again', icon: 'refresh-cw' },
	'delivered-app': { text: 'Use the app osBase CMS delivers', icon: 'globe' },
};

/** The label of a step as the checklist shows it. */
export function stepLabel(step: Pick<SetupStep, 'id' | 'status'>): string {
	return step.status === 'done' ? STEP_TEXT[step.id].done : STEP_TEXT[step.id].todo;
}

/** The sentence of the current step: the check's own reason (the custom app's), its hint's, or the step's. */
export function stepText(step: Pick<SetupStep, 'id' | 'hint'> & { reason?: string | null }): string {
	if (step.reason !== undefined && step.reason !== null && step.reason !== '') return step.reason;
	return step.hint === null ? STEP_TEXT[step.id].text : HINT_TEXT[step.hint];
}

const STATUS_WORD = { done: 'Done', current: 'Next step', waiting: 'Not yet' } as const;

export interface SetupHandlers {
	fix: (fix: SetupFix) => void;
	check: () => void;
}

export interface SetupView {
	/** What the live region says (the result of a check). */
	live?: string;
	/** Steps done since the page was drawn last: their check appears with a little motion. */
	fresh?: readonly SetupStepId[];
}

/** The setup helper: the checklist, its progress, the current step's fixes and Check again (returned, to give it the focus). */
export function renderSetup(el: HTMLElement, progress: SetupProgress, on: SetupHandlers, view: SetupView = {}): { check: HTMLElement } {
	const inner = shell(el, 'setup');
	head(inner, 'globe', 'Set up your website', 'Your notes show here once these steps are done.');
	const total = progress.steps.length;
	const meter = inner.createDiv({ cls: `${ROOT}-progress` });
	meter.createSpan({ cls: `${ROOT}-count`, text: `${progress.done} of ${total} done` });
	const track = meter.createDiv({ cls: `${ROOT}-track`, attr: { role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': String(total), 'aria-valuenow': String(progress.done), 'aria-label': 'Setup' } });
	for (const s of progress.steps) track.createSpan({ cls: `${ROOT}-segment is-${s.status}` });

	const list = inner.createEl('ol', { cls: `${ROOT}-steps` });
	let ownCheck: HTMLElement | undefined;
	for (const step of progress.steps) {
		const fresh = step.status === 'done' && view.fresh?.includes(step.id) === true;
		const item = list.createEl('li', { cls: `${ROOT}-step is-${step.status}${fresh ? ' is-fresh' : ''}` });
		if (step.status === 'current') item.setAttr('aria-current', 'step');
		const marker = item.createSpan({ cls: `${ROOT}-marker`, attr: { 'aria-hidden': 'true' } });
		if (step.status === 'done') setIcon(marker, 'check');
		const body = item.createDiv({ cls: `${ROOT}-step-body` });
		const label = body.createEl(step.status === 'current' ? 'h3' : 'span', { cls: `${ROOT}-step-label` });
		label.createSpan({ cls: `${ROOT}-sr`, text: `${STATUS_WORD[step.status]}: ` });
		label.createSpan({ text: stepLabel(step) });
		if (step.status !== 'current') continue;
		body.createEl('p', { cls: `${ROOT}-step-text`, text: stepText(step) });
		const fixes = fixesOf(step);
		const made = buttons(
			body,
			// the step's own Check again is Check again itself
			fixes.map((f, i) => ({ ...FIX[f], cta: i === 0, run: f === 'app-check' ? on.check : () => on.fix(f) })),
		);
		const at = fixes.indexOf('app-check');
		if (at >= 0) ownCheck = made[at];
	}
	// a foot without a button of its own (the step has its own Check again) is-bare: no rule over it
	const foot = inner.createDiv({ cls: ownCheck === undefined ? `${ROOT}-foot` : `${ROOT}-foot is-bare` });
	const current = progress.steps.find((s) => s.status === 'current');
	// the main button when the current step has no fix of its own; none when the step has its own Check again
	const [check] = ownCheck === undefined ? buttons(foot, [{ text: 'Check again', icon: 'refresh-cw', cta: current !== undefined && fixesOf(current).length === 0, run: on.check }]) : [ownCheck];
	// the checklist itself shows what changed; the sentence is for screen readers
	live(foot, view.live, false);
	return { check: check! };
}

/** What the live region says after a check. */
export function setupLiveText(progress: SetupProgress): string {
	const step = progress.steps.find((s) => s.status === 'current');
	return step === undefined ? 'All done. Loading your website…' : `${progress.done} of ${progress.steps.length} done. Next: ${stepLabel(step)}.`;
}

// --- not on the website ------------------------------------------------------------------------

export const ABSENT_ICON: Record<AbsentReason, string> = {
	outside: 'folder-x',
	unregistered: 'folder-x',
	'no-page': 'file-minus',
	issues: 'triangle-alert',
	'not-synced': 'refresh-cw',
};

/** The sentence that says why a note is not on the website; a draft or a date adds a clause to not-synced. */
export function absentText(absence: Pick<Absence, 'reason' | 'state' | 'date'>): string {
	switch (absence.reason) {
		case 'outside':
			return "This note isn't in one of your website's folders, so it isn't published.";
		case 'unregistered':
			return "This note's folder isn't a content base or collection yet, so it isn't published.";
		case 'no-page':
			return 'The entries of this collection have no page of their own.';
		case 'issues':
			return 'Something in this note keeps it off the website.';
		case 'not-synced':
			return `This note hasn't reached the website yet. SupaBase Jump may still be syncing it.${stateClause(absence)}`;
	}
}

function stateClause({ state, date }: Pick<Absence, 'state' | 'date'>): string {
	const day = date === null ? '' : formatDay(date);
	switch (state) {
		case 'draft':
			return " It's a draft, so only you and the people you share it with see it.";
		case 'scheduled':
			return ` Visitors see it from ${day}.`;
		case 'expired':
			return ` Visitors stopped seeing it on ${day}.`;
		case null:
			return '';
	}
}

/** A date as the user reads it (a date with a time keeps its time). */
export function formatDay(date: string): string {
	const ms = Date.parse(date.replace(' ', 'T'));
	if (Number.isNaN(ms)) return date;
	const withTime = /\d[T ]\d{2}:\d{2}/.test(date);
	// a day without a time is that day wherever the reader is
	return new Date(ms).toLocaleString(undefined, withTime ? { dateStyle: 'medium', timeStyle: 'short' } : { dateStyle: 'medium', timeZone: 'UTC' });
}
