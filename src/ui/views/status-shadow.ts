/**
 * Where the website preview's status pages (./status.ts) are drawn: a shadow root on an element of the
 * view, so Obsidian's CSS and the website's never mix. It holds two stylesheets:
 *  - the website app's design (app/dist-status/status.css, built from app/src/status/status.css: the
 *    app's tokens, base styles and components), inlined into main.js by esbuild;
 *  - the site's theme from the plugin's own settings (src/core/settings/theme-css.ts, the CSS the
 *    database serves the website), replaced whenever the theme changes.
 * A custom app changes neither: the status pages always have the delivered app's design and the theme.
 *
 * Light or dark follows Obsidian's theme (body.theme-dark), as the website follows the reader's choice:
 * `data-theme` on the host (its color-scheme) and on the page's scope (Tailwind's dark: variant).
 *
 * Stylesheets are constructed (adoptedStyleSheets) with the host window's CSSStyleSheet, so a pop-out
 * window gets its own; no <style> element is made.
 */
import STATUS_CSS from '../../../app/dist-status/status.css';
import { hostCss } from '../../core/website/shadow-css';

/** The website's design for a shadow root, rewritten once. */
let appCss: string | null = null;

export class StatusShadow {
	/** The element the pages are drawn in, inside the shadow root. */
	readonly page: HTMLElement;
	private readonly theme: CSSStyleSheet;

	constructor(private readonly host: HTMLElement) {
		const root = host.attachShadow({ mode: 'open' });
		const Sheet = (host.win as Window & typeof globalThis).CSSStyleSheet;
		const app = new Sheet();
		appCss ??= hostCss(STATUS_CSS);
		app.replaceSync(appCss);
		this.theme = new Sheet();
		root.adoptedStyleSheets = [app, this.theme];
		this.page = root.createDiv({ cls: 'osbase-cms-status-scope' });
	}

	/** The theme's CSS (themeCss), after the website's design. */
	setTheme(css: string): void {
		this.theme.replaceSync(hostCss(css));
	}

	/** Light or dark, as Obsidian is. */
	setDark(dark: boolean): void {
		const scheme = dark ? 'dark' : 'light';
		this.host.setAttr('data-theme', scheme);
		this.page.setAttr('data-theme', scheme);
	}
}
