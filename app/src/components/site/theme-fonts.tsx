// The site's custom fonts that are files in the vault. theme_css (cms_shell, API 2.4) names such a font's
// file as `src:url("cms-media:<Storage key>")` in its @font-face rule: the database cannot sign, so the
// app does, the way it signs every CMS file (src/media/signer.ts), and writes those rules with the signed
// URLs into a <style id="cms-fonts"> of their own. The app leaves them out of the theme itself
// (withoutVaultFonts, src/boot/start.ts), so the browser never asks for a `cms-media:` address; until
// the fonts are signed the tokens' fallback faces show. A font that cannot be signed is left out. A font from an https address
// stays in the theme as it is. In the views' chunk, like the logo and the favicon.
import { useEffect, useSyncExternalStore } from 'react';
import { signer } from '@/media/signer';
import type { Signable } from '@/media/sign';

const FONT_FACE = /@font-face\s*\{[^{}]*\}/g;
const MEDIA_URL = /url\(\s*(["'])cms-media:([^"'\\<>]+)\1\s*\)/;
// the bucket SupaBase Jump keeps the vault's files in (the contract of API 2.4)
const BUCKET = 'vault-attachments';

/** The Storage keys of the vault fonts the theme names. */
export function fontKeys(css: string): string[] {
	return [...new Set((css.match(FONT_FACE) ?? []).flatMap((rule) => MEDIA_URL.exec(rule)?.[2] ?? []))];
}

/** The vault fonts' @font-face rules with their signed URLs (a font without one is left out). */
export function fontFaces(css: string, url: (key: string) => string | null | undefined): string {
	return (css.match(FONT_FACE) ?? [])
		.flatMap((rule) => {
			const match = MEDIA_URL.exec(rule);
			const signed = match?.[2] ? url(match[2]) : null;
			if (!match || !signed) return [];
			return [rule.replace(match[0], `url(${JSON.stringify(signed)})`)];
		})
		.join('\n');
}

const row = (key: string): Signable => ({ key, download: `object/authenticated/${BUCKET}/${key}` });

export function ThemeFonts({ css }: { css: string }) {
	const s = signer();
	const keys = fontKeys(css);
	const list = keys.join('\n');
	useEffect(() => {
		if (list) s.request(list.split('\n').map(row));
	}, [s, list]);
	// the signed URLs, as one string: renders again only when one of them changes
	const urls = useSyncExternalStore(
		s.subscribe,
		() => (list ? list.split('\n').map((k) => s.get(k) ?? '').join('\n') : ''),
		() => '',
	);
	const faces = list ? fontFaces(css, (key) => urls.split('\n')[keys.indexOf(key)] || null) : '';
	useEffect(() => {
		if (!faces) return;
		const style = Object.assign(document.createElement('style'), { id: 'cms-fonts', textContent: faces });
		document.head.append(style);
		return () => style.remove();
	}, [faces]);
	return null;
}
