// The site's custom fonts that are files in the vault. theme_css (cms_shell, API 2.4) names such a font's
// file as `src:url("cms-media:<Storage key>")` in its @font-face rule: the database cannot sign, so the
// app does, the way it signs every CMS file (src/media/signer.ts), and adopts those rules with the signed
// URLs as a constructed stylesheet of their own (document.adoptedStyleSheets: Obsidian's community scanner,
// which lints this app too, refuses a <style> element; every browser of the es2023 target has it, and
// the plugin's preview runs the app in an iframe, a document of its own). The app leaves them out of the theme itself
// (withoutVaultFonts, src/boot/start.ts), so the browser never asks for a `cms-media:` address; until
// the fonts are signed the tokens' fallback faces show. A font that cannot be signed is left out. A font from an https address
// stays in the theme as it is. In the views' chunk, like the logo and the favicon.
import { useEffect, useSyncExternalStore } from 'react';
import { signer } from '@/media/signer';
import type { Signable } from '@/media/sign';

// the generated rules: one per line at the start of theme_css, before `:root{` (cms.theme_css); a
// `cms-media:` anywhere else in the CSS is never signed
const FONT_FACE = /^@font-face\{[^{}\n]*\}$/;
// a Storage key: the characters of a URL path, nothing that could end the url() or the replacement
const MEDIA_URL = /url\("cms-media:([A-Za-z0-9._~%/-]+)"\)/;
// a key whose segments are all names (no empty, `.` or `..` segment)
const validKey = (key: string) => key.split('/').every((s) => s !== '' && s !== '.' && s !== '..');
// the bucket SupaBase Jump keeps the vault's files in (the contract of API 2.4)
const BUCKET = 'vault-attachments';

/** The generated @font-face rules at the start of the theme (the lines before the first other one). */
function leadingFaces(css: string): string[] {
	const rules: string[] = [];
	for (const line of css.split('\n')) {
		if (!FONT_FACE.test(line)) break;
		rules.push(line);
	}
	return rules;
}

/** The vault font of a generated rule: the rule and its key, or null. */
function vaultFont(rule: string): { url: string; key: string } | null {
	const match = MEDIA_URL.exec(rule);
	return match?.[1] && validKey(match[1]) ? { url: match[0], key: match[1] } : null;
}

/** The Storage keys of the vault fonts the theme names. */
export function fontKeys(css: string): string[] {
	return [...new Set(leadingFaces(css).flatMap((rule) => vaultFont(rule)?.key ?? []))];
}

/** The vault fonts' @font-face rules with their signed URLs (a font without one is left out). */
export function fontFaces(css: string, url: (key: string) => string | null | undefined): string {
	return leadingFaces(css)
		.flatMap((rule) => {
			const font = vaultFont(rule);
			const signed = font ? url(font.key) : null;
			if (!font || !signed) return [];
			// a function: `$'`, `$&` in the signed URL are text, not replacement patterns
			return [rule.replace(font.url, () => `url(${JSON.stringify(signed)})`)];
		})
		.join('\n');
}

/** Adds the CSS to the document as a constructed stylesheet; the function returned takes it away again. */
export function adoptSheet(doc: Document, css: string): () => void {
	const sheet = new (doc.defaultView ?? window).CSSStyleSheet();
	sheet.replaceSync(css);
	doc.adoptedStyleSheets = [...doc.adoptedStyleSheets, sheet];
	return () => {
		doc.adoptedStyleSheets = doc.adoptedStyleSheets.filter((s) => s !== sheet);
	};
}

/** The text of the document's constructed stylesheets (the vault fonts' rules), for tests and checks. */
export function adoptedCss(doc: Document): string {
	return doc.adoptedStyleSheets.flatMap((s) => [...s.cssRules].map((r) => r.cssText)).join('\n');
}

// the key's segments encoded where it goes into the Storage address
export const fontRow = (key: string): Signable => ({ key, download: `object/authenticated/${BUCKET}/${key.split('/').map(encodeURIComponent).join('/')}` });

export function ThemeFonts({ css }: { css: string }) {
	const s = signer();
	const keys = fontKeys(css);
	const list = keys.join('\n');
	useEffect(() => {
		if (list) s.request(list.split('\n').map(fontRow));
	}, [s, list]);
	// the signed URLs, as one string: renders again only when one of them changes
	const urls = useSyncExternalStore(
		s.subscribe,
		() => (list ? list.split('\n').map((k) => s.get(k) ?? '').join('\n') : ''),
		() => '',
	);
	const faces = list ? fontFaces(css, (key) => urls.split('\n')[keys.indexOf(key)] || null) : '';
	useEffect(() => {
		if (faces) return adoptSheet(document, faces);
	}, [faces]);
	return null;
}
