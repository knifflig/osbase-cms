/**
 * CSS written for a document, for a shadow root: the plugin's status pages (src/ui/views/status.ts) live
 * in one, with the website's stylesheet (app/dist-status/status.css) and the site's theme
 * (src/core/settings/theme-css.ts). Both put their tokens on :root, which no element of a shadow root
 * matches; its host is :host. So `:root` becomes `:host`, and `:root` with attribute or :not() conditions
 * becomes `:host(<conditions>)` (`:root[data-theme=dark]` → `:host([data-theme=dark])`).
 *
 * Checked first: a shadow root has no option to treat its host as :root, and adoptedStyleSheets take
 * the CSS as it is.
 */

/** `:root` and the attribute selectors and :not() that follow it (one level of parentheses inside :not). */
const ROOT = /:root((?:\[[^\]]*\]|:not\((?:[^()]|\([^()]*\))*\))*)(?![\w-])/g;

export function hostCss(css: string): string {
	return css.replace(ROOT, (_m, conditions: string) => (conditions === '' ? ':host' : `:host(${conditions})`));
}
