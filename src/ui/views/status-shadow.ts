/**
 * Where the website preview's status pages (./status.ts) are drawn: a shadow root on an element of the
 * view, so Obsidian's CSS and the website's never mix. It holds two stylesheets:
 *  - the website app's design (pkg/webapp/status.css: the pinned web app's status/status.css, copied
 *    from its zip by `npm run webapp:pin`; the app's tokens, base styles and components), inlined into
 *    main.js by esbuild;
 *  - the site's theme from the plugin's own settings (src/core/settings/theme-css.ts, the CSS the
 *    database serves the website), replaced whenever the theme changes.
 * A custom app changes neither: the status pages always have the delivered app's design and the theme.
 *
 * Light or dark follows Obsidian's theme (body.theme-dark), as the website follows the reader's choice:
 * `data-theme` on the host (its color-scheme) and on the page's scope (Tailwind's dark: variant).
 *
 * Stylesheets are constructed (adoptedStyleSheets) with the host window's CSSStyleSheet, so a pop-out
 * window gets its own; no <style> element is made. The app's sheet is made once per window and shared;
 * a view keeps its host, shadow root and theme sheet across redraws (only the page is drawn again).
 */
import STATUS_CSS from '../../../pkg/webapp/status.css';
import { hostCss } from '../../core/website/shadow-css';

/** The website's design for a shadow root, rewritten once. */
let appCss: string | null = null;

/** A window with its own CSSStyleSheet constructor (a pop-out window has another than the main one). */
type SheetWindow = Window & { CSSStyleSheet: typeof CSSStyleSheet };

/** The website's design as a constructed stylesheet, one per window: every status page of a window shares it. */
const appSheets = new WeakMap<Window, CSSStyleSheet>();

function appSheet(win: SheetWindow): CSSStyleSheet {
	let sheet = appSheets.get(win);
	if (sheet === undefined) {
		sheet = new win.CSSStyleSheet();
		appCss ??= hostCss(STATUS_CSS);
		sheet.replaceSync(appCss);
		appSheets.set(win, sheet);
	}
	return sheet;
}

export class StatusShadow {
	/** The element the pages are drawn in, inside the shadow root; a page empties it and draws itself. */
	readonly page: HTMLElement;
	private readonly root: ShadowRoot;
	/** The window the sheets were made for. */
	private win: Window | null = null;
	private theme: CSSStyleSheet | null = null;
	/** The theme sheet's text, for a new window's sheet. */
	private themeText = '';

	constructor(private readonly host: HTMLElement) {
		this.root = host.attachShadow({ mode: 'open' });
		this.page = this.root.createDiv({ cls: 'osbase-cms-status-scope' });
		this.adopt();
	}

	/**
	 * The stylesheets of the host's window. A sheet can't be shared with another window's document, so
	 * a view moved to a pop-out (or back) gets that window's: its app sheet and a new theme sheet.
	 */
	private adopt(): CSSStyleSheet {
		const win = this.host.win as SheetWindow;
		if (this.theme !== null && win === this.win) return this.theme;
		this.win = win;
		const theme = new win.CSSStyleSheet();
		theme.replaceSync(this.themeText);
		this.theme = theme;
		this.root.adoptedStyleSheets = [appSheet(win), theme];
		return theme;
	}

	/** The theme's CSS (themeCss), after the website's design. */
	setTheme(css: string): void {
		const theme = this.adopt();
		const text = hostCss(css, { theme: true });
		if (text === this.themeText) return;
		this.themeText = text;
		theme.replaceSync(text);
	}

	/** Light or dark, as Obsidian is. */
	setDark(dark: boolean): void {
		const scheme = dark ? 'dark' : 'light';
		this.host.setAttr('data-theme', scheme);
		this.page.setAttr('data-theme', scheme);
	}
}
